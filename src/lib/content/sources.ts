/**
 * Where the composer's inputs come from. Shared by the compose CLI and the
 * daily run so the two cannot drift - a scheduler that sees different
 * photographs from the one a human previewed is a hard bug to see.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { readLedger } from '../social/ledger';

const CONTENT = path.resolve('content');

/** Photographs the composer may choose from, as paths relative to content/. */
export async function availableMedia(): Promise<string[]> {
  let names: string[];
  try {
    names = await fs.readdir(path.join(CONTENT, 'media'));
  } catch {
    return [];
  }
  return names
    .filter((n) => /\.(jpe?g|png|webp)$/i.test(n))
    // Placeholders exist to show a layout. Posting one would be worse than
    // posting nothing.
    .filter((n) => !n.startsWith('placeholder-'))
    // site-*.png are tall screenshots of our own page, used inside the device
    // mockups. In a mosaic they would read as a screenshot of a screenshot.
    .filter((n) => !n.startsWith('site-'))
    .sort()
    .map((n) => `media/${n}`);
}

/** The three best posts by engagement per person reached. */
export async function provenTopics(): Promise<string[]> {
  const { entries } = await readLedger();
  return entries
    .filter((e) => e.insights?.metrics.reach)
    .map((e) => {
      const m = e.insights!.metrics;
      const interactions = m.total_interactions ?? (m.likes ?? 0) + (m.comments ?? 0) + (m.saved ?? 0);
      return { topic: e.topic, rate: interactions / m.reach! };
    })
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 3)
    .map((e) => e.topic);
}
