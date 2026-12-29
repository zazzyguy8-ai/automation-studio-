import { test } from 'node:test';
import assert from 'node:assert/strict';
import { awgCircularMils } from './awg.ts';
import { K, sizeForDrop, verdict, voltageDrop } from './voltdrop.ts';

test('the worked example every apprentice is shown', () => {
  // 20 A down 100 ft of 12 AWG copper on a 120 V single-phase circuit.
  // 2 * 12.9 * 20 * 100 / 6530 = 7.90 V, which is 6.6% - the classic
  // demonstration that a 100 ft run of 12 AWG at 20 A is too long.
  const r = voltageDrop({
    material: 'copper', phase: 'single', amps: 20,
    lengthFt: 100, volts: 120, circularMils: awgCircularMils(12),
  });
  assert.ok(Math.abs(r.dropVolts - 7.9) < 0.05, `got ${r.dropVolts.toFixed(2)} V`);
  assert.ok(Math.abs(r.dropPercent - 6.58) < 0.1, `got ${r.dropPercent.toFixed(2)}%`);
  assert.ok(Math.abs(r.voltsAtLoad - 112.1) < 0.05);
});

test('three phase drops less than single phase, by sqrt(3)/2', () => {
  const common = { material: 'copper' as const, amps: 30, lengthFt: 150, volts: 240, circularMils: awgCircularMils(8) };
  const one = voltageDrop({ ...common, phase: 'single' });
  const three = voltageDrop({ ...common, phase: 'three' });
  assert.ok(Math.abs(three.dropVolts / one.dropVolts - Math.sqrt(3) / 2) < 1e-9);
});

test('aluminium drops more than copper for the same conductor', () => {
  const common = { phase: 'single' as const, amps: 40, lengthFt: 200, volts: 240, circularMils: awgCircularMils(4) };
  const cu = voltageDrop({ ...common, material: 'copper' });
  const al = voltageDrop({ ...common, material: 'aluminum' });
  assert.ok(al.dropVolts > cu.dropVolts);
  assert.ok(Math.abs(al.dropVolts / cu.dropVolts - K.aluminum / K.copper) < 1e-9);
});

test('drop scales linearly with length and current', () => {
  const base = { material: 'copper' as const, phase: 'single' as const, volts: 240, circularMils: awgCircularMils(10) };
  const a = voltageDrop({ ...base, amps: 10, lengthFt: 100 });
  const b = voltageDrop({ ...base, amps: 20, lengthFt: 100 });
  const c = voltageDrop({ ...base, amps: 10, lengthFt: 200 });
  assert.ok(Math.abs(b.dropVolts - 2 * a.dropVolts) < 1e-9);
  assert.ok(Math.abs(c.dropVolts - 2 * a.dropVolts) < 1e-9);
});

test('sizing returns the smallest conductor inside the budget', () => {
  const pick = sizeForDrop(
    { material: 'copper', phase: 'single', amps: 20, lengthFt: 100, volts: 120 },
    3,
  );
  assert.ok(pick, 'a size should exist');
  assert.ok(pick!.result.dropPercent <= 3);
  // 12 AWG gives 6.6% here, so the answer has to be bigger than that.
  assert.ok(pick!.conductor.circularMils > awgCircularMils(12));
});

test('a size that is already inside the budget is returned unchanged', () => {
  const pick = sizeForDrop(
    { material: 'copper', phase: 'single', amps: 5, lengthFt: 20, volts: 240 },
    3,
  );
  assert.equal(pick?.conductor.label, '14');
});

test('an impossible run returns nothing rather than the biggest size', () => {
  const pick = sizeForDrop(
    { material: 'copper', phase: 'single', amps: 400, lengthFt: 5000, volts: 120 },
    3,
  );
  assert.equal(pick, null);
});

test('verdict follows the 3% and 5% recommendations', () => {
  assert.equal(verdict(2.9), 'good');
  assert.equal(verdict(3), 'good');
  assert.equal(verdict(4.2), 'marginal');
  assert.equal(verdict(5.1), 'over');
});
