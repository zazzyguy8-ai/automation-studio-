/**
 * The qualifier from the terminal.
 *
 *   npm run qualify -- run     --sheet fixtures/sheets/events-week-1.csv
 *   npm run qualify -- run     --sheet <google sheet url> --write
 *   npm run qualify -- report  --sheet <csv|url>
 *   npm run qualify -- sent    --sheet <csv|url> --lines 4,7,9 --write
 *   npm run qualify -- outcome --sheet <csv|url> --line 4 --outcome meeting --write
 *
 * Nothing is written without --write. The run that edits a sheet two people
 * read should have to be asked twice.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

import { CsvFileTransport, DryRunTransport, type SheetTransport } from '@/lib/qualify/transport';
import { GoogleSheetTransport, sheetConfigProblems, spreadsheetIdFrom } from '@/lib/qualify/google-sheet';
import { loadReport, markSent, recordOutcome, renderReport } from '@/lib/qualify/report';
import { qualifySheet, renderBriefs, SheetContractError } from '@/lib/qualify/run';
import { draftConfigProblems } from '@/lib/qualify/brief';
import { fixtureSiteFetcher } from '@/lib/qualify/fixture-sites';
import type { Outcome } from '@/lib/qualify/sheet';

const h1 = (s: string) => console.log(`\n\x1b[1m${s}\x1b[0m\n${'-'.repeat(s.length)}`);
const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  const v = i === -1 ? undefined : process.argv[i + 1];
  return v && !v.startsWith('--') ? v : undefined;
};
const has = (flag: string) => process.argv.includes(flag);

function usage(): never {
  console.log(`
qualify - reads the rows the scraper added, writes the verdict columns.

  run      score the pending rows and produce the briefs
  report   replies by category and by angle
  sent     mark lines as sent today
  outcome  record replied | meeting | no on one line

  --sheet <path|id|url>   a CSV file, or a Google Sheet id or URL   (required)
  --tab <name>            Google Sheets tab                         (default Leads)
  --write                 actually write; without it nothing is touched
  --limit <n>             rows to assess in this run                (default 200)
  --budget <n>            how many may come out as "send"           (default 20)
  --today <YYYY-MM-DD>    pretend it is this day
  --offline               read the fixture sites instead of the web
  --no-site               do not read anyone's website
  --init-columns          append our columns if the sheet lacks them
  --ack-consent-markets   email AT/PL/DE/DK anyway, having read the regime note
  --out <path>            where the briefs go
  --lines 4,7,9           for "sent"
  --line 4 --outcome x    for "outcome"
`.trim());
  process.exit(1);
}

function transportFor(write: boolean): SheetTransport {
  const target = arg('--sheet');
  if (!target) usage();

  let inner: SheetTransport;
  if (target.endsWith('.csv') || existsSync(target)) {
    inner = new CsvFileTransport(target);
  } else {
    const problems = sheetConfigProblems();
    if (problems.length > 0) {
      console.error('Cannot reach Google Sheets:');
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    inner = new GoogleSheetTransport({ spreadsheetId: spreadsheetIdFrom(target), tab: arg('--tab') });
  }
  return write ? inner : new DryRunTransport(inner);
}

/** Read the real web, the fixture sites, or nobody's site at all. */
function siteFetcher() {
  if (has('--no-site')) return async () => ({ status: 0, html: '' });
  if (has('--offline')) return fixtureSiteFetcher();
  return undefined;
}

async function run() {
  const write = has('--write');
  const transport = transportFor(write);
  const today = arg('--today') ?? new Date().toISOString().slice(0, 10);

  h1(`qualify ${today}`);
  console.log(transport.describe());

  const config = draftConfigProblems();
  if (config.length > 0) {
    console.log('\nNo brief can be sent until these are fixed:');
    for (const p of config) console.log(`  - ${p}`);
  }

  const result = await qualifySheet({
    transport,
    today,
    limit: Number(arg('--limit') ?? 200),
    budget: Number(arg('--budget') ?? 20),
    initColumns: has('--init-columns'),
    acknowledgeConsentMarkets: has('--ack-consent-markets'),
    fetcher: siteFetcher(),
    onRow: (row, outcome) => {
      const label = outcome.kind === 'assessed'
        ? `${outcome.assessment.score} ${outcome.assessment.verdict}`
        : (outcome.kind === 'duplicate' ? `dup of ${outcome.of}` : 'cannot qualify');
      console.log(`  line ${String(row.line).padStart(4)}  ${label.padEnd(13)}  ${row.lead.company || '(no name)'}`);
    },
  });

  h1('Result');
  console.log(`${result.pending} pending, ${result.assessed} assessed, ${result.sites_unread} site(s) unreadable.`);
  console.log(`send ${result.verdicts.send} · later ${result.verdicts.later} · skip ${result.verdicts.skip}`);
  console.log(write ? `${result.cells_written} cells written.` : 'Dry run: nothing was written. Add --write.');

  for (const held of result.held) console.log(`  held   line ${held.line} ${held.company}: ${held.reason}`);
  for (const failed of result.failures) console.log(`  failed line ${failed.line} ${failed.company}: ${failed.reason}`);
  for (const note of result.notes) console.log(`  note   line ${note.line} ${note.company}: ${note.reason}`);

  const out = arg('--out') ?? join('.data', 'outreach', `${today}-briefs.md`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, renderBriefs(result), 'utf8');
  console.log(`\n${result.briefs.length} brief(s) -> ${out}`);

  const blocked = result.briefs.filter((b) => b.blockers.length > 0).length;
  if (blocked > 0) console.log(`${blocked} of them cannot be sent yet; the reasons are in the file.`);
}

async function report() {
  const transport = transportFor(false);
  h1('report');
  console.log(transport.describe());
  console.log(`\n${renderReport(await loadReport(transport))}`);
}

async function sent() {
  const write = has('--write');
  const transport = transportFor(write);
  const lines = (arg('--lines') ?? '').split(',').map((s) => Number(s.trim())).filter((n) => n > 1);
  if (lines.length === 0) usage();
  const when = arg('--today') ?? new Date().toISOString().slice(0, 10);
  const written = await markSent(transport, lines, when);
  console.log(write
    ? `Marked ${lines.length} line(s) sent on ${when} (${written} cells).`
    : `Dry run: would mark line(s) ${lines.join(', ')} sent on ${when}. Add --write.`);
}

async function outcome() {
  const write = has('--write');
  const transport = transportFor(write);
  const line = Number(arg('--line'));
  const value = (arg('--outcome') ?? '') as Outcome;
  if (!line || !['replied', 'meeting', 'no'].includes(value)) usage();
  await recordOutcome(transport, line, value);
  console.log(write ? `Line ${line}: ${value}.` : `Dry run: would set line ${line} to ${value}. Add --write.`);
}

async function main() {
  const command = process.argv[2];
  try {
    if (command === 'run') await run();
    else if (command === 'report') await report();
    else if (command === 'sent') await sent();
    else if (command === 'outcome') await outcome();
    else usage();
  } catch (err) {
    if (err instanceof SheetContractError) {
      console.error(`\nThe sheet does not match the contract: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
