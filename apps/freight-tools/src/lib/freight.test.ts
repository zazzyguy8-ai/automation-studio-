import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  DENSITY_SCALE,
  bandForDensity,
  chargeableWeight,
  classFromDensity,
  classifyShipment,
  cubicFeet,
  density,
  describeBand,
  linearFeet,
  toInches,
  toPounds,
  weightForClass,
} from './freight.ts';

describe('the density scale itself', () => {
  test('has the 13 subprovisions introduced by Docket 2025-1', () => {
    assert.equal(DENSITY_SCALE.length, 13);
  });

  test('covers every density from 0 upward with no gap and no overlap', () => {
    // Walk the scale from the lightest band up and check each band starts
    // exactly where the previous one ended.
    const ascending = [...DENSITY_SCALE].reverse();
    assert.equal(ascending[0].minInclusive, 0, 'lightest band must start at 0');
    for (let i = 0; i < ascending.length - 1; i++) {
      assert.equal(
        ascending[i].maxExclusive,
        ascending[i + 1].minInclusive,
        `gap or overlap between ${describeBand(ascending[i])} and ${describeBand(ascending[i + 1])}`,
      );
    }
    assert.equal(ascending.at(-1)!.maxExclusive, null, 'densest band must be open ended');
  });

  test('maps each band to the published class', () => {
    assert.deepEqual(
      DENSITY_SCALE.map((b) => b.freightClass),
      [50, 55, 60, 65, 70, 85, 92.5, 100, 125, 175, 250, 300, 400],
    );
  });

  test('omits the classes that only survive in legacy tariffs', () => {
    const current = DENSITY_SCALE.map((b) => b.freightClass);
    for (const legacy of [77.5, 110, 150, 200, 500]) {
      assert.ok(!current.includes(legacy), `class ${legacy} is not in the current density scale`);
    }
  });
});

describe('band boundaries are lower-bound inclusive', () => {
  // The single most common way a freight class calculator is wrong.
  const cases: [number, number][] = [
    [0, 400],
    [0.99, 400],
    [1, 300],
    [1.99, 300],
    [2, 250],
    [3.99, 250],
    [4, 175],
    [6, 125],
    [8, 100],
    [9.99, 100],
    [10, 92.5],
    [11.99, 92.5],
    [12, 85],
    [14.99, 85],
    [15, 70],
    [22.49, 70],
    [22.5, 65],
    [29.99, 65],
    [30, 60],
    [34.99, 60],
    [35, 55],
    [49.99, 55],
    [50, 50],
    [500, 50],
  ];

  for (const [pcf, expected] of cases) {
    test(`${pcf} pcf is class ${expected}`, () => {
      assert.equal(classFromDensity(pcf), expected);
    });
  }

  test('exactly 15 pcf is class 70, not 85', () => {
    assert.equal(classFromDensity(15), 70);
  });

  test('rejects a negative density rather than guessing', () => {
    assert.throws(() => bandForDensity(-1));
    assert.throws(() => bandForDensity(Number.NaN));
  });
});

describe('cubic feet', () => {
  test('a 48x40x48 inch pallet is 53.33 cubic feet', () => {
    assert.equal(Math.round(cubicFeet({ length: 48, width: 40, height: 48 }) * 100) / 100, 53.33);
  });

  test('multiplies by the piece count', () => {
    const one = cubicFeet({ length: 48, width: 40, height: 48 }, 1);
    assert.equal(cubicFeet({ length: 48, width: 40, height: 48 }, 3), one * 3);
  });

  test('converts centimetres', () => {
    const inches = cubicFeet({ length: 48, width: 40, height: 48, unit: 'in' });
    const cm = cubicFeet({ length: 121.92, width: 101.6, height: 121.92, unit: 'cm' });
    assert.ok(Math.abs(inches - cm) < 0.01, `${inches} vs ${cm}`);
  });

  test('rejects a zero or missing dimension instead of dividing by zero', () => {
    assert.throws(() => cubicFeet({ length: 48, width: 0, height: 48 }));
    assert.throws(() => cubicFeet({ length: 48, width: -1, height: 48 }));
  });
});

describe('end to end classification', () => {
  test('a 500 lb pallet at 48x40x48 is class 100', () => {
    // 53.33 cf, 9.375 pcf -> the "8 but less than 10" band.
    const r = classifyShipment({ length: 48, width: 40, height: 48, weight: 500 });
    assert.equal(r.freightClass, 100);
    assert.ok(Math.abs(r.density - 9.375) < 0.001);
  });

  test('a light bulky pallet lands in the high classes', () => {
    // 66.67 cf, 1.8 pcf -> the "1 but less than 2" band.
    const r = classifyShipment({ length: 48, width: 40, height: 60, weight: 120 });
    assert.equal(r.freightClass, 300);
  });

  test('a mid-light pallet lands in class 250', () => {
    // 53.33 cf, 3.0 pcf -> the "2 but less than 4" band.
    const r = classifyShipment({ length: 48, width: 40, height: 48, weight: 160 });
    assert.equal(r.freightClass, 250);
  });

  test('a dense pallet of tile reaches class 50', () => {
    const r = classifyShipment({ length: 48, width: 40, height: 24, weight: 1500 });
    assert.equal(r.freightClass, 50);
  });

  test('works in metric', () => {
    const imperial = classifyShipment({ length: 48, width: 40, height: 48, weight: 500 });
    const metric = classifyShipment({
      length: 121.92,
      width: 101.6,
      height: 121.92,
      unit: 'cm',
      weight: 226.796,
      weightUnit: 'kg',
    });
    assert.equal(metric.freightClass, imperial.freightClass);
  });

  test('flags a shipment sitting on a band edge', () => {
    // 53.333 cf; 10.0 pcf exactly is the bottom of the 92.5 band.
    const onEdge = classifyShipment({ length: 48, width: 40, height: 48, weight: 533.34 });
    assert.equal(onEdge.freightClass, 92.5);
    assert.equal(onEdge.nearBandEdge, true);
  });

  test('does not flag a shipment sitting mid band', () => {
    const middle = classifyShipment({ length: 48, width: 40, height: 48, weight: 500 });
    assert.equal(middle.nearBandEdge, false);
  });
});

describe('weight needed for a target class', () => {
  test('returns the weight at the bottom of the target band', () => {
    const dims = { length: 48, width: 40, height: 48 };
    const needed = weightForClass(dims, 92.5)!;
    assert.ok(Math.abs(needed - 533.33) < 0.1, String(needed));
    // Loading exactly that weight must actually produce the target class.
    assert.equal(classifyShipment({ ...dims, weight: needed }).freightClass, 92.5);
  });

  test('returns null for a class not on the current scale', () => {
    assert.equal(weightForClass({ length: 48, width: 40, height: 48 }, 110), null);
  });
});

describe('chargeable weight', () => {
  test('bills volumetric weight on light bulky air freight', () => {
    const r = chargeableWeight(
      { length: 100, width: 100, height: 100, unit: 'cm', weight: 50, weightUnit: 'kg' },
      'air_iata',
    );
    // 1 cbm / 6000 = 166.67 kg volumetric against 50 kg actual.
    assert.equal(r.billedOn, 'volumetric');
    assert.ok(Math.abs(r.volumetricWeightKg - 166.667) < 0.01);
    assert.ok(Math.abs(r.chargeableWeightKg - 166.667) < 0.01);
    assert.ok(Math.abs(r.cubicMetres - 1) < 1e-9);
  });

  test('bills actual weight on dense air freight', () => {
    const r = chargeableWeight(
      { length: 50, width: 50, height: 50, unit: 'cm', weight: 200, weightUnit: 'kg' },
      'air_iata',
    );
    assert.equal(r.billedOn, 'actual');
    assert.equal(r.chargeableWeightKg, 200);
  });

  test('a tighter courier divisor raises the volumetric weight', () => {
    const box = { length: 60, width: 40, height: 40, unit: 'cm' as const, weight: 5, weightUnit: 'kg' as const };
    const iata = chargeableWeight(box, 'air_iata').volumetricWeightKg;
    const courier = chargeableWeight(box, 'courier_139').volumetricWeightKg;
    assert.ok(courier > iata, `${courier} should exceed ${iata}`);
  });
});

describe('linear feet', () => {
  test('two standard pallets side by side are one row deep', () => {
    const r = linearFeet({ length: 48, width: 40 }, 2);
    assert.equal(r.palletsPerRow, 2);
    assert.equal(r.rows, 1);
    assert.equal(r.linearFeet, 4);
  });

  test('ten pallets exceed the usual 12 linear foot rule', () => {
    const r = linearFeet({ length: 48, width: 40 }, 10);
    assert.equal(r.rows, 5);
    assert.equal(r.linearFeet, 20);
    assert.equal(r.exceedsLinearFootRule, true);
  });

  test('stacking halves the deck space used', () => {
    // 8 pallets, two across a 96 inch deck, each row 48 inches deep:
    // 4 rows = 16 ft flat, halved to 2 rows = 8 ft when double stacked.
    const flat = linearFeet({ length: 48, width: 40 }, 8, { stackable: false });
    const stacked = linearFeet({ length: 48, width: 40 }, 8, { stackable: true });
    assert.equal(flat.linearFeet, 16);
    assert.equal(stacked.linearFeet, 8);
  });

  test('an oversized unit still occupies at least one row', () => {
    const r = linearFeet({ length: 120, width: 100 }, 1);
    assert.equal(r.palletsPerRow, 1);
    assert.equal(r.rows, 1);
  });
});

describe('unit conversion', () => {
  test('converts length units', () => {
    assert.equal(toInches(1, 'ft'), 12);
    assert.ok(Math.abs(toInches(2.54, 'cm') - 1) < 1e-9);
    assert.ok(Math.abs(toInches(1, 'm') - 39.37) < 0.001);
  });

  test('converts weight units', () => {
    assert.equal(toPounds(10, 'lb'), 10);
    assert.ok(Math.abs(toPounds(1, 'kg') - 2.2046) < 0.0001);
  });

  test('density is unit agnostic', () => {
    const a = density({ length: 48, width: 40, height: 48, weight: 500 });
    const b = density({ length: 48, width: 40, height: 48, weight: 226.796, weightUnit: 'kg' });
    assert.ok(Math.abs(a - b) < 0.001);
  });
});
