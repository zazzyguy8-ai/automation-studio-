/**
 * What was posted, and how it did.
 *
 * A JSON file in the repo rather than a table, deliberately: the posting
 * history has to survive the scheduler running on a throwaway CI machine, and
 * a committed file both survives and is reviewable in a diff. It is small -
 * one entry a day - and it is the only record of which ideas have been used,
 * which is what stops the composer repeating itself.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

export type LedgerEntry = {
  /** The spec slug, which is also the output folder name. */
  slug: string;
  /** ISO date the carousel was rendered. */
  renderedAt: string;
  theme: string;
  slideCount: number;
  /** Short description of what this post was about, for the composer to read. */
  topic: string;
  caption: string;
  /** Absent until it actually goes out. A dry run still records the entry. */
  published?: {
    at: string;
    mediaId: string;
    permalink?: string;
  };
  /** Appended by the insights run; last write wins. */
  insights?: {
    at: string;
    metrics: Record<string, number>;
  };
};

export type Ledger = { entries: LedgerEntry[] };

const LEDGER_PATH = path.resolve('content', 'ledger.json');

export async function readLedger(): Promise<Ledger> {
  try {
    const raw = await fs.readFile(LEDGER_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Ledger;
    if (!Array.isArray(parsed.entries)) throw new Error('no entries array');
    return parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { entries: [] };
    // A corrupt ledger is not something to paper over by starting a fresh one:
    // that would lose the posting history and let the composer repeat itself.
    throw new Error(`content/ledger.json is unreadable: ${(err as Error).message}`);
  }
}

export async function writeLedger(ledger: Ledger): Promise<void> {
  await fs.mkdir(path.dirname(LEDGER_PATH), { recursive: true });
  await fs.writeFile(LEDGER_PATH, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
}

/** Upsert by slug, so re-running a day's job corrects rather than duplicates. */
export async function record(entry: LedgerEntry): Promise<void> {
  const ledger = await readLedger();
  const i = ledger.entries.findIndex((e) => e.slug === entry.slug);
  if (i >= 0) ledger.entries[i] = { ...ledger.entries[i], ...entry };
  else ledger.entries.push(entry);
  ledger.entries.sort((a, b) => a.renderedAt.localeCompare(b.renderedAt));
  await writeLedger(ledger);
}

/** The topics of the last n posts, newest first. Feeds the composer. */
export async function recentTopics(n = 20): Promise<string[]> {
  const { entries } = await readLedger();
  return entries.slice(-n).reverse().map((e) => e.topic);
}
