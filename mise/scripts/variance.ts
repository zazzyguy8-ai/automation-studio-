import { requireDataset, buildWorkspace, pricePointsInPeriod } from '../src/store/index.js';
import { analyseVariance, readVariance } from '../src/analysis/variance.js';
import { analyseMenu } from '../src/analysis/menu.js';
import { formatEur, percentOf } from '../src/domain/money.js';
import { formatQuantity } from '../src/domain/units.js';
import { bold, dim, red, green, yellow, heading, table, parseArgs, costDelta } from '../src/lib/cli.js';

/**
 * Theoretical versus actual.
 *
 * The one report that answers "where is the money going" rather than "where did
 * it go". Everything is ranked by euros, because a 61% variance on parsley and
 * a 9% variance on pork loin look equally alarming in percentage terms and are
 * not remotely the same problem.
 */

async function main(): Promise<void> {
  const { flags } = parseArgs(process.argv.slice(2));
  const data = await requireDataset();
  const ws = buildWorkspace(data);

  const period = data.sales[0];
  const opening = data.stockCounts.find((s) => s.date === period?.period.from);
  const closing = data.stockCounts.find((s) => s.date === period?.period.to);
  if (!period || !opening || !closing) {
    console.error(red('Need a sales period and two stock counts. Run "npm run seed".'));
    process.exit(1);
  }

  const report = analyseVariance(
    {
      sales: period.lines,
      opening,
      closing,
      purchases: pricePointsInPeriod(ws, period.period),
    },
    ws.ctx,
    ws.book,
  );

  console.log(heading(`${data.restaurant.name} - usage variance`));
  console.log(`${dim('period')} ${period.period.from} to ${period.period.to}`);
  console.log(dim(`opening count ${opening.date}, closing count ${closing.date}`));

  const t = report.totals;
  console.log(`\n${bold('The gap')}`);
  console.log(`  what the recipes say should have been used   ${formatEur(t.theoreticalValue)}`);
  console.log(`  what the stock movement says was used        ${formatEur(t.actualValue)}`);
  const sign = t.varianceValue >= 0 ? '+' : '-';
  console.log(`  difference                                   ${bold(costDelta(`${sign}${formatEur(Math.abs(t.varianceValue))}`, t.varianceValue))}` +
    (t.variancePercent !== null ? ` ${dim(`(${t.variancePercent >= 0 ? '+' : ''}${t.variancePercent.toFixed(1)}%)`)}` : ''));

  // Restate the gap against revenue, because that is the number an operator
  // actually manages to.
  const menu = analyseMenu(period.lines, ws.ctx, data.restaurant);
  const theoreticalFc = menu.totals.foodCostPercent;
  const actualFc = percentOf(menu.totals.foodCost + t.varianceValue, menu.totals.revenueNet);
  if (theoreticalFc !== null && actualFc !== null) {
    console.log(`\n${bold('What that does to food cost')}`);
    console.log(`  theoretical, from the recipes   ${green(`${theoreticalFc.toFixed(1)}%`)}`);
    console.log(`  actual, from the stock          ${(actualFc > data.restaurant.targetFoodCostRatio * 100 ? red : yellow)(`${actualFc.toFixed(1)}%`)}`);
    console.log(`  ${dim(`target ${(data.restaurant.targetFoodCostRatio * 100).toFixed(0)}%`)}`);
    console.log(`\n  ${dim('This is the gap a P&L cannot show you: the menu is priced correctly and')}`);
    console.log(`  ${dim('the kitchen is still losing ' + formatEur(t.varianceValue) + ' a month, or about ' + formatEur(t.varianceValue * 12) + ' a year.')}`);
  }

  const limit = typeof flags['limit'] === 'string' ? Number(flags['limit']) : 12;
  const worst = report.items.filter((i) => Math.abs(i.varianceValue) >= 1_000_000).slice(0, limit);

  console.log(`\n${bold('Worst by money')} ${dim('(variance of EUR 1 or more)')}`);
  console.log(table(
    [
      { header: 'Ingredient' },
      { header: 'Should have used', align: 'right' },
      { header: 'Actually used', align: 'right' },
      { header: 'Variance', align: 'right' },
      { header: '%', align: 'right' },
      { header: 'Cost', align: 'right' },
    ],
    worst.map((i) => [
      i.name,
      formatQuantity({ value: i.theoreticalQty, unit: i.unit }),
      formatQuantity({ value: i.actualQty, unit: i.unit }),
      formatQuantity({ value: Math.abs(i.varianceQty), unit: i.unit }),
      i.variancePercent === null ? '--' : `${i.variancePercent >= 0 ? '+' : ''}${i.variancePercent.toFixed(1)}%`,
      costDelta(formatEur(i.varianceValue), i.varianceValue),
    ]),
  ));

  console.log(`\n${bold('What to check')}`);
  for (const i of worst.slice(0, 5)) {
    console.log(`\n  ${bold(i.name)}  ${costDelta(formatEur(i.varianceValue), i.varianceValue)}`);
    console.log(`    ${readVariance(i)}`);
  }

  // The point of ranking by money, made explicitly.
  const bigPercent = [...report.items]
    .filter((i) => i.variancePercent !== null && i.variancePercent > 25 && Math.abs(i.varianceValue) < 20_000_000)
    .sort((a, b) => (b.variancePercent ?? 0) - (a.variancePercent ?? 0))
    .slice(0, 3);
  if (bigPercent.length > 0) {
    console.log(`\n${bold('Large percentages that are not worth your morning')}`);
    for (const i of bigPercent) {
      console.log(`  ${dim(`${i.name}: ${i.variancePercent!.toFixed(0)}% over, which is ${formatEur(i.varianceValue)}.`)}`);
    }
  }

  if (report.incomplete.length > 0) {
    console.log(`\n${bold(yellow('Not counted'))} ${dim(`(${report.incomplete.length} ingredients excluded from the figures above)`)}`);
    for (const i of report.incomplete.slice(0, 10)) {
      console.log(`  ${yellow('?')} ${i.name} ${dim(`- ${i.reason}`)}`);
    }
  }
  if (report.unexplodedRecipeIds.length > 0) {
    console.log(`\n${red('Dishes that sold but could not be exploded:')} ${report.unexplodedRecipeIds.join(', ')}`);
    for (const p of report.usageProblems.slice(0, 5)) console.log(dim(`  ${p}`));
  }

  console.log('');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
