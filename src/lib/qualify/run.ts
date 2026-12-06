/**
 * The daily job.
 *
 * Reads the rows the scraper added, writes a verdict into the columns this
 * repo owns, and produces a brief for each row that is worth writing to. Two
 * hundred scraped, twenty worth writing to: the budget below is what stops the
 * second number following the first.
 *
 * Nothing here sends anything. The output is a verdict in a shared sheet and a
 * file of briefs; a human presses send.
 */
import { formatAngleCell, writeCopy, angleKey } from './angle';
import { briefFor, renderBrief, type Brief } from './brief';
import { lookAtSite, type SiteLook } from './evidence';
import { assess, whyProblems, type Assessment } from './score';
import {
  identity, parseSheet, pendingRows, qualifiedIdentities, verdictCells,
  type CellUpdate, type ParsedSheet, type ScrapedLead, type SheetRow,
} from './sheet';
import type { SheetTransport } from './transport';
import type { Fetcher } from '@/lib/scrape/crawl';

/** Twenty a day from one mailbox is under every threshold worth worrying about. */
export const DAILY_SEND_BUDGET = 20;
/** Rows to look at in one run. Two hundred scraped a day is the premise. */
export const DAILY_ASSESS_LIMIT = 200;
/** Written in batches, so a crash costs at most this many rows of work. */
const FLUSH_EVERY = 10;

export interface QualifyOptions {
  transport: SheetTransport;
  today?: string;
  limit?: number;
  budget?: number;
  fetcher?: Fetcher;
  maxPages?: number;
  /**
   * The one axis a human owns. Returning null - the default - leaves the point
   * unawarded, which caps the score at four.
   */
  beatable?: (lead: ScrapedLead) => boolean | null;
  acknowledgeConsentMarkets?: boolean;
  /** Appends our columns if the sheet does not have them yet. */
  initColumns?: boolean;
  /** Called per row, so a long run says what it is doing. */
  onRow?: (row: SheetRow, outcome: RowOutcome) => void;
}

export type RowOutcome =
  | { kind: 'assessed'; assessment: Assessment }
  | { kind: 'duplicate'; of: number }
  | { kind: 'unqualifiable'; reason: string };

export interface Held {
  line: number;
  company: string;
  reason: string;
}

export interface QualifyResult {
  sheet: string;
  today: string;
  rows_in_sheet: number;
  pending: number;
  assessed: number;
  cells_written: number;
  verdicts: { send: number; later: number; skip: number };
  briefs: Brief[];
  /** Rows deliberately left untouched, so tomorrow's run sees them again. */
  held: Held[];
  /** Rows we could not qualify. Visible, never silently dropped. */
  failures: Held[];
  /** Damaged fields that did not stop a verdict, so a bad source is visible. */
  notes: Held[];
  sites_unread: number;
}

export class SheetContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SheetContractError';
  }
}

async function loadSheet(opts: QualifyOptions): Promise<ParsedSheet> {
  let { header, rows } = await opts.transport.read();
  let sheet = parseSheet(header, rows);

  if (sheet.missing_scraper_columns.length > 0) {
    throw new SheetContractError(
      `the sheet is missing scraper columns: ${sheet.missing_scraper_columns.join(', ')}. `
      + 'Nothing can be qualified without them.',
    );
  }
  if (sheet.missing_our_columns.length > 0) {
    if (!opts.initColumns) {
      throw new SheetContractError(
        `the sheet has no ${sheet.missing_our_columns.join(', ')} column(s). `
        + 'Run with initColumns to append them on the right.',
      );
    }
    ({ header, rows } = await opts.transport.addColumns([...sheet.missing_our_columns]));
    sheet = parseSheet(header, rows);
  }
  return sheet;
}

export async function qualifySheet(opts: QualifyOptions): Promise<QualifyResult> {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const budgetTotal = opts.budget ?? DAILY_SEND_BUDGET;
  const limit = opts.limit ?? DAILY_ASSESS_LIMIT;

  const sheet = await loadSheet(opts);
  const already = qualifiedIdentities(sheet);
  const pending = pendingRows(sheet);

  const result: QualifyResult = {
    sheet: opts.transport.describe(),
    today,
    rows_in_sheet: sheet.rows.length,
    pending: pending.length,
    assessed: 0,
    cells_written: 0,
    verdicts: { send: 0, later: 0, skip: 0 },
    briefs: [],
    held: [],
    failures: [],
    notes: [],
    sites_unread: 0,
  };

  let budget = budgetTotal;
  let queued: CellUpdate[] = [];
  const flush = async (force = false) => {
    if (queued.length === 0) return;
    if (!force && queued.length < FLUSH_EVERY) return;
    result.cells_written += await opts.transport.apply(queued);
    queued = [];
  };

  for (const row of pending.slice(0, limit)) {
    if (row.notes.length > 0) {
      result.notes.push({ line: row.line, company: row.lead.company, reason: row.notes.join(' ') });
    }
    if (row.problems.length > 0) {
      const reason = row.problems.join(' ');
      result.failures.push({ line: row.line, company: row.lead.company, reason });
      opts.onRow?.(row, { kind: 'unqualifiable', reason });
      continue;
    }

    // The same club on Tuesday and again on Friday is two rows and one
    // business. Writing to it twice is the fastest way to look like a machine.
    const id = identity(row.lead);
    const earlier = already.get(id);
    if (earlier) {
      queued.push(...verdictCells(row.line, {
        score: earlier.ours.score,
        verdict: 'skip',
        why: `Same company as line ${earlier.line} (${id}), qualified ${earlier.ours.checked_at}.`,
        angle: '',
        subject: '',
        checked_at: today,
      }));
      result.verdicts.skip += 1;
      await flush();
      opts.onRow?.(row, { kind: 'duplicate', of: earlier.line });
      continue;
    }

    const site: SiteLook | null = row.lead.domain
      ? await lookAtSite(row.lead.domain, { fetcher: opts.fetcher, today, maxPages: opts.maxPages })
      : null;
    if (site && !site.read) result.sites_unread += 1;

    const assessment = assess({
      lead: row.lead,
      site,
      today,
      beatable: opts.beatable?.(row.lead) ?? null,
      acknowledgeConsentMarkets: opts.acknowledgeConsentMarkets,
    });
    result.assessed += 1;
    opts.onRow?.(row, { kind: 'assessed', assessment });

    // A why that could be pasted into another row is our bug, not the lead's
    // fault, so the row is reported and left for tomorrow rather than written.
    const problems = whyProblems(assessment.why, row.lead);
    if (problems.length > 0) {
      result.failures.push({ line: row.line, company: row.lead.company, reason: problems.join(' ') });
      continue;
    }

    const copy = writeCopy(assessment);

    if (assessment.verdict === 'send') {
      if (budget <= 0) {
        // Left entirely untouched: no checked_at, so tomorrow's run sees it
        // again. Nobody sends two hundred.
        result.held.push({
          line: row.line,
          company: row.lead.company,
          reason: `Over today's budget of ${budgetTotal} sends.`,
        });
        continue;
      }
      budget -= 1;
      result.briefs.push(briefFor(assessment, copy, row.line));
    }

    const writeCopyColumns = assessment.verdict !== 'skip';
    queued.push(...verdictCells(row.line, {
      score: assessment.score,
      verdict: assessment.verdict,
      why: assessment.why,
      angle: writeCopyColumns ? formatAngleCell(angleKey(assessment), copy.angle) : '',
      subject: writeCopyColumns ? copy.subject : '',
      checked_at: today,
    }));
    already.set(id, { ...row, ours: { ...row.ours, score: assessment.score, checked_at: today } });
    result.verdicts[assessment.verdict] += 1;
    await flush();
  }

  await flush(true);
  return result;
}

/** The briefs as one file: what to record, what to write, what to check. */
export function renderBriefs(result: QualifyResult): string {
  const out: string[] = [
    `# Outreach briefs - ${result.today}`,
    '',
    `${result.briefs.length} to write, from ${result.assessed} assessed. Short, one link, one question, `
    + 'no attachment. The subject is written for them; the four lines are yours.',
    '',
  ];
  if (result.briefs.length === 0) out.push('_Nothing qualified today._');
  for (const brief of result.briefs) {
    out.push(renderBrief(brief), '');
  }
  return out.join('\n');
}
