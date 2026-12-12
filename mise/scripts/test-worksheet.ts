import { parseWorksheet, applyWorksheet } from '../src/ingest/worksheet.js';
import type { Dataset } from '../src/store/index.js';
import { toEur } from '../src/domain/money.js';
import { describe, ok, equal, report } from '../src/lib/expect.js';

/**
 * Onboarding.
 *
 * A restaurant that cannot get its own recipes in has bought nothing. These
 * tests cover the file a chef actually fills in, and in particular that a
 * typo anywhere stops the whole import rather than loading two thirds of a
 * catalogue and costing the menu off it.
 */

describe('A clean worksheet produces ingredients and recipes');
{
  const r = parseWorksheet(`
# a comment
INGREDIENTS
Chicken thigh, bone-in | g  | meat    | 68 |
Butter                 | g  | dairy   |    |
Eggs, size M           | ea | dairy   |    | 58

RECIPES
prep | Garlic butter | | 500 g
  Butter | 500 | g
dish | Chicken | 12.90 | 1 ea
  Chicken thigh, bone-in | 200 | g
  Garlic butter          | 20  | g
`);
  equal(r.problems.length, 0, 'no problems');
  equal(r.ingredients.length, 3, 'three ingredients');
  equal(r.recipes.length, 2, 'two recipes');

  const chicken = r.ingredients.find((i) => i.id === 'chicken-thigh-bone-in')!;
  equal(chicken.yieldFactor, 0.68, 'the yield percentage becomes a fraction');
  equal(chicken.baseUnit, 'g', 'with the recipe unit');
  const eggs = r.ingredients.find((i) => i.id === 'eggs-size-m')!;
  equal(eggs.unitWeightG, 58, 'grams per piece is kept, so eggs can convert to mass');

  const dish = r.recipes.find((x) => x.id === 'chicken')!;
  equal(toEur(dish.menuPriceGross!), 12.9, 'the menu price is read as gross euros');
  equal(dish.components.length, 2, 'with two components');
  equal(dish.components[1]!.ref.kind, 'recipe', 'and the prep is linked as a recipe, not an ingredient');
}

describe('Slovak units and kg/l are scaled to the base unit');
{
  const r = parseWorksheet(`
INGREDIENTS
Stock | ml | dry |  |
Flour | kg | dry |  |

RECIPES
prep | Base | | 2 l
  Stock | 1.5 | l
  Flour | 2   | kg
`);
  equal(r.problems.length, 0, 'parses');
  const prep = r.recipes[0]!;
  equal(prep.batchYield.value, 2000, '2 l of batch yield is 2000 ml');
  equal(prep.batchYield.unit, 'ml', 'in ml');
  equal(prep.components[0]!.quantity.value, 1500, '1.5 l is 1500 ml');
  equal(prep.components[1]!.quantity.value, 2000, 'and 2 kg is 2000 g');
}

describe('Every problem is reported, with its line, in one pass');
{
  const r = parseWorksheet(`
INGREDIENTS
Butter | pounds | dairy |  |
Pork   | g      | beef  |  |
Chick  | g      | meat  | 180 |

RECIPES
main | Thing | 10 | 1 ea
dish | Other | 9.90 | 1 ea
  Nothing | 5 | g
`);
  // A person fixing a worksheet wants one list, not twenty runs.
  ok(r.problems.length >= 5, 'several problems at once, not just the first');
  ok(r.problems.every((p) => p.line > 0 || p.text.length > 0), 'each one locatable');
  ok(r.problems.some((p) => p.reason.includes('pounds')), 'an unknown unit');
  ok(r.problems.some((p) => p.reason.includes('beef')), 'an unknown category');
  ok(r.problems.some((p) => p.reason.includes('percentage')), 'a yield of 180%');
  ok(r.problems.some((p) => p.reason.includes('"main"')), 'a recipe that is neither dish nor prep');
  ok(r.problems.some((p) => p.reason.includes('Nothing')), 'and a component that was never defined');
}

describe('A prep has no menu price and nothing contains itself');
{
  const priced = parseWorksheet(`
INGREDIENTS
Butter | g | dairy | |
RECIPES
prep | Sauce | 5.00 | 1 l
  Butter | 10 | g
`);
  ok(priced.problems.some((p) => p.reason.includes('not sold')), 'a priced prep is refused');

  const loop = parseWorksheet(`
INGREDIENTS
Butter | g | dairy | |
RECIPES
prep | Sauce | | 1 l
  Sauce | 10 | g
`);
  ok(loop.problems.some((p) => p.reason.includes('contains itself')), 'and so is a self-reference');
}

describe('An imported ingredient is unreviewed, never allergen-free');
{
  const r = parseWorksheet(`
INGREDIENTS
Butter | g | dairy | |
`);
  const butter = r.ingredients[0]!;
  equal(butter.allergens.entries.length, 0, 'no allergen entries');
  equal(butter.allergens.reviewed, undefined,
    'and NOT marked reviewed -- a worksheet says what a thing is, not what is in it');
}

describe('Importing never overwrites what is already there');
{
  const existing: Dataset = {
    restaurant: { id: 'r', name: 'R', country: 'SK', currency: 'EUR', defaultVatRate: 0.19, targetFoodCostRatio: 0.3 },
    suppliers: [], products: [],
    ingredients: [{
      id: 'butter', name: 'Butter', category: 'dairy', baseUnit: 'g', yieldFactor: 0.9,
      allergens: { entries: [{ allergen: 'milk', status: 'contains' }], reviewed: { by: 'Jana', at: 'x', source: 'label' } },
      provenance: { kind: 'seed' },
    }],
    invoices: [], recipes: [], sales: [], stockCounts: [],
  };
  const parsed = parseWorksheet(`
INGREDIENTS
Butter | g | dairy | 50 |
Lemon  | ea| produce| |
`);
  const merged = applyWorksheet(existing, parsed);
  equal(merged.ingredients.length, 2, 'the new ingredient is added');
  const butter = merged.ingredients.find((i) => i.id === 'butter')!;
  equal(butter.yieldFactor, 0.9, 'and the existing yield survives');
  ok(butter.allergens.reviewed !== undefined,
    'as does a review -- a re-import must not silently discard somebody\'s work');
}

report('worksheet');
