import type { Ingredient, Recipe, Restaurant, SalesLine, StockCount } from '../src/catalog/types.js';
import { analyseMenu, netOfVat, grossOfNet, priceForTargetCost, roundToMenuPrice } from '../src/analysis/menu.js';
import { analyseVariance, readVariance } from '../src/analysis/variance.js';
import { PriceBook } from '../src/costing/price.js';
import type { CostingContext, PriceQuote } from '../src/costing/rollup.js';
import { eur, toEur } from '../src/domain/money.js';
import { UNREVIEWED } from '../src/domain/allergens.js';
import { describe, ok, equal, close, throws, report } from '../src/lib/expect.js';

const RESTAURANT: Restaurant = {
  id: 'r', name: 'R', country: 'SK', currency: 'EUR',
  defaultVatRate: 0.19, targetFoodCostRatio: 0.3,
};

const ing = (id: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id, name: id, category: 'test', baseUnit: 'g', allergens: UNREVIEWED,
  provenance: { kind: 'seed' }, ...over,
});

const dish = (id: string, price: number, components: Recipe['components']): Recipe => ({
  id, name: id, kind: 'dish', batchYield: { value: 1, unit: 'ea' }, components,
  menuPriceGross: eur(price), provenance: { kind: 'seed' },
  confirmedAt: '2026-01-01T00:00:00.000Z',
});

function ctxOf(ingredients: Ingredient[], recipes: Recipe[], prices: Record<string, number>): CostingContext {
  return {
    ingredients: new Map(ingredients.map((i) => [i.id, i])),
    recipes: new Map(recipes.map((r) => [r.id, r])),
    priceFor: (id): PriceQuote | null =>
      prices[id] === undefined
        ? null
        : { perBaseUnit: eur(prices[id]!), baseUnit: 'g', asOf: '2026-11-25', invoiceId: 'i', supplierProductId: 'p' },
    asOf: '2026-11-30',
  };
}

describe('VAT is removed before cost is compared to price');
equal(toEur(netOfVat(eur(11.9), 0.19)), 10, '11.90 gross at 19% VAT is 10.00 net');
equal(toEur(netOfVat(eur(12.3), 0.23)), 10, '12.30 gross at 23% VAT is 10.00 net');
equal(toEur(netOfVat(eur(10), 0)), 10, 'zero VAT changes nothing');
close(toEur(grossOfNet(netOfVat(eur(13.9), 0.19), 0.19)), 13.9, 0.0001, 'the round trip returns the gross price');
throws(() => netOfVat(eur(10), -1), 'a VAT rate of -100% is refused rather than dividing by zero');
{
  // The error this prevents: a EUR 3.00 cost against a EUR 11.90 gross price
  // reads as 25%, when the real food cost is 30%.
  const wrong = 3 / 11.9;
  const right = 3 / toEur(netOfVat(eur(11.9), 0.19));
  close(wrong * 100, 25.2, 0.1, 'costing against the gross price says 25.2%');
  close(right * 100, 30.0, 0.1, 'costing against the net price says 30.0%');
}

describe('Pricing to a target');
{
  const t = priceForTargetCost(eur(3), 0.3, 0.19);
  close(toEur(t.exactGross), 11.9, 0.01, 'a EUR 3.00 cost at a 30% target needs EUR 11.90 gross');
  equal(toEur(t.suggestedGross), 11.9, 'which is already a menu-shaped price');
  throws(() => priceForTargetCost(eur(3), 0, 0.19), 'a zero target ratio is refused');
}
equal(toEur(roundToMenuPrice(eur(11.2))), 11.5, '11.20 rounds up to 11.50');
equal(toEur(roundToMenuPrice(eur(11.6))), 11.9, '11.60 rounds up to 11.90');
equal(toEur(roundToMenuPrice(eur(11.95))), 12.5, '11.95 rounds up to 12.50');
equal(toEur(roundToMenuPrice(eur(11.5))), 11.5, 'an exact .50 is left alone');

describe('Menu engineering classifies on both axes');
{
  const ingredients = [ing('cheap'), ing('dear')];
  const recipes = [
    dish('popular-profitable', 20, [{ ref: { kind: 'ingredient', id: 'cheap' }, quantity: { value: 100, unit: 'g' } }]),
    dish('popular-poor', 5, [{ ref: { kind: 'ingredient', id: 'dear' }, quantity: { value: 100, unit: 'g' } }]),
    dish('rare-profitable', 30, [{ ref: { kind: 'ingredient', id: 'cheap' }, quantity: { value: 100, unit: 'g' } }]),
    dish('rare-poor', 5, [{ ref: { kind: 'ingredient', id: 'dear' }, quantity: { value: 150, unit: 'g' } }]),
  ];
  const sales: SalesLine[] = [
    { recipeId: 'popular-profitable', quantity: 400, grossRevenue: eur(8000) },
    { recipeId: 'popular-poor', quantity: 400, grossRevenue: eur(2000) },
    { recipeId: 'rare-profitable', quantity: 20, grossRevenue: eur(600) },
    { recipeId: 'rare-poor', quantity: 20, grossRevenue: eur(100) },
  ];
  const a = analyseMenu(sales, ctxOf(ingredients, recipes, { cheap: 0.01, dear: 0.02 }), RESTAURANT);
  const byId = new Map(a.dishes.map((d) => [d.recipeId, d]));
  equal(byId.get('popular-profitable')!.classification, 'star', 'sells often and earns well: star');
  equal(byId.get('popular-poor')!.classification, 'plowhorse', 'sells often, earns little: plowhorse');
  equal(byId.get('rare-profitable')!.classification, 'puzzle', 'earns well, sells rarely: puzzle');
  equal(byId.get('rare-poor')!.classification, 'dog', 'neither: dog');
  equal(a.totals.portions, 840, 'portions are totalled');
  ok(a.dishes[0]!.totalContribution >= a.dishes[1]!.totalContribution, 'dishes are sorted by total contribution');
}

describe('A dish that cannot be fully costed is flagged, not quietly understated');
{
  const recipes = [dish('d', 10, [
    { ref: { kind: 'ingredient', id: 'known' }, quantity: { value: 100, unit: 'g' } },
    { ref: { kind: 'ingredient', id: 'unknown' }, quantity: { value: 100, unit: 'g' } },
  ])];
  const a = analyseMenu(
    [{ recipeId: 'd', quantity: 10, grossRevenue: eur(100) }],
    ctxOf([ing('known'), ing('unknown')], recipes, { known: 0.01 }),
    RESTAURANT,
  );
  ok(!a.dishes[0]!.costComplete, 'the dish is marked incompletely costed');
  equal(a.dishes[0]!.costDetail.resolved, { of: 2, count: 1 }, 'with the count of what resolved');
}

describe('Dishes without a price, and preps, are excluded with a reason');
{
  const noPrice: Recipe = { ...dish('d', 10, []), menuPriceGross: undefined };
  const prep: Recipe = { ...dish('p', 10, []), kind: 'prep' };
  const a = analyseMenu(
    [{ recipeId: 'd', quantity: 1, grossRevenue: 0 }, { recipeId: 'p', quantity: 1, grossRevenue: 0 },
     { recipeId: 'ghost', quantity: 1, grossRevenue: 0 }],
    ctxOf([], [noPrice, prep], {}),
    RESTAURANT,
  );
  equal(a.excluded.length, 3, 'all three are excluded');
  ok(a.excluded.some((e) => e.reason.includes('no menu price')), 'the unpriced dish says so');
  ok(a.excluded.some((e) => e.reason === 'not a dish'), 'the prep says so');
  ok(a.excluded.some((e) => e.reason === 'recipe not found'), 'the missing recipe says so');
}

describe('Variance is actual minus theoretical, valued in money');
{
  const ingredients = [ing('meat', { yieldFactor: 1 })];
  const recipes = [dish('d', 10, [{ ref: { kind: 'ingredient', id: 'meat' }, quantity: { value: 100, unit: 'g' } }])];
  const ctx = ctxOf(ingredients, recipes, { meat: 0.01 });
  const book = new PriceBook([{
    supplierProductId: 'p', ingredientId: 'meat', date: '2026-11-10',
    perBaseUnit: eur(0.01), baseUnit: 'g', baseUnitsPurchased: 10000, invoiceId: 'i',
  }]);

  // 100 sold x 100 g = 10 kg theoretical. Stock says 11 kg left the store.
  const opening: StockCount = { date: '2026-11-01', counts: [{ ingredientId: 'meat', quantity: { value: 5000, unit: 'g' } }] };
  const closing: StockCount = { date: '2026-11-30', counts: [{ ingredientId: 'meat', quantity: { value: 4000, unit: 'g' } }] };
  const r = analyseVariance(
    {
      sales: [{ recipeId: 'd', quantity: 100, grossRevenue: eur(1000) }],
      opening, closing,
      purchases: [{ supplierProductId: 'p', ingredientId: 'meat', date: '2026-11-10',
        perBaseUnit: eur(0.01), baseUnit: 'g', baseUnitsPurchased: 10000, invoiceId: 'i' }],
    },
    ctx, book,
  );
  const item = r.items[0]!;
  equal(item.theoreticalQty, 10000, 'the recipes say 10 kg');
  equal(item.actualQty, 11000, 'opening 5 + bought 10 - closing 4 is 11 kg');
  equal(item.varianceQty, 1000, 'a 1 kg variance');
  equal(toEur(item.varianceValue), 10, 'worth EUR 10.00');
  close(item.variancePercent!, 10, 0.01, 'which is 10% over');
}

describe('An ingredient missing from a stocktake is excluded, not guessed');
{
  const ingredients = [ing('a'), ing('b')];
  const recipes = [dish('d', 10, [
    { ref: { kind: 'ingredient', id: 'a' }, quantity: { value: 100, unit: 'g' } },
    { ref: { kind: 'ingredient', id: 'b' }, quantity: { value: 100, unit: 'g' } },
  ])];
  const book = new PriceBook([
    { supplierProductId: 'p', ingredientId: 'a', date: '2026-11-10', perBaseUnit: eur(0.01), baseUnit: 'g', baseUnitsPurchased: 100, invoiceId: 'i' },
    { supplierProductId: 'p', ingredientId: 'b', date: '2026-11-10', perBaseUnit: eur(0.01), baseUnit: 'g', baseUnitsPurchased: 100, invoiceId: 'i' },
  ]);
  const r = analyseVariance(
    {
      sales: [{ recipeId: 'd', quantity: 1, grossRevenue: eur(10) }],
      opening: { date: '2026-11-01', counts: [{ ingredientId: 'a', quantity: { value: 500, unit: 'g' } }, { ingredientId: 'b', quantity: { value: 500, unit: 'g' } }] },
      // b was never counted at the end of the period.
      closing: { date: '2026-11-30', counts: [{ ingredientId: 'a', quantity: { value: 400, unit: 'g' } }] },
      purchases: [],
    },
    ctxOf(ingredients, recipes, { a: 0.01, b: 0.01 }), book,
  );
  equal(r.items.length, 1, 'only the fully counted ingredient is measured');
  equal(r.incomplete.length, 1, 'the other is reported as incomplete');
  ok(r.incomplete[0]!.reason.includes('closing'), 'saying which count it is missing from');
}

describe('Variance advice reflects what the ingredient is');
{
  const make = (over: Partial<Parameters<typeof readVariance>[0]>) => readVariance({
    ingredientId: 'x', name: 'Thing', category: 'meat', unit: 'g',
    openingQty: 0, purchasedQty: 0, closingQty: 0,
    actualQty: 110, theoreticalQty: 100, varianceQty: 10,
    variancePercent: 10, varianceValue: eur(50), theoreticalValue: eur(500),
    ...over,
  });
  ok(make({ category: 'meat', yieldFactor: 0.68 }).includes('weigh ten portions'), 'a protein points at portioning');
  ok(make({ category: 'meat', yieldFactor: 0.68 }).includes('68%'), 'and at verifying the trim yield on file');
  ok(make({ category: 'dairy' }).includes('waste sheet'), 'dairy points at unrecorded use');
  ok(make({ category: 'produce' }).includes('spoilage'), 'produce points at trim and spoilage');
  ok(make({ varianceValue: eur(4), variancePercent: 86 }).includes('not worth'),
    'a large percentage worth four euros is called out as not worth chasing');
  ok(make({ varianceQty: -10, varianceValue: eur(-50) }).includes('never a saving'),
    'a negative variance is treated as a counting error, not a win');
}

report('analysis');
