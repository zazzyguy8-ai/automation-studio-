import { requireDataset, buildWorkspace } from '../src/store/index.js';
import { detectPriceMoves, detectSupplierSpread, perIngredientUnit } from '../src/costing/price.js';
import { explodeUsage } from '../src/costing/usage.js';
import { formatEur, formatUnitPrice, scale } from '../src/domain/money.js';
import { bold, dim, red, green, yellow, heading, table, parseArgs, costDelta } from '../src/lib/cli.js';

/**
 * The price watch.
 *
 * Supplier prices move between deliveries and nobody reads every line of every
 * invoice. This is the report that reads them.
 */

async function main(): Promise<void> {
  const { flags } = parseArgs(process.argv.slice(2));
  const data = await requireDataset();
  const ws = buildWorkspace(data, typeof flags['as-of'] === 'string' ? flags['as-of'] : undefined);

  const moves = detectPriceMoves(ws.book, ws.ctx.ingredients, {
    asOf: ws.asOf,
    windowDays: typeof flags['window'] === 'string' ? Number(flags['window']) : 120,
    minChange: typeof flags['min-change'] === 'string' ? Number(flags['min-change']) : 0.04,
  });

  console.log(heading(`${data.restaurant.name} - price watch`));
  console.log(`${dim('as of')} ${ws.asOf}   ${dim('window')} ${flags['window'] ?? 120} days`);

  const rises = moves.filter((m) => m.direction === 'up');
  const falls = moves.filter((m) => m.direction === 'down').reverse();

  const totalExposure = moves.reduce((a, m) => a + m.annualExposure, 0);
  console.log(`\n${bold('Net effect of every move below')}  ${bold(costDelta(formatEur(totalExposure), totalExposure))} ${dim('a year')}`);

  if (rises.length > 0) {
    console.log(`\n${bold(red('Going up'))} ${dim('(ranked by what it costs over a year, not by percentage)')}`);
    console.log(table(
      [
        { header: 'Ingredient' },
        { header: 'Was', align: 'right' },
        { header: 'Now', align: 'right' },
        { header: 'Change', align: 'right' },
        { header: 'Per year', align: 'right' },
        { header: 'Seen' },
      ],
      rises.map((m) => [
        m.ingredientName,
        formatUnitPrice(m.baselinePerBaseUnit),
        formatUnitPrice(m.currentPerBaseUnit),
        red(`+${m.changePercent.toFixed(1)}%`),
        red(formatEur(m.annualExposure)),
        dim(`${m.observations} invoices`),
      ]),
    ));
  }

  if (falls.length > 0) {
    console.log(`\n${bold(green('Coming down'))}`);
    console.log(table(
      [
        { header: 'Ingredient' },
        { header: 'Was', align: 'right' },
        { header: 'Now', align: 'right' },
        { header: 'Change', align: 'right' },
        { header: 'Per year', align: 'right' },
      ],
      falls.map((m) => [
        m.ingredientName,
        formatUnitPrice(m.baselinePerBaseUnit),
        formatUnitPrice(m.currentPerBaseUnit),
        green(`${m.changePercent.toFixed(1)}%`),
        green(formatEur(Math.abs(m.annualExposure))),
      ]),
    ));
  }

  if (moves.length === 0) {
    console.log(dim('\n  Nothing moved far enough or on enough volume to be worth reporting.'));
  }

  // Which dishes a rise actually lands on. This is the join that turns a
  // purchasing report into a menu decision.
  const period = data.sales[0];
  if (period && rises.length > 0) {
    console.log(`\n${bold('Which dishes carry the rises')}`);
    for (const m of rises.slice(0, 4)) {
      const affected = data.recipes.filter((r) => r.kind === 'dish').filter((dish) => {
        const u = explodeUsage([{ recipeId: dish.id, quantity: 1, grossRevenue: 0 }], ws.ctx);
        return (u.usage.get(m.ingredientId) ?? 0) > 0;
      });
      if (affected.length === 0) continue;
      console.log(`\n  ${bold(m.ingredientName)} ${red(`+${m.changePercent.toFixed(1)}%`)}`);
      const ingredient = ws.ctx.ingredients.get(m.ingredientId);
      if (!ingredient) continue;
      // The move is priced per purchase unit; the usage below is per recipe
      // unit. Restate the rise before multiplying, or a price per bunch meets a
      // quantity in grams.
      const risePerRecipeUnit = perIngredientUnit(
        { perBaseUnit: m.currentPerBaseUnit - m.baselinePerBaseUnit, baseUnit: m.baseUnit },
        ingredient,
      );
      if (risePerRecipeUnit === null) continue;
      for (const dish of affected) {
        const u = explodeUsage([{ recipeId: dish.id, quantity: 1, grossRevenue: 0 }], ws.ctx);
        const perPortion = u.usage.get(m.ingredientId) ?? 0;
        const delta = scale(risePerRecipeUnit, perPortion);
        const sold = period.lines.find((l) => l.recipeId === dish.id)?.quantity ?? 0;
        console.log(
          `    ${dish.name.padEnd(34)} ${costDelta(`+${formatEur(delta)}`, delta)} ${dim('per portion')}` +
          (sold > 0 ? dim(`, ${formatEur(scale(delta, sold))} over ${sold} portions this month`) : ''),
        );
      }
    }
  }

  const spread = detectSupplierSpread(ws.book, ws.ctx.ingredients, ws.products, ws.suppliers, ws.asOf);
  if (spread.length > 0) {
    console.log(`\n${bold(yellow('Bought from more than one supplier, at more than one price'))}`);
    for (const s of spread) {
      console.log(`\n  ${bold(s.ingredientName)}  ${yellow(`${s.spreadPercent.toFixed(1)}% apart`)}`);
      console.log(`    ${green('cheaper')}  ${s.cheapest.supplierName.padEnd(26)} ${formatUnitPrice(s.cheapest.perBaseUnit)} / ${s.baseUnit} ${dim(`(${s.cheapest.asOf})`)}`);
      console.log(`    ${red('dearer ')}  ${s.dearest.supplierName.padEnd(26)} ${formatUnitPrice(s.dearest.perBaseUnit)} / ${s.baseUnit} ${dim(`(${s.dearest.asOf})`)}`);
      console.log(`    ${dim(`Moving everything to ${s.cheapest.supplierName} would save about ${formatEur(s.annualSaving)} a year,`)}`);
      console.log(`    ${dim('if delivery days, minimum orders and quality are genuinely equivalent.')}`);
    }
  }

  if (ws.gaps.length > 0) {
    console.log(`\n${bold(yellow('Lines that produced no price'))} ${dim(`(${ws.gaps.length})`)}`);
    for (const g of ws.gaps) {
      console.log(`  ${yellow('?')} ${g.description}`);
      console.log(`      ${dim(g.reason)} ${dim(`[needs: ${g.needs}]`)}`);
    }
  }

  console.log('');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
