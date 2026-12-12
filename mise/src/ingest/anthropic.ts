import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

/**
 * The Claude layer.
 *
 * Structured output only, through forced tool use, validated by JSON Schema at
 * the API and again by zod before anything reaches the rest of the system. The
 * model's job here is narrow and it is the right job for a model: reading a
 * supplier's layout, which differs per supplier and changes without notice, and
 * proposing which catalogue item a line of their shorthand refers to.
 *
 * What it is never allowed to do:
 *   - invent a price, a pack size or a quantity that is not on the document
 *   - decide that an ingredient is free of an allergen
 *   - commit anything. Every output is a draft carrying a confidence and the
 *     text it came from, and a human confirms it.
 */

export const DEFAULT_MODEL = 'claude-opus-5';
export const COPY_MODEL = 'claude-sonnet-5';

export function hasKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function describeBrain(): string {
  return hasKey()
    ? `anthropic (${process.env.MISE_MODEL ?? DEFAULT_MODEL})`
    : 'deterministic (no ANTHROPIC_API_KEY; pattern matching only)';
}

export class NoKeyError extends Error {
  constructor() {
    super('ANTHROPIC_API_KEY is not set');
    this.name = 'NoKeyError';
  }
}

export interface ToolCallOptions<T> {
  readonly system: string;
  readonly prompt: string;
  readonly toolName: string;
  readonly toolDescription: string;
  readonly inputSchema: Record<string, unknown>;
  readonly validator: z.ZodType<T>;
  readonly model?: string;
  readonly maxTokens?: number;
  /** Images, for a photographed or scanned invoice. */
  readonly images?: readonly { media_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }[];
}

/**
 * One forced tool call, validated.
 *
 * Forced rather than optional because a free-text answer would have to be
 * parsed, and a parser over prose is exactly the fragile layer this avoids.
 */
export async function callTool<T>(options: ToolCallOptions<T>): Promise<T> {
  if (!hasKey()) throw new NoKeyError();

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  const content: Anthropic.ContentBlockParam[] = [];
  for (const image of options.images ?? []) {
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: image.media_type, data: image.data },
    });
  }
  content.push({ type: 'text', text: options.prompt });

  const response = await client.messages.create({
    model: options.model ?? process.env.MISE_MODEL ?? DEFAULT_MODEL,
    max_tokens: options.maxTokens ?? 8000,
    system: options.system,
    tools: [
      {
        name: options.toolName,
        description: options.toolDescription,
        input_schema: options.inputSchema as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: { type: 'tool', name: options.toolName },
    messages: [{ role: 'user', content }],
  });

  // A truncated response is a different failure from a malformed one, and
  // saying "the schema was wrong" when the answer was simply cut off sends
  // whoever is debugging it to the wrong place entirely.
  if (response.stop_reason === 'max_tokens') {
    throw new Error(
      `Claude hit the ${options.maxTokens ?? 8000} token limit before finishing. ` +
      'Raise maxTokens or split the document.',
    );
  }

  const block = response.content.find((c) => c.type === 'tool_use');
  if (!block || block.type !== 'tool_use') {
    throw new Error(`Claude returned no ${options.toolName} call (stop reason: ${response.stop_reason}).`);
  }

  const parsed = options.validator.safeParse(block.input);
  if (!parsed.success) {
    throw new Error(
      `Claude's ${options.toolName} output failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`,
    );
  }
  return parsed.data;
}
