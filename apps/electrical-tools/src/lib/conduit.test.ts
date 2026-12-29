import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circleArea, conduitFill, fillLimitPercent, maxConductors } from './conduit.ts';

// Dimensions used by the tests, both of them manufacturer catalogue figures
// rather than anything transcribed from NFPA: a 1/2 in EMT has an internal
// diameter of 0.622 in, and 12 AWG THHN has an outside diameter of 0.130 in.
const EMT_HALF_ID = 0.622;
const THHN_12_OD = 0.130;

test('fill limits follow the 53 / 31 / 40 rule', () => {
  assert.equal(fillLimitPercent(1), 53);
  assert.equal(fillLimitPercent(2), 31);
  assert.equal(fillLimitPercent(3), 40);
  assert.equal(fillLimitPercent(40), 40);
  assert.equal(fillLimitPercent(0), 0);
});

test('circle area is pi/4 d squared', () => {
  assert.ok(Math.abs(circleArea(1) - Math.PI / 4) < 1e-12);
  assert.ok(Math.abs(circleArea(2) - Math.PI) < 1e-12);
});

test('nine 12 AWG THHN fit a half-inch EMT and ten do not', () => {
  // This is the answer the published fill tables give, arrived at from the
  // geometry alone. If the method were wrong this would not land on nine.
  const nine = conduitFill(EMT_HALF_ID, [{ odIn: THHN_12_OD, count: 9 }]);
  assert.ok(nine.ok, `nine should fit, got ${nine.fillPercent.toFixed(1)}%`);
  assert.ok(nine.fillPercent < 40 && nine.fillPercent > 38, `got ${nine.fillPercent.toFixed(1)}%`);

  const ten = conduitFill(EMT_HALF_ID, [{ odIn: THHN_12_OD, count: 10 }]);
  assert.equal(ten.ok, false, `ten should not fit, got ${ten.fillPercent.toFixed(1)}%`);
});

test('maxConductors agrees with the published answer', () => {
  assert.equal(maxConductors(EMT_HALF_ID, THHN_12_OD), 9);
});

test('the limit moves with the count, so two is stricter than three', () => {
  // A pair uses the 31% column while a trio uses 40%, which means there are
  // conductor sizes where three fit but two of the same size would not be
  // allowed to use the same proportion of the raceway.
  const two = conduitFill(EMT_HALF_ID, [{ odIn: 0.26, count: 2 }]);
  const three = conduitFill(EMT_HALF_ID, [{ odIn: 0.26, count: 3 }]);
  assert.equal(two.limitPercent, 31);
  assert.equal(three.limitPercent, 40);
});

test('a single conductor gets the 53 per cent allowance', () => {
  const r = conduitFill(EMT_HALF_ID, [{ odIn: 0.5, count: 1 }]);
  assert.equal(r.limitPercent, 53);
  assert.ok(Math.abs(r.usableAreaIn2 - circleArea(EMT_HALF_ID) * 0.53) < 1e-12);
});

test('mixed sizes add up by area, not by count', () => {
  const mixed = conduitFill(1.049, [
    { odIn: THHN_12_OD, count: 3 },
    { odIn: 0.164, count: 2 },
  ]);
  assert.equal(mixed.conductorCount, 5);
  const expected = circleArea(THHN_12_OD) * 3 + circleArea(0.164) * 2;
  assert.ok(Math.abs(mixed.conductorAreaIn2 - expected) < 1e-12);
});

test('an empty raceway is not a division by zero', () => {
  const r = conduitFill(0, [{ odIn: 0.1, count: 1 }]);
  assert.equal(r.fillPercent, 0);
  assert.equal(r.ok, false);
  assert.equal(maxConductors(0, 0.1), 0);
});
