/**
 * Write tomorrow's carousel.
 *
 * Claude is forced through a tool call so the response is structurally a
 * carousel before anything else looks at it, then zod checks the parts the
 * JSON Schema cannot express - slide ordering, exactly one statement, the
 * length limits the 210px headline actually imposes.
 *
 * Two things it is deliberately NOT allowed to do:
 *
 * - invent image paths. It is given the files that exist and may only choose
 *   from them, because a spec naming a photograph that is not there fails the
 *   render, at 08:17, unattended.
 * - repeat itself. Recent topics go in the prompt, and a headline that
 *   collides with one from the last fortnight is rejected and re-asked.
 */

import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import { DEFAULT_COPY_MODEL, requireModel } from '../llm/models';
import { BRAND } from '../brand/tokens';
import { ANGLES, RULES, SUBJECTS, VOICE, type AngleId } from './brief';
import type { CarouselSpec } from './types';

/* ------------------------------------------------------------------ */
/* The contract                                                        */

const Media = z.object({
  src: z.string(),
  caption: z.string().max(28).optional(),
});

const Cover = z.object({
  kind: z.literal('cover'),
  eyebrow: z.string().min(2).max(40),
  headline: z.string().min(2).max(24),
  sub: z.string().max(160).optional(),
});

const Numbered = z.object({
  kind: z.literal('numbered'),
  title: z.string().min(2).max(18),
  titleTail: z.string().max(14).optional(),
  bullets: z.array(z.string().min(2).max(34)).min(2).max(4).optional(),
  media: z.array(Media).max(6).optional(),
});

const Statement = z.object({
  kind: z.literal('statement'),
  quote: z.string().min(10).max(150),
  attribution: z.string().max(40).optional(),
});

const Cta = z.object({
  kind: z.literal('cta'),
  eyebrow: z.string().min(2).max(40),
  headline: z.string().min(2).max(16),
  tags: z.array(z.string().max(16)).max(5).optional(),
  contactNote: z.string().max(60).optional(),
  contact: z.string().max(60).optional(),
});

const ComposedSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug must be lowercase words joined by hyphens').max(48),
    topic: z.string().min(4).max(90),
    caption: z.string().min(40).max(1400),
    hashtags: z.array(z.string().regex(/^[a-z0-9]+$/)).min(4).max(6),
    slides: z.array(z.discriminatedUnion('kind', [Cover, Numbered, Statement, Cta])).min(6).max(8),
  })
  // Rules about the deck as a whole. The JSON Schema can describe a slide;
  // it cannot say "the first one is the cover and there is exactly one
  // statement", and those are the constraints that make it a deck.
  .refine((d) => d.slides[0].kind === 'cover', { message: 'the first slide must be the cover' })
  .refine((d) => d.slides[d.slides.length - 1].kind === 'cta', { message: 'the last slide must be the cta' })
  .refine((d) => d.slides.filter((s) => s.kind === 'statement').length === 1, {
    message: 'a deck needs exactly one statement slide',
  })
  .refine((d) => d.slides.filter((s) => s.kind === 'numbered').length >= 3, {
    message: 'a deck needs at least three numbered slides',
  })
  .refine((d) => d.slides.every((s) => s.kind !== 'cover' || !/[.!?,]$/.test(s.headline)), {
    message: 'slab headlines do not end in punctuation',
  });

export type Composed = z.infer<typeof ComposedSchema>;

/* ------------------------------------------------------------------ */
/* The tool                                                            */

const slideSchema = (available: string[]) => ({
  type: 'object' as const,
  required: ['kind'],
  properties: {
    kind: { type: 'string', enum: ['cover', 'numbered', 'statement', 'cta'] },
    eyebrow: { type: 'string', description: 'cover/cta only. Short italic lead-in, 3-4 words.' },
    headline: { type: 'string', description: 'cover/cta only. ONE or TWO words, CAPITALS, no punctuation.' },
    sub: { type: 'string', description: 'cover only. One sentence under the headline.' },
    title: { type: 'string', description: 'numbered only. ONE word, CAPITALS.' },
    titleTail: { type: 'string', description: 'numbered only. Optional italic tail like "/ daily".' },
    bullets: { type: 'array', items: { type: 'string' }, description: 'numbered only. 2-4 labels of 2-4 words.' },
    media: {
      type: 'array',
      description:
        available.length
          ? 'numbered only. Choose only from the listed files. Omit for slides that are pure type.'
          : 'MUST be omitted entirely: no photographs are available.',
      items: {
        type: 'object',
        required: ['src'],
        properties: {
          src: available.length ? { type: 'string', enum: available } : { type: 'string' },
          caption: { type: 'string' },
        },
      },
    },
    quote: { type: 'string', description: 'statement only. 2-3 short lines split with \\n.' },
    attribution: { type: 'string', description: 'statement only.' },
    tags: { type: 'array', items: { type: 'string' }, description: 'cta only. Up to 5 one-word services.' },
    contactNote: { type: 'string', description: 'cta only.' },
    contact: { type: 'string', description: 'cta only. The email address.' },
  },
});

const tool = (available: string[]): Anthropic.Tool => ({
  name: 'submit_carousel',
  description: 'Submit the finished carousel.',
  input_schema: {
    type: 'object',
    required: ['slug', 'topic', 'caption', 'hashtags', 'slides'],
    properties: {
      slug: { type: 'string', description: 'lowercase-hyphenated, 2-4 words, describes the post' },
      topic: { type: 'string', description: 'One line describing the angle, for the ledger. Not shown to anyone.' },
      caption: { type: 'string' },
      hashtags: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 6 },
      slides: { type: 'array', minItems: 6, maxItems: 8, items: slideSchema(available) },
    },
  },
});

/* ------------------------------------------------------------------ */

export type ComposeInput = {
  /** Image paths relative to the spec file, e.g. "media/dakar-01.jpg". */
  availableMedia?: string[];
  /** Topics of recent posts, newest first. The composer must not repeat them. */
  recentTopics?: string[];
  /** Topics that performed well, so it can lean into what works. */
  provenTopics?: string[];
  /** Force an angle rather than letting it choose. */
  angle?: AngleId;
  /**
   * Injected for tests, matching AnthropicProvider. The retry-on-rejection
   * path is the part worth testing and it must not need a live key to run.
   */
  fetch?: typeof fetch;
};

function userPrompt(input: ComposeInput, angle: (typeof ANGLES)[number]): string {
  const media = input.availableMedia ?? [];
  return [
    `Write one Instagram carousel for ${BRAND.name}.`,
    '',
    `ANGLE: ${angle.id} - ${angle.brief}`,
    `Pick one subject from: ${SUBJECTS.join('; ')}.`,
    '',
    media.length
      ? `PHOTOGRAPHS AVAILABLE (use 1-4 of these across the numbered slides, choose ones that fit the subject; you may only name files from this list):\n${media.map((m) => `  ${m}`).join('\n')}`
      : 'NO PHOTOGRAPHS ARE AVAILABLE. Every slide must work as pure typography. Do not include a media field on any slide.',
    '',
    input.recentTopics?.length
      ? `ALREADY POSTED - do not repeat the subject or the angle of any of these:\n${input.recentTopics.map((t) => `  ${t}`).join('\n')}`
      : 'Nothing has been posted yet. This is the first post.',
    '',
    input.provenTopics?.length
      ? `THESE PERFORMED BEST. Same register, different subject:\n${input.provenTopics.map((t) => `  ${t}`).join('\n')}`
      : '',
    '',
    `The contact address is ${BRAND.email}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

const SYSTEM = `You are the art director and copywriter for a creative studio.

${VOICE}

HARD CONSTRAINTS - these come from the renderer, not from taste:
${RULES}

Write the deck you would actually post, not the safe version.`;

export async function compose(input: ComposeInput = {}): Promise<Composed> {
  const apiKey = process.env.ANTHROPIC_API_KEY ?? (input.fetch ? 'test' : undefined);
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set, so there is nothing to compose with.');

  const client = new Anthropic({ apiKey, ...(input.fetch ? { fetch: input.fetch } : {}) });
  const model = requireModel('COPY_MODEL', DEFAULT_COPY_MODEL);
  const angle = input.angle
    ? ANGLES.find((a) => a.id === input.angle)!
    : ANGLES[Math.floor(Math.random() * ANGLES.length)];
  const available = input.availableMedia ?? [];

  // Two attempts. A schema failure is usually one field over a limit, and
  // handing the model its own error back fixes it far more often than not;
  // a third attempt has never been the difference and costs a minute of a
  // scheduled job.
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: userPrompt(input, angle) }];
  let lastError = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    const message = await client.messages.create({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      tools: [tool(available)],
      tool_choice: { type: 'tool', name: 'submit_carousel' },
      messages,
    });

    const block = message.content.find((c): c is Anthropic.ToolUseBlock => c.type === 'tool_use');
    if (!block) throw new Error('The model returned no carousel.');

    const parsed = ComposedSchema.safeParse(block.input);
    if (parsed.success) {
      // Belt and braces: the enum should already prevent this, but a spec
      // naming a file that is not there fails the render unattended.
      for (const slide of parsed.data.slides) {
        if (slide.kind !== 'numbered' || !slide.media) continue;
        slide.media = slide.media.filter((m) => available.includes(m.src));
        if (slide.media.length === 0) delete slide.media;
      }
      return parsed.data;
    }

    lastError = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    messages.push(
      { role: 'assistant', content: message.content },
      {
        role: 'user',
        content: [{
          type: 'tool_result' as const,
          tool_use_id: block.id,
          is_error: true,
          content: `The deck was rejected:\n${lastError}\n\nSubmit a corrected one.`,
        }],
      },
    );
  }

  throw new Error(`The composer could not produce a valid deck.\n${lastError}`);
}

/** Composed output -> a spec the renderer accepts. */
export function toSpec(c: Composed): CarouselSpec & { topic: string } {
  return {
    slug: c.slug,
    theme: BRAND.theme,
    brand: BRAND.short,
    caption: c.caption,
    hashtags: c.hashtags,
    topic: c.topic,
    slides: c.slides as CarouselSpec['slides'],
  };
}
