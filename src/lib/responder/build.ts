import { measure, toGsm7, toPlain } from './gsm';
import { reviewShop, reviewText } from './gate';
import { classify, minuteOfWeek, nextOpen, validateHours } from './hours';
import { guardrails, installSteps, ruleSpec } from './install';
import { parsePhone, parseExclusions, smsBlocker, type Country } from './phone';
import { personalize } from './personalize';
import { salesKit } from './sales';
import { composeAll } from './templates';
import {
  ResponderPlanSchema, SCENARIOS, ShopInputSchema, TONES,
  type ReplyVariant, type ResponderPlan, type Scenario, type ShopInput, type Tone,
} from './types';

/**
 * Shop details in, complete install plan out.
 *
 * The order of operations matters and is not arbitrary: blockers are collected
 * BEFORE any message is written. A shop on an iPhone, or whose advertised
 * number is a landline, cannot run this at all - generating twelve beautiful
 * texts for them would be the tool helping you waste a visit.
 */

export interface BuildOptions {
  /** Injected in tests so variants do not change with the day of the week. */
  now?: Date;
  /** Ask Claude for a fourth variant per scenario. Needs ANTHROPIC_API_KEY. */
  withClaude?: boolean;
  country?: Country;
}

/**
 * Pick the default selection for one scenario.
 *
 * Preference order is 'kratky' first, because the shortest message that does
 * the job is the one that survives the owner reading it out loud. Anything
 * failing the gate is skipped entirely; if every tone fails, the scenario has
 * no selection and the plan says so rather than quietly choosing a broken one.
 */
function pickDefault(variants: ReplyVariant[], scenario: Scenario): ReplyVariant | null {
  const order: Tone[] = ['kratky', 'vecny', 'ludsky'];
  const forScenario = variants.filter((v) => v.scenario === scenario && v.problems.length === 0);
  for (const tone of order) {
    const hit = forScenario.find((v) => v.tone === tone && v.written_by === 'template');
    if (hit) return hit;
  }
  return forScenario[0] ?? null;
}

/**
 * Which of the two spellings to send.
 *
 * Diacritics win only when they cost nothing. The moment correct Slovak costs
 * an extra segment, the folded version is recommended - and the reason is
 * spelled out so the owner can overrule it knowing the price, which is the
 * whole point of showing both.
 */
function recommend(text: string): { recommended: 'text' | 'text_gsm'; reason: string } {
  const original = measure(text);
  const folded = measure(toPlain(text));
  if (original.segments <= folded.segments) {
    return {
      recommended: 'text',
      reason: `S diakritikou to je rovnako ${original.segments} SMS, takže niet čo šetriť — pošli to po slovensky.`,
    };
  }
  return {
    recommended: 'text_gsm',
    reason:
      `S diakritikou ${original.units} znakov = ${original.segments} SMS (limit 70 na časť), `
      + `bez diakritiky ${folded.units} znakov = ${folded.segments} SMS (limit 160). `
      + `Rovnaká správa, ${original.segments - folded.segments} SMS ušetrená na každom zmeškanom hovore.`,
  };
}

function toVariant(
  scenario: Scenario,
  tone: Tone,
  text: string,
  omitted: string[],
  shop: ShopInput,
  writtenBy: string,
): ReplyVariant {
  const folded = toPlain(text);
  const { recommended, reason } = recommend(text);
  return {
    scenario,
    tone,
    text,
    text_gsm: folded,
    original: measure(text),
    gsm: measure(folded),
    recommended,
    recommendation_reason: reason,
    omitted,
    problems: reviewText({ scenario, text, shop }),
    written_by: writtenBy,
  };
}

export interface BuildResult {
  plan: ResponderPlan;
  /** Non-fatal notes: hours warnings, dropped exclusions, Claude failures. */
  notes: string[];
}

export async function buildPlan(raw: unknown, options: BuildOptions = {}): Promise<BuildResult> {
  const shop = ShopInputSchema.parse(raw);
  const now = options.now ?? new Date();
  const notes: string[] = [];

  /* 1. Can this shop run it at all? ------------------------------------- */

  const phone = parsePhone(shop.phone, options.country ?? 'SK');
  const blockers = [...reviewShop(shop)];
  const phoneBlocker = smsBlocker(phone);
  if (phoneBlocker) blockers.push(phoneBlocker);

  const hoursProblems = validateHours(shop.hours);
  for (const p of hoursProblems) notes.push(p.problem);

  if (shop.emergency_phone) {
    const emergency = parsePhone(shop.emergency_phone, options.country ?? 'SK');
    if (emergency.ok && emergency.e164 === phone.e164) {
      notes.push(
        'Číslo na haváriu je rovnaké ako hlavné číslo. SMS by volajúceho posielala na číslo, '
        + 'ktoré práve nezdvihlo — nechaj ho prázdne, alebo zadaj mobil majiteľa.',
      );
    } else if (!emergency.ok) {
      notes.push(`Číslo na haváriu sa nedá prečítať: ${emergency.problem}`);
    }
  }

  const exclusions = parseExclusions(shop.excluded_numbers, options.country ?? 'SK');
  if (exclusions.rejected.length > 0) {
    notes.push(`Nerozpoznané vylúčené čísla (vynechané): ${exclusions.rejected.join(', ')}`);
  }
  const normalisedShop: ShopInput = { ...shop, excluded_numbers: exclusions.numbers };

  /* 2. The texts -------------------------------------------------------- */

  // A holiday message with no closure configured can only promise nothing, so
  // the scenario is left out entirely rather than generated and then rejected.
  const scenarios: Scenario[] = shop.holiday
    ? [...SCENARIOS]
    : SCENARIOS.filter((s) => s !== 'holiday');
  if (!shop.holiday) {
    notes.push('Dovolenka nie je zadaná, takže sviatočná verzia sa negeneruje. V decembri ju zadaj — je to celý decembrový argument.');
  }

  const variants: ReplyVariant[] = composeAll(normalisedShop, scenarios, TONES)
    .map((c) => toVariant(c.scenario, c.tone, c.text, c.omitted, normalisedShop, 'template'));

  let writtenBy = 'template';
  if (options.withClaude) {
    const extra = await personalize(normalisedShop, scenarios);
    if (extra.note) notes.push(extra.note);
    for (const v of extra.variants) {
      // Claude's line is offered as the 'ludsky' slot's alternative: it is the
      // tone a model is actually better at than a template.
      variants.push(toVariant(v.scenario, 'ludsky', v.text, [], normalisedShop, extra.model ?? 'claude'));
    }
    if (extra.model && extra.variants.length > 0) writtenBy = `template + ${extra.model}`;
  }

  /* 3. Selection, install, rule ----------------------------------------- */

  const selected: Record<string, string> = {};
  const selectedForRule: Array<{ scenario: Scenario; text: string }> = [];
  for (const scenario of scenarios) {
    const pick = pickDefault(variants, scenario);
    if (!pick) {
      notes.push(`Pre scenár "${scenario}" neprešla kontrolou ani jedna verzia — treba ju napísať ručne.`);
      continue;
    }
    const sending = pick.recommended === 'text_gsm' ? pick.text_gsm : pick.text;
    selected[scenario] = sending;
    selectedForRule.push({ scenario, text: sending });
  }

  /* 4. What a call right now would get -------------------------------- */

  const mow = minuteOfWeek(now);
  const nowIso = now.toISOString().slice(0, 10);
  const preview = {
    scenario: classify({
      minute_of_week: mow,
      hours: shop.hours,
      date_iso: nowIso,
      holiday: shop.holiday,
    }),
    at: now.toISOString(),
    next_open: nextOpen(mow, shop.hours)?.phrase ?? null,
  };

  const plan = ResponderPlanSchema.parse({
    shop: normalisedShop,
    phone_e164: phone.e164 ?? '',
    preview,
    blockers,
    variants,
    selected,
    install: installSteps(normalisedShop),
    rule: ruleSpec(normalisedShop, phone.e164 ?? '', selectedForRule),
    guardrails: guardrails(normalisedShop),
    sales: salesKit(normalisedShop),
    written_by: writtenBy,
    created_at: now.toISOString(),
  });

  return { plan, notes };
}
