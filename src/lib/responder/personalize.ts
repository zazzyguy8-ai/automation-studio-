import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { parseToolResult, reasoningParams, toolResult } from '@/lib/llm/anthropic';
import { DEFAULT_COPY_MODEL, requireModel } from '@/lib/llm/models';
import { reviewText } from './gate';
import { toPlain } from './gsm';
import { SCENARIO_LABELS, TRADE_ASK, TRADE_LABELS, type Scenario, type ShopInput } from './types';

/**
 * Optional: let Claude write the texts in this shop's own voice.
 *
 * The twelve template variants are the product and they ship without a key.
 * This layer only adds a fourth option per scenario, because the one thing a
 * template cannot do is sound like the person who will be sending it — a
 * village workshop and a city tyre chain do not write the same SMS, and the
 * owner can hear the difference in two seconds.
 *
 * Three rules make this safe to offer:
 *
 *  1. Anything Claude writes goes through the SAME gate as a template. A model
 *     line that forgets the shop name is rejected, not shipped.
 *  2. Every variant carries `written_by`, so a generated line is never
 *     mistaken for one we wrote and checked.
 *  3. A failure here is not a failure of the run. No key, a refusal, a bad
 *     response — the plan still has its twelve templates and says why the
 *     extras are missing.
 */

const VariantsSchema = z.object({
  variants: z.array(z.object({
    scenario: z.enum(['open_busy', 'after_hours', 'closed_day', 'holiday']),
    text: z.string().min(20).max(400),
  })).min(1).max(4),
});

const TOOL: Anthropic.Tool = {
  name: 'submit_variants',
  description: 'Submit one alternative SMS per scenario, in the shop\'s own voice.',
  input_schema: {
    type: 'object',
    required: ['variants'],
    properties: {
      variants: {
        type: 'array', minItems: 1, maxItems: 4,
        items: {
          type: 'object',
          required: ['scenario', 'text'],
          properties: {
            scenario: { type: 'string', enum: ['open_busy', 'after_hours', 'closed_day', 'holiday'] },
            text: { type: 'string', description: 'The SMS, in Slovak, with diacritics written normally.' },
          },
        },
      },
    },
  },
};

const SYSTEM = [
  'Píšeš SMS, ktorú malý slovenský autoservis automaticky odošle zákazníkovi,',
  'ktorému sa nedovolal. Správu bude posielať majiteľ zo svojho čísla.',
  '',
  'Nepodmienečné pravidlá:',
  '- Po slovensky, s normálnou diakritikou. Vykaj.',
  '- Správa MUSÍ obsahovať názov servisu presne tak, ako je zadaný.',
  '- Správa MUSÍ požiadať zákazníka, aby napísal, čo potrebuje. Jedna otázka, nie dve.',
  '- Maximálne 155 znakov po odstránení diakritiky. Kratšie je lepšie.',
  '- Žiadne emoji, žiadne výkričníky, žiadny marketing.',
  '- Nesľubuj cenu ani konkrétny termín, ktorý nie je zadaný.',
  '- Znie to ako mechanik, ktorý práve odložil náradie. Nie ako firma, nie ako robot.',
].join('\n');

function userPrompt(shop: ShopInput, scenarios: readonly Scenario[]): string {
  const lines = [
    `Servis: ${shop.name}`,
    `Typ: ${TRADE_LABELS[shop.trade]}`,
    `Mesto: ${shop.city}`,
    `Čo má zákazník napísať: ${TRADE_ASK[shop.trade]}`,
    `Sľúbená odpoveď: ${shop.callback_promise}`,
  ];
  if (shop.holiday) {
    lines.push(`Dovolenka: ${shop.holiday.from} až ${shop.holiday.to}, otvárajú ${shop.holiday.reopen_on}`);
  }
  lines.push('', 'Napíš jednu správu pre každý z týchto scenárov:');
  for (const s of scenarios) lines.push(`- ${s}: ${SCENARIO_LABELS[s]}`);
  return lines.join('\n');
}

export interface PersonalizeResult {
  variants: Array<{ scenario: Scenario; text: string }>;
  model: string | null;
  /** Why there are no extras, or why some were dropped. Null when all fine. */
  note: string | null;
}

export interface PersonalizeOptions {
  apiKey?: string;
  fetch?: typeof fetch;
}

/**
 * One call, one tool, no retries.
 *
 * No retry loop on purpose: these variants are a nice-to-have, and a retry
 * would double the latency of an interactive page for an output the user can
 * already do without.
 */
export async function personalize(
  shop: ShopInput,
  scenarios: readonly Scenario[],
  options: PersonalizeOptions = {},
): Promise<PersonalizeResult> {
  const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { variants: [], model: null, note: 'Bez ANTHROPIC_API_KEY — bežia len šablónové varianty.' };
  }

  let model: string;
  try {
    model = requireModel('COPY_MODEL', DEFAULT_COPY_MODEL);
  } catch (err) {
    return { variants: [], model: null, note: err instanceof Error ? err.message : String(err) };
  }

  try {
    const client = new Anthropic({ apiKey, ...(options.fetch ? { fetch: options.fetch } : {}) });
    const message = await client.messages.create({
      model,
      max_tokens: 1500,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: 'tool', name: TOOL.name },
      messages: [{ role: 'user', content: userPrompt(shop, scenarios) }],
      ...reasoningParams(model, 'medium'),
    });

    const raw = toolResult<unknown>(message, TOOL.name);
    const parsed = parseToolResult(VariantsSchema, raw, TOOL.name);

    // The gate is not advisory here. A generated line that fails it is dropped,
    // and the count of dropped lines is reported rather than hidden.
    const kept: Array<{ scenario: Scenario; text: string }> = [];
    let rejected = 0;
    for (const v of parsed.variants) {
      if (!scenarios.includes(v.scenario)) { rejected += 1; continue; }
      const text = v.text.replace(/\s+/g, ' ').trim();
      if (reviewText({ scenario: v.scenario, text, shop }).length > 0) { rejected += 1; continue; }
      kept.push({ scenario: v.scenario, text });
    }

    return {
      variants: kept,
      model,
      note: rejected > 0
        ? `${rejected} z ${parsed.variants.length} vygenerovaných správ neprešlo kontrolou a bolo zahodených.`
        : null,
    };
  } catch (err) {
    return {
      variants: [],
      model,
      note: `Claude variant sa nepodarilo vytvoriť: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
