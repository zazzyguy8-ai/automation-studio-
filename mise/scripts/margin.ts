import { requireDataset, buildWorkspace } from '../src/store/index.js';
import { analyseMenu, actionFor, CLASS_LABEL, CLASS_MEANING, type MenuClass } from '../src/analysis/menu.js';
import { formatEur, percentOf } from '../src/domain/money.js';
import { bold, dim, red, green, yellow, cyan, heading, table, parseArgs } from '../src/lib/cli.js';

/** Where the menu earns and where it does not. */

const CLASS_COLOUR: Record<MenuClass, (s: string) => string> = {
  star: green,
  plowhorse: yellow,
  puzzle: cyan,
  dog: red,
};

async function main(): Promise<void> {
  const { flags } = parseArgs(process.argv.slice(2));
  const data = await requireDataset();
  const ws = buildWorkspace(data);
  const period = data.sales[0];
  if (!period) {
    console.error(red('No sales period in the dataset. Run "npm run seed".'));
    process.exit(1);
  }

  const analysis = analyseMenu(period.lines, ws.ctx, data.restaurant);
  const t = analysis.totals;

  console.log(heading(`${data.restaurant.name} - menu margin`));
  console.log(`${dim('period')} ${period.period.from} to ${period.period.to}   ${dim('prices as of')} ${ws.asOf}`);

  console.log(`\n${bold('Where the month went')}`);
  console.log(`  portions sold          ${t.portions.toLocaleString('en-GB')}`);
  console.log(`  revenue (gross)        ${formatEur(t.revenueGross)}`);
  console.log(`  revenue (net of VAT)   ${formatEur(t.revenueNet)}`);
  console.log(`  food cost              ${formatEur(t.foodCost)}`);
  console.log(`  contribution           ${bold(formatEur(t.contribution))}`);

  const fc = t.foodCostPercent;
  const target = analysis.targetGap.targetPercent;
  if (fc !== null) {
    const colour = fc <= target ? green : fc <= target + 3 ? yellow : red;
    console.log(`  food cost ratio        ${colour(`${fc.toFixed(1)}%`)} ${dim(`(target ${target.toFixed(0)}%)`)}`);
    const gap = analysis.targetGap.moneyAtStake;
    if (gap > 0) {
      console.log(`\n  ${red(`${formatEur(gap)}`)} ${dim('more food cost this month than the target implies.')}`);
      console.log(`  ${dim(`Annualised, that is about ${formatEur(gap * 12)}.`)}`);
    } else {
      console.log(`\n  ${green(`${formatEur(Math.abs(gap))} inside target.`)}`);
    }
  }

  console.log(`\n${bold('Dishes')} ${dim(`(sorted by what they contributed over the period)`)}`);
  const rows = analysis.dishes.map((d) => [
    d.costComplete ? ' ' : red('!'),
    d.name,
    String(d.quantitySold),
    `${d.menuShare.toFixed(1)}%`,
    formatEur(d.priceGross),
    formatEur(d.cost),
    d.foodCostPercent === null ? '--' : `${d.foodCostPercent.toFixed(1)}%`,
    formatEur(d.contribution),
    formatEur(d.totalContribution),
    CLASS_COLOUR[d.classification](CLASS_LABEL[d.classification]),
  ]);
  console.log(table(
    [
      { header: '' },
      { header: 'Dish' },
      { header: 'Sold', align: 'right' },
      { header: 'Share', align: 'right' },
      { header: 'Price', align: 'right' },
      { header: 'Cost', align: 'right' },
      { header: 'FC%', align: 'right' },
      { header: 'Margin', align: 'right' },
      { header: 'Total', align: 'right' },
      { header: 'Class' },
    ],
    rows,
  ));

  console.log(`\n${dim(`Classified against an average contribution of ${formatEur(analysis.averageContribution)} ` +
    `and a popularity line of ${analysis.popularityThreshold.toFixed(1)}% of portions.`)}`);
  for (const k of ['star', 'plowhorse', 'puzzle', 'dog'] as const) {
    console.log(`  ${CLASS_COLOUR[k](CLASS_LABEL[k].padEnd(10))} ${dim(CLASS_MEANING[k])}`);
  }

  if (flags['actions'] || flags['a']) {
    console.log(`\n${bold('What to do')}`);
    for (const d of analysis.dishes) {
      console.log(`\n  ${CLASS_COLOUR[d.classification](CLASS_LABEL[d.classification])}  ${bold(d.name)}`);
      console.log(`    ${actionFor(d, data.restaurant, analysis.averageContribution)}`);
    }
  } else {
    console.log(dim('\nRun with --actions for a recommendation per dish.'));
  }

  const incomplete = analysis.dishes.filter((d) => !d.costComplete);
  if (incomplete.length > 0) {
    console.log(`\n${bold(red('Incompletely costed'))} ${dim('- these dishes are understated above')}`);
    for (const d of incomplete) {
      console.log(`  ${red('!')} ${d.name}: ${d.costDetail.resolved.count} of ${d.costDetail.resolved.of} components priced`);
    }
  }

  if (analysis.excluded.length > 0) {
    console.log(`\n${dim('Excluded:')}`);
    for (const e of analysis.excluded) console.log(dim(`  ${e.name}: ${e.reason}`));
  }

  if (ws.gaps.length > 0) {
    console.log(`\n${bold(yellow('Invoice lines awaiting a human'))} ${dim(`(${ws.gaps.length})`)}`);
    for (const g of ws.gaps.slice(0, 8)) {
      console.log(`  ${yellow('?')} ${g.description} ${dim(`- ${g.reason}`)}`);
    }
  }

  console.log('');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
