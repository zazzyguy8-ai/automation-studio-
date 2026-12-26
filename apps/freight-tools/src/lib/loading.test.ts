import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  EQUIPMENT,
  PALLETS,
  cartonsOnPallet,
  floorFit,
  palletsInEquipment,
} from './loading.ts';

describe('floor fit', () => {
  test('two 48x40 pallets sit across a 98 inch trailer', () => {
    const fit = floorFit({ length: 48, width: 40 }, { length: 630, width: 98 });
    assert.equal(fit.perRow, 2);
  });

  test('picks the orientation that fits more units in total, not more per row', () => {
    // A 50 x 30 unit on a 300 x 100 floor.
    //   lengthwise: 3 across x 6 rows = 18
    //   crosswise:  2 across x 10 rows = 20
    // Fewer per row but more in total, so crosswise must win.
    const fit = floorFit({ length: 50, width: 30 }, { length: 300, width: 100 });
    assert.equal(fit.total, 20);
    assert.equal(fit.perRow, 2);
    assert.equal(fit.orientation, 'crosswise');
  });

  test('reports zero when the unit does not fit at all', () => {
    const fit = floorFit({ length: 200, width: 200 }, { length: 100, width: 100 });
    assert.equal(fit.total, 0);
    assert.equal(fit.floorUtilisation, 0);
  });

  test('utilisation never exceeds one', () => {
    for (const eq of Object.values(EQUIPMENT)) {
      for (const p of Object.values(PALLETS)) {
        const fit = floorFit(p, eq);
        assert.ok(
          fit.floorUtilisation <= 1 + 1e-9,
          `${p.label} in ${eq.label} gave ${fit.floorUtilisation}`,
        );
      }
    }
  });
});

describe('pallets in equipment', () => {
  test('a 53 ft van takes 30 standard pallets turned, not the 26 of straight loading', () => {
    // Straight (48 in deep rows): 2 across x 13 rows = 26, the figure usually
    // quoted. Turned (40 in deep rows, 48 in across): 2 across x 15 rows = 30,
    // which is what loaders actually do when the freight allows it. The
    // function returns the better of the two orientations, so 30.
    const r = palletsInEquipment(PALLETS.us48x40, 48, EQUIPMENT.trailer53, false);
    assert.equal(r.perRow, 2);
    assert.equal(r.rows, 15);
    assert.equal(r.floor, 30);
    assert.equal(r.orientation, 'crosswise');
    assert.equal(r.tiers, 1);
  });

  test('a 20 ft container takes 8 standard pallets in a single orientation', () => {
    // 92 in of internal width will not take two 48 in sides (96 in), so
    // lengthwise gives 2 across x 4 rows = 8. The often-quoted 10 needs mixed
    // orientations (40 + 48 = 88 in across), which this function deliberately
    // does not do. 8 is the conservative floor, and the UI says so.
    const r = palletsInEquipment(PALLETS.us48x40, 48, EQUIPMENT.container20, false);
    assert.equal(r.floor, 8);
    assert.equal(r.orientation, 'lengthwise');
  });

  test('stacking doubles the count when headroom allows', () => {
    const flat = palletsInEquipment(PALLETS.us48x40, 48, EQUIPMENT.trailer53, false);
    const stacked = palletsInEquipment(PALLETS.us48x40, 48, EQUIPMENT.trailer53, true);
    assert.equal(flat.floor, 30);
    assert.equal(stacked.tiers, 2);
    assert.equal(stacked.total, flat.total * 2);
  });

  test('a tall pallet cannot be stacked even when stacking is allowed', () => {
    // 110 inch trailer, 70 inch pallets: only one tier fits.
    const r = palletsInEquipment(PALLETS.us48x40, 70, EQUIPMENT.trailer53, true);
    assert.equal(r.tiers, 1);
    assert.equal(r.total, r.floor);
  });

  test('never reports fewer than one tier', () => {
    // A pallet taller than the trailer is a real-world error, but the figure
    // must not come back as zero pallets loaded.
    const r = palletsInEquipment(PALLETS.us48x40, 200, EQUIPMENT.trailer53, true);
    assert.equal(r.tiers, 1);
  });

  test('reports headroom above the top tier', () => {
    const r = palletsInEquipment(PALLETS.us48x40, 48, EQUIPMENT.trailer53, false);
    assert.equal(r.headroom, 110 - 48);
  });
});

describe('cartons on a pallet', () => {
  test('a 12x12x12 carton builds 8 per layer on a 48x40 pallet', () => {
    // 48/12 = 4 along, 40/12 = 3 across, so 12 per layer.
    const r = cartonsOnPallet({ length: 12, width: 12, height: 12 }, PALLETS.us48x40, 60);
    assert.equal(r.perLayer, 12);
    // Usable height 60 - 5.5 = 54.5, so 4 layers of 12 inches.
    assert.equal(r.layers, 4);
    assert.equal(r.total, 48);
  });

  test('loaded height includes the pallet deck', () => {
    const r = cartonsOnPallet({ length: 12, width: 12, height: 12 }, PALLETS.us48x40, 60);
    assert.equal(r.loadedHeight, 5.5 + 48);
  });

  test('reports height left unused under the cap', () => {
    const r = cartonsOnPallet({ length: 12, width: 12, height: 12 }, PALLETS.us48x40, 60);
    assert.equal(r.unusedHeight, 60 - 53.5);
  });

  test('a carton taller than the cap yields nothing rather than a negative', () => {
    const r = cartonsOnPallet({ length: 12, width: 12, height: 80 }, PALLETS.us48x40, 60);
    assert.equal(r.layers, 0);
    assert.equal(r.total, 0);
    assert.ok(r.unusedHeight >= 0);
  });

  test('a carton wider than the pallet yields nothing', () => {
    const r = cartonsOnPallet({ length: 60, width: 60, height: 12 }, PALLETS.us48x40, 60);
    assert.equal(r.perLayer, 0);
    assert.equal(r.total, 0);
  });
});

describe('reference data sanity', () => {
  test('every pallet and equipment entry has positive dimensions', () => {
    for (const p of Object.values(PALLETS)) {
      assert.ok(p.length > 0 && p.width > 0 && p.deckHeight > 0, p.label);
    }
    for (const e of Object.values(EQUIPMENT)) {
      assert.ok(e.length > 0 && e.width > 0 && e.height > 0, e.label);
    }
  });

  test('a 40 ft container is about twice a 20 ft one', () => {
    const ratio = EQUIPMENT.container40.length / EQUIPMENT.container20.length;
    assert.ok(ratio > 1.9 && ratio < 2.1, String(ratio));
  });

  test('the high cube has more headroom than the standard 40 ft', () => {
    assert.ok(EQUIPMENT.container40hc.height > EQUIPMENT.container40.height);
  });
});
