/**
 * Read a phone's call log and print what it says.
 *
 *   npm run report -- --demo
 *   npm run report -- --file ~/Downloads/calls.csv --job-value 220
 *   npm run report -- --demo --json
 *
 * This is the free diagnostic: nothing is installed, nothing is sent, and the
 * prospect proves his own problem with his own data. Run it before you sell
 * anything, and again every month once you have.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseCallLog } from '@/lib/responder/calllog';
import { buildCallReport, DEFAULT_VALUE } from '@/lib/responder/report';
import { defaultHours } from '@/lib/responder/hours';

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : null;
}
const has = (flag: string) => process.argv.includes(flag);

const DEMO = join(process.cwd(), 'fixtures', 'calllog', 'slovensky-export.csv');

const bar = (s: string) => `\n${'─'.repeat(70)}\n${s}\n${'─'.repeat(70)}`;
const pct = (n: number) => `${Math.round(n * 100)} %`;

function main() {
  const file = has('--demo') ? DEMO : arg('--file');
  if (!file) {
    console.error('Chýba --file <cesta k CSV>. Skús najprv: npm run report -- --demo');
    process.exit(1);
  }

  let csv: string;
  try {
    csv = readFileSync(file, 'utf8');
  } catch (err) {
    console.error(`Nedá sa prečítať "${file}": ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }

  const parsed = parseCallLog(csv);
  if (parsed.calls.length === 0) {
    console.error('\nZ tohto súboru sa nedal prečítať ani jeden hovor.');
    for (const s of parsed.skipped) console.error(`  riadok ${s.line}: ${s.reason}`);
    console.error('\nPotrebujem stĺpce s číslom, dátumom a typom hovoru. Pošli mi hlavičku súboru a doplním formát.');
    process.exit(1);
  }

  const report = buildCallReport(parsed.calls, {
    hours: defaultHours(),
    callback_window_hours: Number(arg('--callback-window') ?? 24),
    exclude: (arg('--exclude') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    value: {
      avg_job_value_eur: Number(arg('--job-value') ?? DEFAULT_VALUE.avg_job_value_eur),
      job_rate: Number(arg('--job-rate') ?? DEFAULT_VALUE.job_rate),
    },
  });

  if (has('--json')) { console.log(JSON.stringify(report, null, 2)); return; }

  const c = report.counted;
  console.log(bar('ČO HOVORÍ VÁŠ VLASTNÝ TELEFÓN'));
  console.log(`Obdobie: ${report.period.from.slice(0, 10)} – ${report.period.to.slice(0, 10)}  (${report.period.days} dní)`);
  console.log(`Prečítaných riadkov: ${c.rows_read}`);
  if (parsed.skipped.length > 0) console.log(`Nečitateľných riadkov: ${parsed.skipped.length}`);
  console.log(`Stĺpce: číslo="${parsed.columns.number}" dátum="${parsed.columns.date}" typ="${parsed.columns.type}"`);

  console.log(`\n  ${String(c.missed_calls).padStart(4)}  zmeškaných hovorov`);
  console.log(`  ${String(c.unique_callers).padStart(4)}  rôznych ľudí`);
  console.log(`  ${String(c.never_called_back).padStart(4)}  z nich NIKDY nedostalo spätný hovor`);
  console.log(`  ${String(c.answered_calls).padStart(4)}  prijatých hovorov`);

  console.log(bar('POVEDZ TOTO NAHLAS'));
  for (const h of report.headlines) console.log(`  • ${h}`);

  console.log(bar('KEDY VÁM UNIKAJÚ'));
  for (const s of report.by_scenario) {
    console.log(`  ${String(s.missed).padStart(4)}  ${s.label.padEnd(26)} ${pct(s.share)}`);
  }
  console.log('');
  for (const d of report.by_weekday) {
    const blocks = '█'.repeat(Math.round(d.missed / Math.max(1, Math.max(...report.by_weekday.map((x) => x.missed))) * 24));
    console.log(`  ${d.label.padEnd(10)} ${String(d.missed).padStart(3)}  ${blocks}`);
  }
  console.log('\n  Najhoršie hodiny:');
  for (const h of report.busiest_hours) console.log(`    ${h.label.padEnd(14)} ${h.missed}`);

  if (report.worst_callers.length > 0) {
    console.log(bar('KTO SKÚŠAL A NEDOVOLAL SA'));
    for (const w of report.worst_callers.slice(0, 8)) {
      console.log(`  ${w.number_masked.padEnd(20)} ${w.missed}× ` + `(${w.first_at.slice(0, 10)} … ${w.last_at.slice(0, 10)})`);
    }
  }

  const v = report.value_at_risk;
  console.log(bar('ČO TO MOHLO STÁŤ — ODHAD, NIE MERANIE'));
  console.log(`  ${v.low} – ${v.high} €   (stred ${v.base} €)`);
  console.log('\n  Na čom to stojí:');
  for (const a of v.assumptions) console.log(`    • ${a}`);

  if (report.notes.length > 0) {
    console.log(bar('POZOR'));
    for (const n of report.notes) console.log(`  • ${n}`);
  }

  console.log(`\n${'─'.repeat(70)}`);
  console.log('Čísla zákazníkov sú maskované a nikam sa neukladajú.');
  console.log(`${'─'.repeat(70)}\n`);
}

main();
