import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { COMMODITIES, classingFor, commodityBySlug, titleCase } from './commodities.ts';
import { DENSITY_SCALE, bandForDensity } from './freight.ts';

describe('commodity data', () => {
  test('slugs are unique and URL safe', () => {
    const slugs = COMMODITIES.map((c) => c.slug);
    assert.equal(new Set(slugs).size, slugs.length);
    for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  test('every density range is positive and ordered', () => {
    for (const c of COMMODITIES) {
      assert.ok(c.densityLow > 0, `${c.slug} low`);
      assert.ok(c.densityHigh > c.densityLow, `${c.slug} range`);
    }
  });

  test('every commodity carries usable guidance', () => {
    for (const c of COMMODITIES) {
      assert.ok(c.summary.length > 40, c.slug);
      assert.ok(c.variance.length > 40, c.slug);
      assert.ok(c.pitfall.length > 40, c.slug);
      assert.ok(c.levers.length >= 3, `${c.slug} needs at least three levers`);
      for (const l of c.levers) assert.ok(l.length > 20, `${c.slug} lever too thin`);
    }
  });

  test('lookup finds a known slug and rejects an unknown one', () => {
    assert.equal(commodityBySlug('furniture')?.name, 'furniture');
    assert.equal(commodityBySlug('unicorns'), undefined);
  });
});

describe('derived classing', () => {
  test('denser end always gives the lower or equal class', () => {
    for (const c of COMMODITIES) {
      const { lowClass, highClass } = classingFor(c);
      assert.ok(lowClass <= highClass, `${c.slug}: ${lowClass} should not exceed ${highClass}`);
    }
  });

  test('derived classes come from the published scale, never invented', () => {
    const valid = new Set(DENSITY_SCALE.map((b) => b.freightClass));
    for (const c of COMMODITIES) {
      const { lowClass, highClass } = classingFor(c);
      assert.ok(valid.has(lowClass), `${c.slug} low ${lowClass}`);
      assert.ok(valid.has(highClass), `${c.slug} high ${highClass}`);
    }
  });

  test('the classing matches what the calculator would say at each endpoint', () => {
    for (const c of COMMODITIES) {
      const { lowClass, highClass } = classingFor(c);
      assert.equal(lowClass, bandForDensity(c.densityHigh).freightClass, c.slug);
      assert.equal(highClass, bandForDensity(c.densityLow).freightClass, c.slug);
    }
  });

  test('single is set only when both ends land in one band', () => {
    for (const c of COMMODITIES) {
      const { lowClass, highClass, single } = classingFor(c);
      assert.equal(single, lowClass === highClass, c.slug);
    }
  });

  test('a change to a density moves the class with it', () => {
    // Guards the whole point of deriving rather than storing: nudging a
    // density across a band edge must change the reported class.
    const sample = { ...COMMODITIES[0], densityLow: 0.5, densityHigh: 0.9 };
    assert.equal(classingFor(sample).lowClass, 400);
    assert.equal(classingFor(sample).highClass, 400);

    const denser = { ...COMMODITIES[0], densityLow: 9, densityHigh: 11 };
    assert.equal(classingFor(denser).lowClass, 92.5);
    assert.equal(classingFor(denser).highClass, 100);
  });

  test('the wide-spread commodities really do span several bands', () => {
    // auto-parts and plastics are presented as cautionary: if their ranges
    // ever narrow to one band the copy stops making sense.
    for (const slug of ['auto-parts', 'plastic-products']) {
      const c = commodityBySlug(slug)!;
      assert.equal(classingFor(c).single, false, slug);
    }
  });
});

test('titleCase capitalises words but leaves small ones alone', () => {
  assert.equal(titleCase('machinery and machine parts'), 'Machinery and Machine Parts');
  assert.equal(titleCase('paper and printed matter'), 'Paper and Printed Matter');
  assert.equal(titleCase('furniture'), 'Furniture');
  assert.equal(titleCase('apparel and textiles'), 'Apparel and Textiles');
});

test('titleCase capitalises a small word in first position', () => {
  // A word in the minor list is still capitalised when it opens the title.
  assert.equal(titleCase('of mice'), 'Of Mice');
  assert.equal(titleCase('and parts'), 'And Parts');
});

test('every commodity title-cases to capitals plus deliberate small words', () => {
  const allowedLower = new Set(['and', 'or', 'for', 'of', 'the', 'a', 'an', 'in', 'on', 'to']);
  for (const c of COMMODITIES) {
    const t = titleCase(c.name);
    assert.match(t, /^[A-Z]/, `${c.slug} title starts lowercase: ${t}`);
    for (const [i, w] of t.split(' ').entries()) {
      if (i === 0 || /^[A-Z]/.test(w)) continue;
      assert.ok(allowedLower.has(w), `${c.slug}: unexpected lowercase word "${w}" in "${t}"`);
    }
  }
});
