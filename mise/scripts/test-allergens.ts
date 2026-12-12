import {
  deriveAllergens, menuDeclaration, suitableFor, reviewedProfile, UNREVIEWED,
  ALLERGENS, ALLERGEN_META, describeAllergen, isAllergenKey,
  type AllergenContribution,
} from '../src/domain/allergens.js';
import { describe, ok, equal, report } from '../src/lib/expect.js';

/**
 * These are the tests that matter most in the project. Every other module can
 * be wrong by a few cents; this one, wrong, tells someone with a nut allergy
 * that a dish is safe.
 */

const reviewed = (name: string, ...entries: { allergen: any; status: any; source?: string }[]): AllergenContribution => ({
  ingredientId: name.toLowerCase(),
  ingredientName: name,
  profile: reviewedProfile(entries, 'chef', 'spec sheet', '2026-01-01T00:00:00.000Z'),
  via: ['dish'],
});

const unchecked = (name: string): AllergenContribution => ({
  ingredientId: name.toLowerCase(),
  ingredientName: name,
  profile: UNREVIEWED,
  via: ['dish'],
});

describe('Annex II is complete and correctly numbered');
equal(ALLERGENS.length, 14, 'there are fourteen');
equal(ALLERGEN_META.gluten.number, 1, 'gluten is 1');
equal(ALLERGEN_META.milk.number, 7, 'milk is 7');
equal(ALLERGEN_META.molluscs.number, 14, 'molluscs is 14');
equal(
  [...ALLERGENS].map((a) => ALLERGEN_META[a].number).sort((x, y) => x - y),
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  'the numbers are exactly one to fourteen with no gaps or repeats',
);
ok(ALLERGENS.every((a) => ALLERGEN_META[a].sk.length > 0), 'every allergen has a Slovak name');
ok(isAllergenKey('milk') && !isAllergenKey('lactose'), 'the key guard distinguishes a real key from a plausible one');

describe('SILENCE IS NOT ABSENCE');
{
  // One unreviewed ingredient, no declared allergens at all. The dangerous
  // answer here is "contains none of the 14".
  const d = deriveAllergens([unchecked('Vegetable stock cube')]);
  equal(d.contains, [], 'nothing is known to be present');
  ok(!d.complete, 'but the result is NOT complete');
  equal(d.unreviewed.length, 1, 'and the unreviewed ingredient is named');
  const decl = menuDeclaration(d);
  ok(!decl.ok, 'so a declaration is refused outright');
  ok(!decl.ok && decl.blockedBy[0]!.name === 'Vegetable stock cube', 'naming what blocks it');
}

describe('A fully reviewed dish with no allergens may say so');
{
  const d = deriveAllergens([reviewed('Potato'), reviewed('Salt')]);
  ok(d.complete, 'the review is complete');
  const decl = menuDeclaration(d, 'en');
  ok(decl.ok, 'and a declaration is produced');
  ok(decl.ok && decl.numbers === '', 'with no numbers');
  ok(decl.ok && decl.line.includes('none'), 'stating that none of the fourteen are present');
}

describe('One unreviewed ingredient poisons the whole dish');
{
  const d = deriveAllergens([
    reviewed('Flour', { allergen: 'gluten', status: 'contains', source: 'wheat' }),
    reviewed('Butter', { allergen: 'milk', status: 'contains' }),
    unchecked('Dumpling mix'),
  ]);
  equal(d.contains, ['gluten', 'milk'], 'what is known is still reported');
  ok(!d.complete, 'but the dish is not declarable');
  ok(!menuDeclaration(d).ok, 'and the declaration is withheld');
}

describe('"may contain" is a different claim and survives as one');
{
  const d = deriveAllergens([
    reviewed('Walnuts',
      { allergen: 'nuts', status: 'contains', source: 'walnut' },
      { allergen: 'nuts', status: 'may_contain', source: 'hazelnut' }),
    reviewed('Oats', { allergen: 'gluten', status: 'may_contain', source: 'oats' }),
  ]);
  equal(d.contains, ['nuts'], 'walnut is present');
  equal(d.sources['nuts'], ['walnut'], 'walnut is a confirmed source');
  equal(d.traceSources['nuts'], ['hazelnut'], 'hazelnut is only a trace risk');
  ok(d.mayContain.includes('gluten'), 'the oat trace risk is kept separately');

  // Walnut and hazelnut are both Annex II number 8. An earlier version of this
  // collapsed the trace into the "contains" line, which told a hazelnut-
  // allergic guest that the dish definitely contained hazelnut -- a claim no
  // supplier had made. Both claims survive, each as what it is.
  ok(d.mayContain.includes('nuts'),
    'a trace source the dish does not confirm survives alongside the confirmed one');

  const decl = menuDeclaration(d, 'en');
  ok(decl.ok && decl.line.includes('walnut'), 'the contains line names walnut');
  ok(decl.ok && !decl.line.includes('hazelnut'), 'and never names hazelnut as present');
  ok(decl.ok && decl.mayContainLine !== undefined, 'the declaration carries a traces line');
  ok(decl.ok && decl.mayContainLine!.includes('hazelnut'), 'naming hazelnut there instead');
  ok(decl.ok && decl.mayContainLine!.includes('oats'), 'and the oat source too');
}

describe('A trace of an allergen already confirmed present is not repeated');
{
  const d = deriveAllergens([
    reviewed('Flour', { allergen: 'gluten', status: 'contains', source: 'wheat' }),
    reviewed('Dusting flour', { allergen: 'gluten', status: 'may_contain', source: 'wheat' }),
  ]);
  equal(d.contains, ['gluten'], 'wheat is present');
  ok(!d.mayContain.includes('gluten'),
    'and "may contain wheat" adds nothing once wheat is confirmed');
  const decl = menuDeclaration(d, 'en');
  equal(decl.ok && decl.mayContainLine, undefined, 'so there is no traces line at all');
}

describe('Annex II requires the specific source to be named');
{
  const d = deriveAllergens([
    reviewed('Flour', { allergen: 'gluten', status: 'contains', source: 'wheat' }),
    reviewed('Rye bread', { allergen: 'gluten', status: 'contains', source: 'rye' }),
  ]);
  const decl = menuDeclaration(d, 'en');
  ok(decl.ok && decl.line.includes('wheat') && decl.line.includes('rye'), 'both cereals are named, not just "gluten"');
  equal(describeAllergen('gluten', ['wheat'], 'en'), 'cereals containing gluten (wheat)', 'English form');
  equal(describeAllergen('gluten', ['wheat'], 'sk'), 'obilniny obsahujúce lepok (pšenica)', 'Slovak form');
  equal(describeAllergen('milk', undefined, 'sk'), 'mlieko', 'a group with no sources needs none');
}

describe('An unconfirmed recipe cannot print an allergen line');
{
  const contributions = [reviewed('Flour', { allergen: 'gluten', status: 'contains', source: 'wheat' })];
  const confirmed = deriveAllergens(contributions);
  ok(confirmed.complete && menuDeclaration(confirmed).ok, 'a confirmed recipe declares normally');

  const drafted = deriveAllergens(contributions, [{ id: 'r1', name: 'Chef special (AI draft)' }]);
  ok(!drafted.complete, 'a recipe nobody signed off is not complete');
  const decl = menuDeclaration(drafted);
  ok(!decl.ok, 'and its declaration is refused');
  ok(!decl.ok && decl.reason.includes('not been confirmed'), 'for the right reason');
  ok(!decl.ok && decl.reason.includes('proposal'), 'explaining that a draft is a proposal about what is in the dish');
}

describe('Duplicate unreviewed ingredients are listed once');
{
  const d = deriveAllergens([unchecked('Stock cube'), unchecked('Stock cube'), unchecked('Mix')]);
  equal(d.unreviewed.length, 2, 'two distinct ingredients, not three entries');
}

describe('suitableFor gives a waiter three answers, not two');
{
  const nutty = deriveAllergens([reviewed('Walnuts', { allergen: 'nuts', status: 'contains', source: 'walnut' })]);
  equal(suitableFor(nutty, ['nuts']).verdict, 'no', 'a dish containing nuts is a no');

  const clean = deriveAllergens([reviewed('Potato')]);
  equal(suitableFor(clean, ['nuts']).verdict, 'yes', 'a fully reviewed dish without them is a yes');

  const unknown = deriveAllergens([reviewed('Potato'), unchecked('Mystery powder')]);
  equal(suitableFor(unknown, ['nuts']).verdict, 'unsafe_to_say',
    'an unreviewed ingredient means the honest answer is "I cannot tell you"');
  ok(suitableFor(unknown, ['nuts']).because.includes('Mystery powder'), 'and names what to check');

  const traces = deriveAllergens([reviewed('Oats', { allergen: 'gluten', status: 'may_contain', source: 'oats' })]);
  equal(suitableFor(traces, ['gluten']).verdict, 'unsafe_to_say',
    'a declared trace risk is also not a yes');

  const draft = deriveAllergens([reviewed('Potato')], [{ id: 'r', name: 'Draft' }]);
  equal(suitableFor(draft, ['nuts']).verdict, 'unsafe_to_say', 'nor is an unconfirmed recipe');

  // The combination that must never produce a "yes": absent from an
  // incomplete review.
  const worst = deriveAllergens([unchecked('A'), unchecked('B')]);
  ok(suitableFor(worst, [...ALLERGENS]).verdict !== 'yes',
    'nothing reviewed can ever yield "yes" for any allergen');
}

describe('Attribution says which ingredient brought each allergen in');
{
  const d = deriveAllergens([
    { ...reviewed('Celeriac', { allergen: 'celery', status: 'contains' }), via: ['Demi-glace', 'Chicken steak'] },
    reviewed('Butter', { allergen: 'milk', status: 'contains' }),
  ]);
  equal(d.attribution['celery'], ['Celeriac'], 'celery is attributed to the celeriac');
  equal(d.attribution['milk'], ['Butter'], 'and milk to the butter');
}

report('allergens');
