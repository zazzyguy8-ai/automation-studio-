import {
  reviewAllergens, confirmRecipe, linkProduct, setPackSpec, setYield, setMenuPrice,
} from '../src/store/mutate.js';
import type { Dataset } from '../src/store/index.js';
import { UNREVIEWED, deriveAllergens, menuDeclaration } from '../src/domain/allergens.js';
import { eur, toEur } from '../src/domain/money.js';
import { describe, ok, equal, report } from '../src/lib/expect.js';

/**
 * The write layer.
 *
 * Every operation here can destroy the property that makes the rest of the
 * system worth anything: that a number on a screen is traceable to something
 * somebody actually observed. These tests check that each one refuses the
 * change that would.
 */

function base(): Dataset {
  return {
    restaurant: {
      id: 'r', name: 'Test', country: 'SK', currency: 'EUR',
      defaultVatRate: 0.19, targetFoodCostRatio: 0.3,
    },
    suppliers: [{ id: 's1', name: 'Supplier', country: 'SK' }],
    products: [
      { id: 'p1', supplierId: 's1', description: 'KARTON OLEJ', packSpec: 'karton' },
      { id: 'p2', supplierId: 's1', description: 'MASLO 250G', packSpec: '10 x 250 g', ingredientId: 'butter' },
    ],
    ingredients: [
      { id: 'butter', name: 'Butter', category: 'dairy', baseUnit: 'g', allergens: UNREVIEWED, provenance: { kind: 'seed' } },
      { id: 'oil', name: 'Oil', category: 'oils', baseUnit: 'ml', allergens: UNREVIEWED, provenance: { kind: 'seed' } },
      { id: 'pork', name: 'Pork loin', category: 'meat', baseUnit: 'g', allergens: UNREVIEWED, provenance: { kind: 'seed' } },
    ],
    invoices: [],
    recipes: [
      {
        id: 'd1', name: 'Dish', kind: 'dish', batchYield: { value: 1, unit: 'ea' },
        components: [{ ref: { kind: 'ingredient', id: 'butter' }, quantity: { value: 20, unit: 'g' } }],
        menuPriceGross: eur(10), provenance: { kind: 'ai_draft', model: 'm', at: 'now', confidence: 0.7 },
      },
      {
        id: 'empty', name: 'Empty', kind: 'prep', batchYield: { value: 1, unit: 'ea' },
        components: [], provenance: { kind: 'seed' },
      },
    ],
    sales: [],
    stockCounts: [],
  };
}

describe('An allergen review needs a person and a source');
{
  const d = base();
  const noName = reviewAllergens(d, { ingredientId: 'butter', entries: [], by: ' ', source: 'spec sheet' });
  ok(!noName.ok, 'an unnamed reviewer is refused');

  const noSource = reviewAllergens(d, { ingredientId: 'butter', entries: [], by: 'Anna', source: '' });
  ok(!noSource.ok, 'and a review citing nothing is refused');
  ok(!noSource.ok && noSource.reason.includes('source'), 'saying why');

  // The important case: reviewing something and finding NOTHING is a real
  // result, and completely different from never having looked.
  const clean = reviewAllergens(d, {
    ingredientId: 'oil', entries: [], by: 'Anna', source: 'Bidfood spec sheet 2026-11',
  });
  ok(clean.ok, 'a review that finds none of the fourteen is a valid review');
  if (clean.ok) {
    const oil = clean.data.ingredients.find((i) => i.id === 'oil')!;
    equal(oil.allergens.entries.length, 0, 'with no entries');
    ok(oil.allergens.reviewed !== undefined, 'but stamped as reviewed');
    equal(oil.allergens.reviewed!.source, 'Bidfood spec sheet 2026-11', 'citing the document');
  }
}

describe('A review is validated against Annex II, not taken on trust');
{
  const d = base();
  const notAnAllergen = reviewAllergens(d, {
    ingredientId: 'butter',
    entries: [{ allergen: 'gluten_free' as never, status: 'contains' }],
    by: 'Anna', source: 'label',
  });
  ok(!notAnAllergen.ok, 'an allergen outside the fourteen is refused');

  const wrongSource = reviewAllergens(d, {
    ingredientId: 'butter',
    entries: [{ allergen: 'gluten', status: 'contains', source: 'potato' }],
    by: 'Anna', source: 'label',
  });
  ok(!wrongSource.ok, 'potato is not a source of gluten');
  ok(!wrongSource.ok && wrongSource.reason.includes('wheat'), 'and the refusal lists what is');

  const twice = reviewAllergens(d, {
    ingredientId: 'butter',
    entries: [
      { allergen: 'milk', status: 'contains' },
      { allergen: 'milk', status: 'may_contain' },
    ],
    by: 'Anna', source: 'label',
  });
  ok(!twice.ok, 'one allergen cannot be both present and a trace risk');
}

describe('Reviewing an ingredient unblocks the dishes it reaches');
{
  const d = base();
  const before = deriveAllergens([
    { ingredientId: 'butter', ingredientName: 'Butter', profile: UNREVIEWED, via: ['Dish'] },
  ]);
  ok(!menuDeclaration(before, 'en').ok, 'unreviewed butter withholds the declaration');

  const after = reviewAllergens(d, {
    ingredientId: 'butter',
    entries: [{ allergen: 'milk', status: 'contains' }],
    by: 'Anna', source: 'packaging label',
  });
  ok(after.ok, 'the review is accepted');
  if (after.ok) {
    const butter = after.data.ingredients.find((i) => i.id === 'butter')!;
    const derived = deriveAllergens([
      { ingredientId: 'butter', ingredientName: 'Butter', profile: butter.allergens, via: ['Dish'] },
    ]);
    const decl = menuDeclaration(derived, 'en');
    ok(decl.ok, 'and the dish can now be declared');
    ok(decl.ok && decl.line.includes('milk'), 'naming milk');
  }
}

describe('A sign-off records who, and cannot be faked onto an empty recipe');
{
  const d = base();
  const unnamed = confirmRecipe(d, { recipeId: 'd1', by: '' });
  ok(!unnamed.ok, 'an anonymous sign-off is refused');

  const empty = confirmRecipe(d, { recipeId: 'empty', by: 'Chef' });
  ok(!empty.ok, 'an empty recipe cannot be signed off');

  const done = confirmRecipe(d, { recipeId: 'd1', by: 'Chef Jana' });
  ok(done.ok, 'a real recipe can be');
  if (done.ok) {
    const r = done.data.recipes.find((x) => x.id === 'd1')!;
    equal(r.confirmedBy, 'Chef Jana', 'and the name is kept');
    ok(r.confirmedAt !== undefined, 'with a timestamp');
    ok(!confirmRecipe(done.data, { recipeId: 'd1', by: 'Someone else' }).ok,
      'signing off twice is refused rather than overwriting the first name');
  }
}

describe('A pack spec is accepted only if the parser can read it');
{
  const d = base();
  const stillBad = setPackSpec(d, { productId: 'p1', packSpec: 'velky karton', by: 'Anna' });
  ok(!stillBad.ok, 'a replacement that still says nothing is refused');
  ok(!stillBad.ok && stillBad.reason.includes('6 x 800 g'), 'and shows the shape wanted');

  const good = setPackSpec(d, { productId: 'p1', packSpec: '4 x 5 l', by: 'Anna' });
  ok(good.ok, 'a readable spec is accepted');
  ok(good.ok && good.summary.includes('20000'), 'and the summary states what that means in ml');
}

describe('A link is refused when it would silently rewrite price history');
{
  const d = base();
  const fresh = linkProduct(d, { productId: 'p1', ingredientId: 'oil', by: 'Anna' });
  ok(fresh.ok, 'an unlinked product can be linked');

  const relink = linkProduct(d, { productId: 'p2', ingredientId: 'oil', by: 'Anna' });
  ok(!relink.ok, 'an already-linked product is not silently relinked');
  ok(!relink.ok && relink.reason.includes('price history'), 'and the refusal says what is at stake');

  const same = linkProduct(d, { productId: 'p2', ingredientId: 'butter', by: 'Anna' });
  ok(same.ok, 'relinking to the same ingredient is a no-op, not an error');
}

describe('A yield outside what is physically possible is refused');
{
  const d = base();
  ok(!setYield(d, { ingredientId: 'pork', yieldFactor: 1.2, by: 'Anna' }).ok,
    'trimming cannot create mass');
  ok(!setYield(d, { ingredientId: 'pork', yieldFactor: 0, by: 'Anna' }).ok,
    'nor destroy all of it');

  // 0.08 is what you get dividing grams by kilograms. It is not a yield.
  const unitError = setYield(d, { ingredientId: 'pork', yieldFactor: 0.08, by: 'Anna' });
  ok(!unitError.ok, 'and 8% is caught as the unit mix-up it almost always is');
  ok(!unitError.ok && unitError.reason.includes('unit'), 'saying so');

  const real = setYield(d, { ingredientId: 'pork', yieldFactor: 0.45, by: 'Anna' });
  ok(real.ok, 'whole fish to fillet at 45% is accepted');
  ok(real.ok && real.summary.includes('450 g'), 'and explained in grams per kilo bought');
}

describe('A menu price is taken gross, as a guest sees it');
{
  const d = base();
  ok(!setMenuPrice(d, { recipeId: 'empty', grossEur: 5, by: 'Anna' }).ok, 'a prep has no menu price');
  ok(!setMenuPrice(d, { recipeId: 'd1', grossEur: 0, by: 'Anna' }).ok, 'nor is zero a price');

  const set = setMenuPrice(d, { recipeId: 'd1', grossEur: 12.5, by: 'Anna' });
  ok(set.ok, 'a real price is accepted');
  if (set.ok) {
    const r = set.data.recipes.find((x) => x.id === 'd1')!;
    equal(toEur(r.menuPriceGross!), 12.5, 'stored exactly, with no float drift');
  }
}

describe('A rejected change leaves the dataset untouched');
{
  const d = base();
  const snapshot = JSON.stringify(d);
  reviewAllergens(d, { ingredientId: 'butter', entries: [], by: 'x', source: '' });
  setYield(d, { ingredientId: 'pork', yieldFactor: 99, by: 'Anna' });
  setPackSpec(d, { productId: 'p1', packSpec: 'nonsense', by: 'Anna' });
  equal(JSON.stringify(d), snapshot, 'nothing was mutated in place');
}

report('mutations');
