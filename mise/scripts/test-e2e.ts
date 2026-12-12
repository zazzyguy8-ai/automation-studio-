delete process.env.ANTHROPIC_API_KEY;

import { requireDataset, buildWorkspace, pricePointsInPeriod } from '../src/store/index.js';
import { costRecipe } from '../src/costing/rollup.js';
import { detectPriceMoves, detectSupplierSpread } from '../src/costing/price.js';
import { analyseMenu } from '../src/analysis/menu.js';
import { analyseVariance } from '../src/analysis/variance.js';
import { explodeUsage } from '../src/costing/usage.js';
import { deriveAllergens, menuDeclaration, type AllergenContribution, type UnconfirmedRecipe } from '../src/domain/allergens.js';
import { toEur, percentOf } from '../src/domain/money.js';
import { describe, ok, equal, close, report } from '../src/lib/expect.js';

/**
 * The whole spine over the demo restaurant.
 *
 * These assertions are about internal consistency rather than exact figures:
 * that the parts agree with each other, that nothing silently drops, and that
 * the numbers the UI would show reconcile with the ones the CLI shows.
 */

async function main(): Promise<void> {
  const data = await requireDataset();
  const ws = buildWorkspace(data);
  const period = data.sales[0]!;

  describe('The dataset loads and indexes');
  equal(data.restaurant.id, 'podhradie', 'the restaurant is there');
  ok(data.invoices.length > 50, `${data.invoices.length} invoices were seeded`);
  ok(ws.book.ingredientIds().length > 30, `${ws.book.ingredientIds().length} ingredients have a price history`);
  equal(ws.asOf, '2026-11-30', 'as-of is the latest invoice date');

  describe('Every invoice line is either a price or a named gap');
  {
    const totalLines = data.invoices.reduce((a, i) => a + i.lines.length, 0);
    const credits = data.invoices.reduce((a, i) => a + i.lines.filter((l) => l.isCredit).length, 0);
    const prices = ws.book.ingredientIds().reduce((a, id) => a + ws.book.history(id).length, 0);
    equal(prices + ws.gaps.length + credits, totalLines,
      `${prices} prices + ${ws.gaps.length} gaps + ${credits} credits accounts for all ${totalLines} lines`);
    ok(ws.gaps.length === 3, 'the three deliberately unreadable lines are the only gaps');
    ok(ws.gaps.every((g) => g.reason.length > 0 && g.needs.length > 0), 'each gap names what it needs');
  }

  describe('Every dish costs, and nothing is silently incomplete');
  {
    const dishes = data.recipes.filter((r) => r.kind === 'dish');
    for (const dish of dishes) {
      const r = costRecipe(dish.id, ws.ctx);
      ok(r.batchCost > 0, `${dish.name} has a cost above zero`);
      ok(r.complete, `${dish.name} costs completely, with no unresolved components`);
    }
  }

  describe('Nested sub-recipes resolve');
  {
    // The ragù contains the demi-glace, which is two levels below the dish.
    const ragu = costRecipe('dish-ragu-pasta', ws.ctx);
    const raguLine = ragu.lines.find((l) => l.ref.kind === 'recipe' && l.ref.id === 'prep-ragu');
    ok(raguLine !== undefined, 'the dish contains the ragù');
    ok(raguLine!.children!.some((c) => c.ref.kind === 'recipe' && c.ref.id === 'prep-demi'),
      'and the ragù contains the demi-glace, two levels deep');
    const demiLine = raguLine!.children!.find((c) => c.ref.kind === 'recipe' && c.ref.id === 'prep-demi')!;
    ok(demiLine.children!.length > 0, 'whose own components are reachable');
    ok(demiLine.cost > 0, 'and cost something');
  }

  describe('Allergens travel up the tree from where they actually are');
  {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe('dish-chicken', ws.ctx, contributions, unconfirmed);
    const d = deriveAllergens(contributions, unconfirmed);
    // Celery comes from the celeriac inside the demi-glace; sulphites from the
    // red wine in the same prep; milk from the butter in the garlic butter.
    ok(d.contains.includes('celery'), 'celery reaches the dish from celeriac inside the demi-glace');
    equal(d.attribution['celery'], ['Celeriac'], 'and is attributed to it');
    ok(d.contains.includes('sulphites'), 'sulphites reach it from the red wine in the same prep');
    ok(d.contains.includes('milk'), 'milk reaches it from the butter inside the garlic butter');
    ok(d.complete, 'every ingredient in this dish has been reviewed');
    const decl = menuDeclaration(d, 'sk');
    ok(decl.ok && decl.numbers === '7, 9, 12', `the Slovak menu numbers are 7, 9, 12`);
  }

  describe('An unreviewed ingredient blocks exactly the dishes that contain it');
  {
    const blocked: string[] = [];
    for (const dish of data.recipes.filter((r) => r.kind === 'dish')) {
      const contributions: AllergenContribution[] = [];
      const unconfirmed: UnconfirmedRecipe[] = [];
      costRecipe(dish.id, ws.ctx, contributions, unconfirmed);
      if (!deriveAllergens(contributions, unconfirmed).complete) blocked.push(dish.id);
    }
    equal(blocked.sort(), ['dish-halusky', 'dish-mushroom', 'dish-soup'],
      'the three dishes using an unreviewed ingredient are blocked, and only those');

    // Those dishes still cost. Costing and declaring are separate decisions.
    for (const id of blocked) {
      ok(costRecipe(id, ws.ctx).complete, `${id} still costs completely despite being undeclarable`);
    }
  }

  describe('The menu analysis reconciles with the dish costs');
  {
    const menu = analyseMenu(period.lines, ws.ctx, data.restaurant);
    equal(menu.excluded.length, 0, 'every sold item is a priced dish');
    equal(menu.dishes.length, 10, 'all ten dishes are analysed');

    // The headline food cost must equal the sum of the parts.
    const recomputed = menu.dishes.reduce((a, d) => a + d.cost * d.quantitySold, 0);
    close(toEur(menu.totals.foodCost), toEur(recomputed), 0.01,
      'total food cost is the sum of cost times quantity');

    const net = menu.dishes.reduce((a, d) => a + d.priceNet * d.quantitySold, 0);
    close(toEur(menu.totals.revenueNet), toEur(net), 0.01, 'and net revenue likewise');

    ok(menu.totals.revenueNet < menu.totals.revenueGross, 'net revenue is below gross, because VAT was removed');
    const fc = menu.totals.foodCostPercent!;
    ok(fc > 15 && fc < 45, `the food cost ratio of ${fc.toFixed(1)}% is in a plausible range`);

    // Contribution identity.
    close(toEur(menu.totals.contribution), toEur(menu.totals.revenueNet - menu.totals.foodCost), 0.01,
      'contribution is net revenue less food cost');

    for (const d of menu.dishes) {
      close(toEur(d.contribution), toEur(d.priceNet - d.cost), 0.001, `${d.name}: contribution is price less cost`);
    }
    ok(menu.dishes.every((d) => d.costComplete), 'every dish is completely costed');
    ok(new Set(menu.dishes.map((d) => d.classification)).size >= 3, 'the menu spans at least three quadrants');
  }

  describe('Variance reconciles against the stocktakes');
  {
    const opening = data.stockCounts.find((s) => s.date === period.period.from)!;
    const closing = data.stockCounts.find((s) => s.date === period.period.to)!;
    const report_ = analyseVariance(
      { sales: period.lines, opening, closing, purchases: pricePointsInPeriod(ws, period.period) },
      ws.ctx, ws.book,
    );

    ok(report_.items.length > 20, `${report_.items.length} ingredients were measured`);
    equal(report_.unexplodedRecipeIds.length, 0, 'every sold dish exploded into ingredients');
    equal(report_.usageProblems.length, 0, 'with no usage problems');

    for (const i of report_.items) {
      close(i.actualQty, i.openingQty + i.purchasedQty - i.closingQty, 0.01,
        `${i.name}: actual equals opening plus purchases less closing`);
      close(i.varianceQty, i.actualQty - i.theoreticalQty, 0.01, `${i.name}: variance is actual less theoretical`);
    }

    // The designed findings must be the ones that surface.
    const worst = report_.items.slice(0, 5).map((i) => i.ingredientId);
    ok(worst.includes('pork-loin'), 'the over-portioned pork loin is in the top five by money');
    ok(worst.includes('butter'), 'as is the unrecorded butter');

    // The point of ranking by money: pepper is 86% over and nearly free.
    const pepper = report_.items.find((i) => i.ingredientId === 'pepper')!;
    ok(pepper.variancePercent! > 50, `pepper is ${pepper.variancePercent!.toFixed(0)}% over`);
    ok(toEur(pepper.varianceValue) < 10, 'but worth under EUR 10, so it ranks below items with smaller percentages');
    const pepperRank = report_.items.findIndex((i) => i.ingredientId === 'pepper');
    const porkRank = report_.items.findIndex((i) => i.ingredientId === 'pork-loin');
    ok(porkRank < pepperRank, 'and pork loin, at a smaller percentage, ranks above it');

    // Actual food cost must exceed theoretical, which is the whole argument.
    const menu = analyseMenu(period.lines, ws.ctx, data.restaurant);
    const theoretical = menu.totals.foodCostPercent!;
    const actual = percentOf(menu.totals.foodCost + report_.totals.varianceValue, menu.totals.revenueNet)!;
    ok(actual > theoretical, `actual food cost ${actual.toFixed(1)}% exceeds theoretical ${theoretical.toFixed(1)}%`);
  }

  describe('The price watch finds what was planted, and ignores what was not');
  {
    const moves = detectPriceMoves(ws.book, ws.ctx.ingredients, { asOf: ws.asOf });
    const names = moves.map((m) => m.ingredientId);
    ok(names.includes('butter'), 'the butter spike is found');
    ok(names.includes('chicken-thigh'), 'the chicken creep is found');
    ok(!names.includes('potato'), 'the seasonal potato bounce raises nothing');
    ok(!names.includes('onion'), 'nor the onion bounce');
    ok(!names.includes('carrot'), 'and a flat price raises nothing');

    // Ranked by money, so the answer does not change with the percentage.
    for (let i = 1; i < moves.length; i++) {
      ok(moves[i - 1]!.annualExposure >= moves[i]!.annualExposure, `move ${i} is ranked by annual exposure`);
    }
    const butter = moves.find((m) => m.ingredientId === 'butter')!;
    ok(butter.changePercent > 20, `butter rose ${butter.changePercent.toFixed(1)}%`);
    ok(toEur(butter.annualExposure) > 300, `costing ${toEur(butter.annualExposure).toFixed(0)} a year`);

    const falls = moves.filter((m) => m.direction === 'down');
    ok(falls.length > 0, 'and falls are reported too, not only rises');

    const spread = detectSupplierSpread(ws.book, ws.ctx.ingredients, ws.products, ws.suppliers, ws.asOf);
    ok(spread.some((s) => s.ingredientId === 'parmesan'),
      'the parmesan bought from two suppliers at two prices is surfaced');
  }

  describe('Usage explodes consistently with the recipes');
  {
    const usage = explodeUsage(period.lines, ws.ctx);
    equal(usage.problems.length, 0, 'no explosion problems');
    // A single chicken dish uses chicken; the sales mix must too.
    const perPortion = explodeUsage([{ recipeId: 'dish-chicken', quantity: 1, grossRevenue: 0 }], ws.ctx);
    const sold = period.lines.find((l) => l.recipeId === 'dish-chicken')!.quantity;
    close(
      usage.usage.get('chicken-thigh')!,
      perPortion.usage.get('chicken-thigh')! * sold,
      0.1,
      'total chicken usage is one portion times the number sold',
    );
    // 200 g plated at 68% yield is 294.1 g purchased.
    close(perPortion.usage.get('chicken-thigh')!, 294.118, 0.01, 'and one portion needs 294 g purchased for 200 g plated');
  }
}

main().then(
  () => report('end to end'),
  (error: unknown) => { console.error(error); process.exit(1); },
);
