import { requireDataset, buildWorkspace } from '../src/store/index.js';
import { costRecipe, explainProblem, type CostLine } from '../src/costing/rollup.js';
import { formatEur, formatUnitPrice, percentOf } from '../src/domain/money.js';
import { formatQuantity } from '../src/domain/units.js';
import { netOfVat, priceForTargetCost } from '../src/analysis/menu.js';
import { deriveAllergens, menuDeclaration } from '../src/domain/allergens.js';
import type { AllergenContribution, UnconfirmedRecipe } from '../src/domain/allergens.js';
import { bold, dim, red, yellow, green, cyan, heading, parseArgs, padEnd } from '../src/lib/cli.js';

/**
 * Cost one recipe, all the way down.
 *
 * This is the view a chef checks a dish against, so it shows the arithmetic
 * rather than only the answer: what the recipe asks for, what has to be bought
 * to produce it, the price that came off which invoice, and every assumption
 * made on the way.
 */

async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const data = await requireDataset();
  const ws = buildWorkspace(data, typeof flags['as-of'] === 'string' ? flags['as-of'] : undefined);

  const query = positional[0];
  if (!query) {
    console.log(bold('\nRecipes\n'));
    for (const r of data.recipes) {
      const price = r.menuPriceGross !== undefined ? formatEur(r.menuPriceGross) : dim('prep');
      console.log(`  ${padEnd(r.id, 22)} ${padEnd(r.name, 34)} ${price}`);
    }
    console.log(dim('\nUsage: npm run cost -- <recipe-id> [--as-of YYYY-MM-DD]\n'));
    return;
  }

  const recipe = data.recipes.find((r) => r.id === query || r.name.toLowerCase().includes(query.toLowerCase()));
  if (!recipe) {
    console.error(red(`No recipe matching "${query}".`));
    process.exit(1);
  }

  const contributions: AllergenContribution[] = [];
  const unconfirmed: UnconfirmedRecipe[] = [];
  const result = costRecipe(recipe.id, ws.ctx, contributions, unconfirmed);

  console.log(heading(`${recipe.name}  ${dim(`(${recipe.id})`)}`));
  console.log(`${dim('prices as of')} ${ws.asOf}`);

  console.log(`\n${bold('Components')}`);
  printLines(result.lines, 1);

  const perPortion = result.costPerYieldUnit;
  console.log(`\n${bold('Cost')}`);
  console.log(`  ${padEnd(`batch of ${formatQuantity(result.batchYield)}:`, 18)} ${formatEur(result.batchCost)}`);
  const perLabel = result.batchYield.unit === 'ea' ? 'per portion' : `per ${result.batchYield.unit}`;
  console.log(`  ${padEnd(`${perLabel}:`, 18)} ${bold(formatEur(perPortion))}`);

  if (recipe.menuPriceGross !== undefined) {
    const vat = recipe.vatRate ?? data.restaurant.defaultVatRate;
    const net = netOfVat(recipe.menuPriceGross, vat);
    const contribution = net - perPortion;
    const fc = percentOf(perPortion, net);
    const target = data.restaurant.targetFoodCostRatio * 100;

    console.log(`\n${bold('Margin')}`);
    console.log(`  menu price (incl. ${(vat * 100).toFixed(0)}% VAT):  ${formatEur(recipe.menuPriceGross)}`);
    console.log(`  net of VAT:                ${formatEur(net)}`);
    console.log(`  food cost:                 ${formatEur(perPortion)}`);
    console.log(`  contribution per portion:  ${bold(formatEur(contribution))}`);
    if (fc !== null) {
      const colour = fc <= target ? green : fc <= target + 5 ? yellow : red;
      console.log(`  food cost ratio:           ${colour(`${fc.toFixed(1)}%`)} ${dim(`(target ${target.toFixed(0)}%)`)}`);
      if (fc > target) {
        const t = priceForTargetCost(perPortion, data.restaurant.targetFoodCostRatio, vat);
        console.log(`  ${dim(`to reach target: ${t.rounding}`)}`);
      }
    }
  }

  // Allergens come from the same traversal, so they cannot describe a
  // different dish than the cost above.
  const derived = deriveAllergens(contributions, unconfirmed);
  const declaration = menuDeclaration(derived, 'sk');
  console.log(`\n${bold('Allergens')} ${dim('(Regulation (EU) 1169/2011, Annex II)')}`);
  if (declaration.ok) {
    console.log(`  ${cyan(declaration.numbers || 'none')}`);
    console.log(`  ${declaration.line}`);
    if (declaration.mayContainLine) console.log(`  ${dim(declaration.mayContainLine)}`);
  } else {
    console.log(`  ${red('declaration withheld')}`);
    console.log(`  ${declaration.reason}`);
    for (const b of declaration.blockedBy) {
      console.log(`    ${red('?')} ${b.name} ${dim(`(via ${b.via.join(' -> ')})`)}`);
    }
  }

  if (result.assumptions.length > 0) {
    console.log(`\n${bold('Assumptions')}`);
    for (const a of result.assumptions) {
      if (a.kind === 'no_yield_factor') {
        console.log(`  ${yellow('~')} ${a.name}: ${a.note}`);
      } else {
        console.log(`  ${yellow('~')} ${a.name}: price is ${a.daysOld} days old (${a.asOf})`);
      }
    }
  }

  if (result.problems.length > 0) {
    console.log(`\n${bold(red('Unresolved'))}`);
    for (const p of result.problems) console.log(`  ${red('x')} ${explainProblem(p)}`);
    console.log(dim(`\n  ${result.resolved.count} of ${result.resolved.of} components costed. ` +
      'The figures above are a subtotal, not a cost.'));
  }

  console.log('');
}

function printLines(lines: readonly CostLine[], depth: number): void {
  const indent = '  '.repeat(depth);
  for (const line of lines) {
    const asked = formatQuantity(line.asUsed);
    const buy = line.asPurchased && line.yieldFactor < 1
      ? dim(` -> buy ${formatQuantity(line.asPurchased)} at ${(line.yieldFactor * 100).toFixed(0)}% yield`)
      : '';
    const unitPrice = line.effectivePerBaseUnit !== undefined
      ? dim(`  @ ${formatUnitPrice(line.effectivePerBaseUnit)}`)
      : '';
    const cost = line.cost === 0 && line.effectivePerBaseUnit === undefined
      ? red('    --')
      : formatEur(line.cost);
    console.log(`${indent}${padEnd(line.label, 32 - depth * 2)} ${padEnd(asked, 14)} ${padEnd(cost, 12)}${unitPrice}${buy}`);
    if (line.children && line.children.length > 0) {
      printLines(line.children, depth + 1);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
