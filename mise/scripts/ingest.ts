import { readFile } from 'node:fs/promises';
import { requireDataset, buildWorkspace } from '../src/store/index.js';
import { readInvoice, type DraftLine } from '../src/ingest/invoice.js';
import { isAutoLinkable } from '../src/ingest/match.js';
import { describeBrain, hasKey } from '../src/ingest/anthropic.js';
import { formatEur } from '../src/domain/money.js';
import { parsePack } from '../src/domain/units.js';
import { bold, dim, red, green, yellow, cyan, heading, parseArgs, padEnd } from '../src/lib/cli.js';

/**
 * Read an invoice and show what a human would be asked to confirm.
 *
 * Nothing here writes to the dataset. The point of the command is to make the
 * confirmation step visible: what was read, how confident the reader was, what
 * it matched, and what it wants a person to decide.
 */

async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const path = positional[0] ?? 'fixtures/invoices/bidfood-2026-11-24.txt';
  const supplierId = typeof flags['supplier'] === 'string' ? flags['supplier'] : 'sup-bidfood';

  const data = await requireDataset();
  const ws = buildWorkspace(data);
  const text = await readFile(path, 'utf8');

  console.log(heading('Invoice ingest'));
  console.log(`${dim('file')}    ${path}`);
  console.log(`${dim('reader')}  ${describeBrain()}`);
  if (!hasKey()) {
    console.log(dim('          Set ANTHROPIC_API_KEY in .env.local for layout-aware reading.'));
  }

  const draft = await readInvoice({
    text,
    supplierId,
    products: data.products,
    ingredients: data.ingredients,
  });

  console.log(`\n${bold('Document')}`);
  console.log(`  supplier        ${draft.supplierName ?? dim('not read')}`);
  console.log(`  invoice number  ${draft.invoiceNumber ?? dim('not read')}`);
  console.log(`  date            ${draft.date ?? dim('not read')}`);

  console.log(`\n${bold('Lines')} ${dim(`(${draft.lines.length})`)}`);
  for (const line of draft.lines) {
    printLine(line);
  }

  console.log(`\n${bold('Arithmetic')}`);
  console.log(`  lines sum to    ${formatEur(draft.computedTotalNet)}`);
  console.log(`  document states ${draft.statedTotalNet !== undefined ? formatEur(draft.statedTotalNet) : dim('nothing')}`);
  console.log(
    draft.reconciliation.ok
      ? `  ${green('reconciled')}  ${dim(draft.reconciliation.note)}`
      : `  ${red('not reconciled')}  ${draft.reconciliation.note}`,
  );

  // The queue a person actually works through.
  const auto = draft.lines.filter((l) => l.productMatches[0] && isAutoLinkable(l.productMatches[0]!) && l.confidence >= 0.8);
  const ask = draft.lines.filter((l) => !auto.includes(l));

  const codeMatched = draft.lines.filter((l) => l.productMatches[0]?.basis === 'supplier_code');
  const lowConfidence = codeMatched.filter((l) => l.confidence < 0.8);

  console.log(`\n${bold('What happens next')}`);
  console.log(`  ${green(String(auto.length))} line(s) can be posted without asking.`);
  console.log(`  ${yellow(String(ask.length))} line(s) need a person.`);
  if (lowConfidence.length > 0) {
    console.log(
      `\n  ${dim(`${lowConfidence.length} line(s) matched on the supplier's own article code but are held back ` +
        'anyway: the pattern reader tops out at 62% confidence, below the 80% needed to post')}`,
    );
    console.log(`  ${dim('unattended. With a key, Claude reads the layout and these post themselves.')}`);
  }
  if (!draft.reconciliation.ok) {
    console.log(`  ${red('The invoice does not reconcile, so nothing is posted until that is resolved.')}`);
  }

  for (const line of ask) {
    console.log(`\n  ${bold(line.rawDescription)}`);
    for (const flag of line.flags) console.log(`    ${yellow('-')} ${flag}`);
    if (line.productMatches.length > 0) {
      console.log(`    ${dim('Is this the same as:')}`);
      for (const m of line.productMatches.slice(0, 3)) {
        console.log(`      ${cyan(`${Math.round(m.score * 100)}%`)} ${padEnd(m.description, 38)} ${dim(m.reason)}`);
      }
    }
    if (line.ingredientSuggestions.length > 0) {
      console.log(`    ${dim('Which ingredient is it?')}`);
      for (const s of line.ingredientSuggestions.slice(0, 3)) {
        console.log(`      ${cyan(`${Math.round(s.score * 100)}%`)} ${s.name}`);
      }
    }
  }

  console.log(dim('\nNothing was written. Confirmation posts the lines and updates every affected recipe cost.\n'));
}

function printLine(line: DraftLine): void {
  const confidence = line.confidence >= 0.8
    ? green(`${Math.round(line.confidence * 100)}%`)
    : line.confidence >= 0.5
      ? yellow(`${Math.round(line.confidence * 100)}%`)
      : red(`${Math.round(line.confidence * 100)}%`);

  const pack = line.packSpec ? parsePack(line.packSpec) : null;
  const packNote = !line.packSpec
    ? red('no pack')
    : pack && pack.ok
      ? dim(`${line.packSpec} = ${pack.total.value}${pack.total.unit}`)
      : red(`${line.packSpec} unreadable`);

  const match = line.productMatches[0];
  const matchNote = match
    ? (match.basis === 'supplier_code' ? green('code match') : yellow(`${Math.round(match.score * 100)}% guess`))
    : red('new product');

  console.log(
    `  ${String(line.line).padStart(2)}. ${padEnd(line.rawDescription.slice(0, 36), 37)} ` +
    `${padEnd(String(line.packQty), 4)} ${padEnd(formatEur(line.lineNet), 12)} ${confidence}  ${matchNote}  ${packNote}` +
    (line.isCredit ? `  ${cyan('credit')}` : ''),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
