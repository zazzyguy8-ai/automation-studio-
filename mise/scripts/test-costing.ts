import type { Ingredient, Recipe } from '../src/catalog/types.js';
import { costRecipe, type CostingContext, type PriceQuote } from '../src/costing/rollup.js';
import { PriceBook, extractPricePoints, detectPriceMoves, median, perIngredientUnit } from '../src/costing/price.js';
import { explodeUsage } from '../src/costing/usage.js';
import { eur, formatEur, toEur, divide } from '../src/domain/money.js';
import { UNREVIEWED, reviewedProfile } from '../src/domain/allergens.js';
import { describe, ok, equal, close, report } from '../src/lib/expect.js';

const base = (over: Partial<Ingredient> & { id: string; name: string }): Ingredient => ({
  category: 'test',
  baseUnit: 'g',
  allergens: UNREVIEWED,
  provenance: { kind: 'seed' },
  ...over,
});

function ctxOf(
  ingredients: Ingredient[],
  recipes: Recipe[],
  prices: Record<string, PriceQuote>,
): CostingContext {
  return {
    ingredients: new Map(ingredients.map((i) => [i.id, i])),
    recipes: new Map(recipes.map((r) => [r.id, r])),
    priceFor: (id) => prices[id] ?? null,
    asOf: '2026-11-30',
  };
}

const quote = (perBaseUnit: number, baseUnit: 'g' | 'ml' | 'ea' = 'g'): PriceQuote => ({
  perBaseUnit: eur(perBaseUnit),
  baseUnit,
  asOf: '2026-11-25',
  invoiceId: 'inv-1',
  supplierProductId: 'p-1',
});

const dish = (over: Partial<Recipe> & { id: string; name: string }): Recipe => ({
  kind: 'dish',
  batchYield: { value: 1, unit: 'ea' },
  components: [],
  provenance: { kind: 'seed' },
  confirmedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('Yield: recipe quantities are as-used, so cost is charged as-purchased');
{
  const ingredients = [base({ id: 'thigh', name: 'Chicken thigh', yieldFactor: 0.68 })];
  const recipes = [dish({
    id: 'd', name: 'D',
    components: [{ ref: { kind: 'ingredient', id: 'thigh' }, quantity: { value: 200, unit: 'g' } }],
  })];
  // 200 g on the plate at 68% yield means buying 294.12 g.
  const r = costRecipe('d', ctxOf(ingredients, recipes, { thigh: quote(0.005) }));
  close(toEur(r.batchCost), 1.4706, 0.001, '200 g at 68% yield costs 294 g of purchase, not 200 g');
  ok(r.complete, 'and the result is complete');
  equal(r.lines[0]!.asPurchased?.value, 294.117647, 'the as-purchased quantity is shown');
  // The error this prevents, stated as a comparison rather than a restatement:
  // costing the plated weight directly gives EUR 1.00, 32% below the truth.
  const naive = 200 * 0.005;
  close(naive, 1.0, 0.0001, 'costing the plated 200 g directly would give EUR 1.00');
  ok(toEur(r.batchCost) > naive * 1.3, 'which understates the real cost by more than 30%');
}

describe('A missing yield factor is an assumption, not a silent 1.0');
{
  const ingredients = [base({ id: 'flour', name: 'Flour' })];
  const recipes = [dish({
    id: 'd', name: 'D',
    components: [{ ref: { kind: 'ingredient', id: 'flour' }, quantity: { value: 100, unit: 'g' } }],
  })];
  const r = costRecipe('d', ctxOf(ingredients, recipes, { flour: quote(0.001) }));
  equal(toEur(r.batchCost), 0.1, 'it is costed as if nothing is lost');
  equal(r.assumptions.length, 1, 'and that is reported as an assumption');
  ok(r.assumptions[0]!.kind === 'no_yield_factor', 'named as a missing yield factor');
}

describe('Sub-recipes: a batch is charged by the fraction consumed');
{
  const ingredients = [base({ id: 'bone', name: 'Bones' })];
  const recipes = [
    { ...dish({ id: 'stock', name: 'Stock' }), kind: 'prep' as const,
      batchYield: { value: 2000, unit: 'ml' as const },
      components: [{ ref: { kind: 'ingredient' as const, id: 'bone' }, quantity: { value: 3000, unit: 'g' as const } }] },
    dish({ id: 'soup', name: 'Soup',
      components: [{ ref: { kind: 'recipe', id: 'stock' }, quantity: { value: 200, unit: 'ml' } }] }),
  ];
  const c = ctxOf(ingredients, recipes, { bone: quote(0.002) });
  const stock = costRecipe('stock', c);
  equal(toEur(stock.batchCost), 6, 'the batch costs EUR 6.00');
  equal(toEur(stock.costPerYieldUnit), 0.003, 'which is EUR 0.003 per ml');
  const soup = costRecipe('soup', c);
  close(toEur(soup.batchCost), 0.6, 0.0001, '200 ml of a 2000 ml batch is a tenth of its cost');
  ok(soup.lines[0]!.children!.length === 1, 'and the sub-recipe drills down');
}

describe('Two levels of nesting');
{
  const ingredients = [base({ id: 'x', name: 'X' })];
  const recipes = [
    { ...dish({ id: 'l1', name: 'L1' }), kind: 'prep' as const, batchYield: { value: 1000, unit: 'ml' as const },
      components: [{ ref: { kind: 'ingredient' as const, id: 'x' }, quantity: { value: 1000, unit: 'g' as const } }] },
    { ...dish({ id: 'l2', name: 'L2' }), kind: 'prep' as const, batchYield: { value: 1000, unit: 'g' as const },
      components: [{ ref: { kind: 'recipe' as const, id: 'l1' }, quantity: { value: 500, unit: 'ml' as const } }] },
    dish({ id: 'top', name: 'Top',
      components: [{ ref: { kind: 'recipe', id: 'l2' }, quantity: { value: 100, unit: 'g' } }] }),
  ];
  const r = costRecipe('top', ctxOf(ingredients, recipes, { x: quote(0.01) }));
  // 1000 g of X at 0.01 = EUR 10 per litre of L1. L2 uses half of it = EUR 5
  // per kg. Top uses 100 g of L2 = EUR 0.50.
  close(toEur(r.batchCost), 0.5, 0.0001, 'cost propagates correctly through two levels');
}

describe('A recipe loop is detected, not followed');
{
  const recipes = [
    { ...dish({ id: 'a', name: 'A' }), kind: 'prep' as const, batchYield: { value: 1, unit: 'ea' as const },
      components: [{ ref: { kind: 'recipe' as const, id: 'b' }, quantity: { value: 1, unit: 'ea' as const } }] },
    { ...dish({ id: 'b', name: 'B' }), kind: 'prep' as const, batchYield: { value: 1, unit: 'ea' as const },
      components: [{ ref: { kind: 'recipe' as const, id: 'a' }, quantity: { value: 1, unit: 'ea' as const } }] },
  ];
  const r = costRecipe('a', ctxOf([], recipes, {}));
  ok(r.problems.some((p) => p.kind === 'cycle'), 'the loop is reported');
  ok(!r.complete, 'and the result is not complete');
}

describe('An unpriced or unconvertible component makes the result incomplete');
{
  const ingredients = [
    base({ id: 'priced', name: 'Priced' }),
    base({ id: 'unpriced', name: 'Unpriced' }),
  ];
  const recipes = [dish({
    id: 'd', name: 'D',
    components: [
      { ref: { kind: 'ingredient', id: 'priced' }, quantity: { value: 100, unit: 'g' } },
      { ref: { kind: 'ingredient', id: 'unpriced' }, quantity: { value: 100, unit: 'g' } },
    ],
  })];
  const r = costRecipe('d', ctxOf(ingredients, recipes, { priced: quote(0.01) }));
  equal(toEur(r.batchCost), 1, 'the priced part is still costed');
  ok(!r.complete, 'but the result is explicitly incomplete');
  equal(r.resolved, { of: 2, count: 1 }, 'and says how much of it resolved');
  ok(r.problems.some((p) => p.kind === 'no_price'), 'naming the unpriced ingredient');
}

describe('A price in one unit and a recipe in another');
{
  // Bought by the bunch, cooked by the gram: the bug that put parsley at
  // EUR 5,290 a year in the first run of the real dataset.
  const ingredients = [base({ id: 'parsley', name: 'Parsley', baseUnit: 'g', unitWeightG: 30, yieldFactor: 0.56 })];
  const recipes = [dish({
    id: 'd', name: 'D',
    components: [{ ref: { kind: 'ingredient', id: 'parsley' }, quantity: { value: 5, unit: 'g' } }],
  })];
  const r = costRecipe('d', ctxOf(ingredients, recipes, { parsley: quote(0.6, 'ea') }));
  // 0.60 per 30 g bunch = 0.02/g. 5 g plated needs 8.93 g bought = 0.1786.
  close(toEur(r.batchCost), 0.1786, 0.001, 'a price per bunch is restated per gram before it is multiplied');
  ok(r.complete, 'and the conversion succeeds because a unit weight is on file');

  const noWeight = [base({ id: 'parsley', name: 'Parsley', baseUnit: 'g' })];
  const r2 = costRecipe('d', ctxOf(noWeight, recipes, { parsley: quote(0.6, 'ea') }));
  ok(!r2.complete, 'without a unit weight the conversion is refused');
  ok(r2.problems.some((p) => p.kind === 'unconvertible'), 'and reported as unconvertible');
}

describe('perIngredientUnit refuses what it cannot prove');
{
  const withWeight = base({ id: 'p', name: 'P', baseUnit: 'g', unitWeightG: 30 });
  const without = base({ id: 'p', name: 'P', baseUnit: 'g' });
  equal(perIngredientUnit({ perBaseUnit: eur(0.6), baseUnit: 'ea' }, withWeight), eur(0.02), '0.60 a bunch is 0.02 a gram');
  equal(perIngredientUnit({ perBaseUnit: eur(0.6), baseUnit: 'ea' }, without), null, 'and is null without the weight');
  equal(perIngredientUnit({ perBaseUnit: eur(0.01), baseUnit: 'g' }, without), eur(0.01), 'a matching unit passes through');
}

describe('Invoice lines become prices, or named gaps');
{
  const products = new Map([
    ['p1', { id: 'p1', supplierId: 's', description: 'A', packSpec: '6 x 800 g', ingredientId: 'i1' }],
    ['p2', { id: 'p2', supplierId: 's', description: 'B', packSpec: 'case', ingredientId: 'i2' }],
    ['p3', { id: 'p3', supplierId: 's', description: 'C', packSpec: '5 kg' }],
  ]);
  const results = extractPricePoints(
    {
      id: 'inv', supplierId: 's', number: 'N', date: '2026-11-01',
      provenance: { kind: 'seed' },
      lines: [
        { line: 1, supplierProductId: 'p1', packQty: 2, lineNet: eur(48) },
        { line: 2, supplierProductId: 'p2', packQty: 1, lineNet: eur(10) },
        { line: 3, supplierProductId: 'p3', packQty: 1, lineNet: eur(10) },
        { line: 4, supplierProductId: 'p1', packQty: 1, lineNet: eur(-24), isCredit: true },
        { line: 5, supplierProductId: 'nope', packQty: 1, lineNet: eur(5) },
      ],
    },
    products,
    new Map([
      ['i1', base({ id: 'i1', name: 'A', baseUnit: 'g' })],
      ['i2', base({ id: 'i2', name: 'B', baseUnit: 'g' })],
    ]),
  );
  const good = results.filter((r) => r.ok);
  equal(good.length, 1, 'one line produced a price');
  // 2 packs x 4800 g = 9600 g for EUR 48 = EUR 0.005/g.
  ok(good[0]!.ok && good[0]!.point.perBaseUnit === eur(0.005), 'at EUR 0.005 per gram');
  const bad = results.filter((r) => !r.ok);
  equal(bad.length, 3, 'three lines produced named gaps');
  ok(bad.some((b) => !b.ok && b.needs === 'weight'), 'an unreadable pack is one');
  ok(bad.some((b) => !b.ok && b.needs === 'ingredient_link'), 'an unlinked product is another');
  ok(bad.some((b) => !b.ok && b.needs === 'product'), 'an unknown product is the third');
  ok(!results.some((r) => r.ok && r.point.perBaseUnit < 0), 'and the credit note produced no price at all');
}

describe('A purchase is restated in the ingredient unit, or refused');
{
  // The bug this exists to prevent: parsley is BOUGHT in bunches and COOKED in
  // grams. A price point that kept the bunch gets added to a gram stock figure
  // in the variance report, and the dish then reads as 92% under-used. Nothing
  // throws; the number is simply wrong, in euros, on a page a chef acts on.
  const products = new Map([
    ['bunch', { id: 'bunch', supplierId: 's', description: 'Parsley', packSpec: '1 bunch', ingredientId: 'parsley' }],
  ]);
  const invoice = {
    id: 'inv', supplierId: 's', number: 'N', date: '2026-11-01',
    provenance: { kind: 'seed' as const },
    lines: [{ line: 1, supplierProductId: 'bunch', packQty: 10, lineNet: eur(6.5) }],
  };

  const weighed = extractPricePoints(invoice, products,
    new Map([['parsley', base({ id: 'parsley', name: 'Parsley', baseUnit: 'g', unitWeightG: 30 })]]));
  ok(weighed[0]!.ok, 'ten bunches with a known bunch weight produce a price');
  if (weighed[0]!.ok) {
    const point = weighed[0]!.point;
    equal(point.baseUnit, 'g', 'denominated in grams, the unit the recipe uses');
    equal(point.baseUnitsPurchased, 300, 'ten bunches of 30 g is 300 g, not 10');
    // EUR 6.50 for 300 g. Per bunch it would have read EUR 0.65 -- thirty times
    // the real per-gram cost, and indistinguishable from a correct figure.
    equal(point.perBaseUnit, divide(eur(6.5), 300), 'and priced per gram');
  }

  const unweighed = extractPricePoints(invoice, products,
    new Map([['parsley', base({ id: 'parsley', name: 'Parsley', baseUnit: 'g' })]]));
  ok(!unweighed[0]!.ok, 'without a bunch weight the line is refused, not guessed');
  ok(!unweighed[0]!.ok && unweighed[0]!.needs === 'weight', 'and it asks for the weight by name');
}

describe('Price moves are ranked by money and resist seasonal noise');
{
  const ingredients = new Map([['i', base({ id: 'i', name: 'Thing' })]]);
  const point = (date: string, per: number, units: number) => ({
    supplierProductId: 'p', ingredientId: 'i', date,
    perBaseUnit: eur(per), baseUnit: 'g' as const, baseUnitsPurchased: units, invoiceId: 'x',
  });

  // A genuine creep: stable, then up and staying up.
  const creep = new PriceBook([
    point('2026-09-01', 0.0100, 10000), point('2026-09-15', 0.0101, 10000),
    point('2026-10-01', 0.0099, 10000), point('2026-10-15', 0.0100, 10000),
    point('2026-11-01', 0.0118, 10000),
  ]);
  const found = detectPriceMoves(creep, ingredients, { asOf: '2026-11-30' });
  equal(found.length, 1, 'the creep is caught');
  close(found[0]!.changePercent, 18, 1, 'at about 18% above the trailing median');
  ok(found[0]!.annualExposure > 0, 'with a positive annual exposure');

  // Seasonal bounce around a stable mean: a first-versus-last comparison would
  // call this a 25% rise. The median baseline must not.
  const bounce = new PriceBook([
    point('2026-09-01', 0.0080, 10000), point('2026-09-15', 0.0100, 10000),
    point('2026-10-01', 0.0120, 10000), point('2026-10-15', 0.0100, 10000),
    point('2026-11-01', 0.0100, 10000),
  ]);
  equal(detectPriceMoves(bounce, ingredients, { asOf: '2026-11-30' }).length, 0,
    'a bounce back to the median raises nothing');

  // A big percentage on a volume nobody buys is not news.
  const trivial = new PriceBook([
    point('2026-09-01', 0.01, 10), point('2026-10-01', 0.01, 10),
    point('2026-10-15', 0.01, 10), point('2026-11-01', 0.02, 10),
  ]);
  equal(detectPriceMoves(trivial, ingredients, { asOf: '2026-11-30' }).length, 0,
    'a 100% rise on 40 g a quarter is below the money threshold');

  // Two observations cannot separate a baseline from a move.
  const thin = new PriceBook([point('2026-10-01', 0.01, 10000), point('2026-11-01', 0.02, 10000)]);
  equal(detectPriceMoves(thin, ingredients, { asOf: '2026-11-30' }).length, 0,
    'two observations are not enough to claim a trend');
}

describe('Median');
equal(median([eur(1), eur(2), eur(3)]), eur(2), 'odd length');
equal(median([eur(1), eur(3)]), eur(2), 'even length averages the middle two');
equal(median([]), 0, 'empty is zero');
equal(median([eur(5), eur(1), eur(3)]), eur(3), 'unsorted input is sorted first');

describe('Usage explodes through sub-recipes with yields applied');
{
  const ingredients = [
    base({ id: 'meat', name: 'Meat', yieldFactor: 0.5 }),
    base({ id: 'herb', name: 'Herb' }),
  ];
  const recipes = [
    { ...dish({ id: 'sauce', name: 'Sauce' }), kind: 'prep' as const,
      batchYield: { value: 1000, unit: 'g' as const },
      components: [{ ref: { kind: 'ingredient' as const, id: 'herb' }, quantity: { value: 100, unit: 'g' as const } }] },
    dish({ id: 'plate', name: 'Plate', components: [
      { ref: { kind: 'ingredient', id: 'meat' }, quantity: { value: 100, unit: 'g' } },
      { ref: { kind: 'recipe', id: 'sauce' }, quantity: { value: 50, unit: 'g' } },
    ] }),
  ];
  const u = explodeUsage([{ recipeId: 'plate', quantity: 10, grossRevenue: 0 }], ctxOf(ingredients, recipes, {}));
  equal(u.problems.length, 0, 'it explodes cleanly');
  equal(u.usage.get('meat'), 2000, '10 plates of 100 g at 50% yield needs 2 kg purchased');
  // 10 plates x 50 g of sauce = 500 g = half a batch = 50 g of herb.
  close(u.usage.get('herb')!, 50, 0.001, 'and the sub-recipe share resolves to 50 g of herb');
}

report('costing');
