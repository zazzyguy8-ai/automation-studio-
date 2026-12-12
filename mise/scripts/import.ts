import { readFile } from 'node:fs/promises';
import { requireDataset, saveDataset } from '../src/store/index.js';
import { parseWorksheet, applyWorksheet } from '../src/ingest/worksheet.js';
import { bold, dim, green, red, yellow, heading, parseArgs } from '../src/lib/cli.js';

/**
 * Load a filled-in worksheet.
 *
 * Nothing is written unless the whole file parses. A half-imported catalogue
 * is worse than none: the costing would run, produce numbers, and be missing
 * exactly the recipes whose lines had a typo.
 */
async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const file = positional[0];
  if (!file) {
    console.error(red('Usage: npx tsx scripts/import.ts worksheet.txt [--dry-run]'));
    process.exit(1);
  }

  const text = await readFile(file, 'utf8');
  const parsed = parseWorksheet(text);

  console.log(heading(`Reading ${file}`));
  console.log(`  ${parsed.ingredients.length} ingredients, ${parsed.recipes.length} recipes`);

  if (parsed.problems.length > 0) {
    console.log(`\n${bold(red(`${parsed.problems.length} problems. Nothing was imported.`))}`);
    for (const p of parsed.problems) {
      const where = p.line > 0 ? `line ${p.line}` : 'recipe';
      console.log(`  ${red('x')} ${dim(where.padEnd(9))} ${p.reason}`);
      if (p.line > 0) console.log(`    ${dim(p.text)}`);
    }
    console.log(`\n${dim('Fix these and run it again. The file is read whole or not at all.')}`);
    process.exit(1);
  }

  const dishes = parsed.recipes.filter((r) => r.kind === 'dish').length;
  const noYield = parsed.ingredients.filter(
    (i) => i.yieldFactor === undefined && ['meat', 'fish', 'produce'].includes(i.category),
  );

  if (flags['dry-run'] === true) {
    console.log(`\n${green('Parses cleanly.')} Nothing written (--dry-run).`);
    return;
  }

  const data = await requireDataset();
  await saveDataset(applyWorksheet(data, parsed));

  console.log(`\n  ${green('✓')} imported: ${parsed.ingredients.length} ingredients, ` +
    `${dishes} dishes, ${parsed.recipes.length - dishes} preps`);

  console.log(`\n${bold('Still missing, on purpose')}`);
  console.log(`  ${yellow('~')} every ingredient is UNREVIEWED for allergens, so no dish can be`);
  console.log('    declared yet. Work through "Needs a person" in the app.');
  console.log(`  ${yellow('~')} no prices until supplier invoices are loaded: ${dim('npm run ingest')}`);
  if (noYield.length > 0) {
    console.log(`  ${yellow('~')} ${noYield.length} meat/fish/produce ingredients have no trim yield, so`);
    console.log('    their cost is the optimistic version until somebody weighs one case.');
  }
}

main().catch((error: unknown) => {
  console.error(red(error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
