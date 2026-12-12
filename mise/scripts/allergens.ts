import { requireDataset, buildWorkspace } from '../src/store/index.js';
import { costRecipe } from '../src/costing/rollup.js';
import {
  deriveAllergens, menuDeclaration, suitableFor, ALLERGENS, ALLERGEN_META,
  isAllergenKey, type AllergenContribution, type AllergenKey, type UnconfirmedRecipe,
} from '../src/domain/allergens.js';
import { bold, dim, red, green, yellow, cyan, heading, table, parseArgs } from '../src/lib/cli.js';

/**
 * The allergen matrix, and the menu text that comes out of it.
 *
 * Derived from the same recipe tree the costing walks, which is the point: an
 * allergen folder maintained separately from the recipes drifts from the
 * kitchen the week somebody changes a sauce.
 */

async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const data = await requireDataset();
  const ws = buildWorkspace(data);
  const lang = flags['en'] ? 'en' : 'sk';

  const dishes = data.recipes.filter((r) => r.kind === 'dish');
  const derivedByDish = new Map<string, ReturnType<typeof deriveAllergens>>();
  for (const dish of dishes) {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe(dish.id, ws.ctx, contributions, unconfirmed);
    derivedByDish.set(dish.id, deriveAllergens(contributions, unconfirmed));
  }

  // "Which dishes can I give someone avoiding X?" -- the question a waiter is
  // actually asked, mid-service, by someone whose answer matters.
  const avoiding = positional.filter(isAllergenKey);
  if (positional.length > 0 && avoiding.length === 0) {
    console.error(red(`Unknown allergen "${positional.join(' ')}". Known: ${ALLERGENS.join(', ')}`));
    process.exit(1);
  }

  if (avoiding.length > 0) {
    console.log(heading(`Dishes for a guest avoiding ${avoiding.map((a) => ALLERGEN_META[a].en.toLowerCase()).join(' and ')}`));
    const safe: string[] = [];
    const unsafe: string[] = [];
    const cannotSay: string[] = [];
    for (const dish of dishes) {
      const verdict = suitableFor(derivedByDish.get(dish.id)!, avoiding);
      const row = `  ${dish.name.padEnd(34)} ${dim(verdict.because)}`;
      if (verdict.verdict === 'yes') safe.push(row);
      else if (verdict.verdict === 'no') unsafe.push(row);
      else cannotSay.push(row);
    }
    if (safe.length) {
      console.log(`\n${bold(green('Yes'))}`);
      safe.forEach((r) => console.log(r));
    }
    if (cannotSay.length) {
      console.log(`\n${bold(yellow('Cannot say'))} ${dim('- do not serve these as safe without checking')}`);
      cannotSay.forEach((r) => console.log(r));
    }
    if (unsafe.length) {
      console.log(`\n${bold(red('No'))}`);
      unsafe.forEach((r) => console.log(r));
    }
    console.log('');
    return;
  }

  console.log(heading(`${data.restaurant.name} - allergen matrix`));
  console.log(dim('Regulation (EU) 1169/2011, Annex II. Numbers follow the Annex II order,'));
  console.log(dim('as printed on Slovak and Czech menus. Operational tool, not legal advice.'));

  // The matrix.
  const used = ALLERGENS.filter((a) =>
    [...derivedByDish.values()].some((d) => d.contains.includes(a) || d.mayContain.includes(a)),
  );
  const rows = dishes.map((dish) => {
    const d = derivedByDish.get(dish.id)!;
    return [
      d.complete ? ' ' : red('!'),
      dish.name,
      ...used.map((a) => {
        if (d.contains.includes(a)) return red('X');
        if (d.mayContain.includes(a)) return yellow('t');
        return d.complete ? dim('.') : dim('?');
      }),
    ];
  });
  console.log('');
  console.log(table(
    [
      { header: '' },
      { header: 'Dish' },
      ...used.map((a) => ({ header: String(ALLERGEN_META[a].number), align: 'right' as const })),
    ],
    rows,
  ));
  console.log(dim(`\n  ${red('X')} contains    ${yellow('t')} may contain traces    .  absent    ${dim('?')} not established`));
  console.log('');
  for (const a of used) {
    console.log(dim(`  ${String(ALLERGEN_META[a].number).padStart(2)}  ${lang === 'sk' ? ALLERGEN_META[a].sk : ALLERGEN_META[a].en}`));
  }

  console.log(`\n${bold('Menu text')}`);
  for (const dish of dishes) {
    const d = derivedByDish.get(dish.id)!;
    const declaration = menuDeclaration(d, lang);
    console.log(`\n  ${bold(dish.name)}`);
    if (declaration.ok) {
      console.log(`    ${cyan(declaration.numbers || '-')}   ${declaration.line}`);
      if (declaration.mayContainLine) console.log(`    ${dim(declaration.mayContainLine)}`);
    } else {
      console.log(`    ${red('WITHHELD')}  ${declaration.reason}`);
    }
  }

  const blocked = dishes.filter((d) => !derivedByDish.get(d.id)!.complete);
  if (blocked.length > 0) {
    const needed = new Map<string, string[]>();
    for (const dish of blocked) {
      for (const u of derivedByDish.get(dish.id)!.unreviewed) {
        needed.set(u.name, [...(needed.get(u.name) ?? []), dish.name]);
      }
    }
    console.log(`\n${bold(red('To publish a complete menu, check these ingredients'))}`);
    console.log(dim('  Each needs a supplier specification confirming which of the 14 it carries.'));
    for (const [ingredient, dishNames] of needed) {
      console.log(`\n  ${bold(ingredient)}`);
      console.log(`    ${dim(`blocks ${dishNames.length} dish(es): ${dishNames.join(', ')}`)}`);
    }
    console.log(`\n  ${dim(`${blocked.length} of ${dishes.length} dishes cannot be declared until then.`)}`);
  }

  console.log('');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
