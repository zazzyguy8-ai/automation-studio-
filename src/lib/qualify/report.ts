/**
 * What the two weeks actually taught you.
 *
 * After two weeks the question is not how many were sent. It is which category
 * and which angle produced replies, because that is what decides what the
 * scraper looks for next week. Both are read straight out of the sheet - the
 * angle key is written on the front of the angle cell for exactly this reason -
 * so there is no second system to keep in step with it.
 */
import { parseAngleCell } from './angle';
import { parseSheet, verdictCells, type Outcome, type ParsedSheet, type SheetRow } from './sheet';
import type { SheetTransport } from './transport';

export interface Bucket {
  key: string;
  sent: number;
  replied: number;
  meeting: number;
  no: number;
  /** Sent, no answer either way, yet. */
  silent: number;
  /** Replies of any kind over sends. Null below the floor where it is noise. */
  reply_rate: number | null;
  positive_rate: number | null;
}

/** Below this a rate is arithmetic, not a signal. */
export const READABLE_AT = 20;

function bucket(key: string, rows: SheetRow[]): Bucket {
  const sent = rows.filter((r) => r.ours.sent_at).length;
  const replied = rows.filter((r) => r.ours.outcome === 'replied').length;
  const meeting = rows.filter((r) => r.ours.outcome === 'meeting').length;
  const no = rows.filter((r) => r.ours.outcome === 'no').length;
  const answered = replied + meeting + no;
  return {
    key,
    sent,
    replied,
    meeting,
    no,
    silent: Math.max(0, sent - answered),
    reply_rate: sent === 0 ? null : (replied + meeting) / sent,
    positive_rate: sent === 0 ? null : meeting / sent,
  };
}

function group(rows: SheetRow[], keyOf: (r: SheetRow) => string): Bucket[] {
  const byKey = new Map<string, SheetRow[]>();
  for (const row of rows) {
    const key = keyOf(row) || '(none)';
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  return [...byKey.entries()]
    .map(([key, group_rows]) => bucket(key, group_rows))
    .sort((a, b) => b.sent - a.sent || a.key.localeCompare(b.key));
}

export interface ReplyReport {
  totals: Bucket;
  by_category: Bucket[];
  by_angle: Bucket[];
  by_country: Bucket[];
  verdicts: { send: number; later: number; skip: number; unqualified: number };
  /** Plain sentences about what these numbers do and do not support. */
  reading: string[];
}

export function replyReport(sheet: ParsedSheet): ReplyReport {
  const rows = sheet.rows;
  const sentRows = rows.filter((r) => r.ours.sent_at);
  const totals = bucket('all', rows);

  const verdicts = {
    send: rows.filter((r) => r.ours.verdict === 'send').length,
    later: rows.filter((r) => r.ours.verdict === 'later').length,
    skip: rows.filter((r) => r.ours.verdict === 'skip').length,
    unqualified: rows.filter((r) => !r.ours.checked_at).length,
  };

  return {
    totals,
    by_category: group(sentRows, (r) => r.lead.category),
    by_angle: group(sentRows, (r) => parseAngleCell(r.ours.angle).key),
    by_country: group(sentRows, (r) => r.lead.country),
    verdicts,
    reading: read(totals, group(sentRows, (r) => r.lead.category), group(sentRows, (r) => parseAngleCell(r.ours.angle).key)),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function pct(rate: number | null): string {
  return rate === null ? '-' : `${Math.round(rate * 100)}%`;
}

function read(totals: Bucket, byCategory: Bucket[], byAngle: Bucket[]): string[] {
  const out: string[] = [];
  if (totals.sent === 0) {
    return ['Nothing has been sent yet, so there is nothing to read.'];
  }
  if (totals.sent < READABLE_AT) {
    out.push(
      `${totals.sent} sent. Below ${READABLE_AT} every rate here is arithmetic rather than a signal - `
      + 'keep sending before you change anything.',
    );
  }
  out.push(
    `${plural(totals.replied + totals.meeting, 'reply', 'replies')} and `
    + `${plural(totals.meeting, 'meeting')} from ${totals.sent} sent (${pct(totals.reply_rate)}).`,
  );

  const ranked = byCategory.filter((b) => b.sent >= 5).sort((a, b) => (b.reply_rate ?? 0) - (a.reply_rate ?? 0));
  if (ranked.length >= 2) {
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    out.push(
      `Best category: ${best.key} at ${pct(best.reply_rate)} of ${best.sent}. Worst: ${worst.key} at `
      + `${pct(worst.reply_rate)} of ${worst.sent}. That is what the scraper should look for next week.`,
    );
  } else {
    out.push('No category has five sends yet, so none of them can be compared.');
  }

  const angles = byAngle.filter((b) => b.sent >= 5).sort((a, b) => (b.reply_rate ?? 0) - (a.reply_rate ?? 0));
  if (angles.length >= 2) {
    out.push(`Best angle: ${angles[0].key} at ${pct(angles[0].reply_rate)} of ${angles[0].sent}.`);
    const personal = byAngle.filter((b) => b.key.endsWith('/personal')).reduce((n, b) => n + b.sent, 0);
    const standard = byAngle.filter((b) => b.key.endsWith('/standard')).reduce((n, b) => n + b.sent, 0);
    if (personal >= 5 && standard >= 5) {
      const rate = (keys: Bucket[]) => {
        const sent = keys.reduce((n, b) => n + b.sent, 0);
        const replies = keys.reduce((n, b) => n + b.replied + b.meeting, 0);
        return sent === 0 ? null : replies / sent;
      };
      const p = rate(byAngle.filter((b) => b.key.endsWith('/personal')));
      const s = rate(byAngle.filter((b) => b.key.endsWith('/standard')));
      out.push(
        `Personalised opener ${pct(p)} of ${personal} against ${pct(s)} of ${standard} for the standard Loom. `
        + 'If those are level, the re-record is not earning its fifteen minutes.',
      );
    }
  }

  if (totals.silent / totals.sent > 0.9 && totals.sent >= READABLE_AT) {
    out.push(
      'Over nine in ten went unanswered. Before changing the list, check the sending domain: a reputation '
      + 'problem looks exactly like a targeting problem from this side.',
    );
  }
  return out;
}

export function renderReport(report: ReplyReport): string {
  const table = (title: string, buckets: Bucket[]) => {
    const lines = [`### ${title}`, '', '| | sent | replied | meeting | no | silent | reply rate |', '|---|---|---|---|---|---|---|'];
    if (buckets.length === 0) lines.push('| _nothing sent_ | | | | | | |');
    for (const b of buckets) {
      lines.push(`| ${b.key} | ${b.sent} | ${b.replied} | ${b.meeting} | ${b.no} | ${b.silent} | ${pct(b.reply_rate)} |`);
    }
    return [...lines, ''].join('\n');
  };

  return [
    '## Outreach report',
    '',
    `Verdicts in the sheet: ${report.verdicts.send} send, ${report.verdicts.later} later, `
    + `${report.verdicts.skip} skip, ${report.verdicts.unqualified} not yet qualified.`,
    '',
    table('By category', report.by_category),
    table('By angle', report.by_angle),
    table('By country', report.by_country),
    '### Reading',
    '',
    ...report.reading.map((line) => `- ${line}`),
  ].join('\n');
}

export async function loadReport(transport: SheetTransport): Promise<ReplyReport> {
  const { header, rows } = await transport.read();
  return replyReport(parseSheet(header, rows));
}

/**
 * Marks rows as sent, and records what came back.
 *
 * Both go through the same boundary check as everything else: a reply is
 * recorded in our columns and never by editing the row the scraper wrote.
 */
export async function markSent(transport: SheetTransport, lines: number[], when: string): Promise<number> {
  return transport.apply(lines.flatMap((line) => verdictCells(line, { sent_at: when })));
}

export async function recordOutcome(
  transport: SheetTransport,
  line: number,
  outcome: Outcome,
): Promise<number> {
  return transport.apply(verdictCells(line, { outcome }));
}
