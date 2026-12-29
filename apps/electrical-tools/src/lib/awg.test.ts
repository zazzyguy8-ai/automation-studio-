import { test } from 'node:test';
import assert from 'node:assert/strict';
import { awgCircularMils, awgDiameterMils, awgLabel, fromGauge, kcmil, parseSize } from './awg.ts';

/**
 * The published ASTM B258 series, to the three significant figures the
 * standard quotes. The formula should reproduce every one of them: if it
 * does, the table is redundant and we are not carrying anyone's data.
 */
const STANDARD: Array<[number, number]> = [
  [14, 4110], [12, 6530], [10, 10380], [8, 16510], [6, 26240],
  [4, 41740], [3, 52620], [2, 66360], [1, 83690],
  [0, 105600], [-1, 133100], [-2, 167800], [-3, 211600],
];

test('computed circular mils match the published AWG series', () => {
  for (const [gauge, published] of STANDARD) {
    const got = awgCircularMils(gauge);
    const errPct = Math.abs(got - published) / published * 100;
    assert.ok(
      errPct < 0.5,
      `AWG ${awgLabel(gauge)}: computed ${got.toFixed(0)} vs published ${published} (${errPct.toFixed(2)}% off)`,
    );
  }
});

test('the two anchor points of the definition are exact', () => {
  // 4/0 is defined as 460 mils and 36 AWG as 5 mils; everything else is
  // interpolated between them, so if these two drift the series is wrong.
  assert.ok(Math.abs(awgDiameterMils(-3) - 460) < 0.5);
  assert.ok(Math.abs(awgDiameterMils(36) - 5) < 0.001);
});

test('larger gauge numbers mean thinner wire', () => {
  for (let n = -3; n < 20; n++) {
    assert.ok(awgCircularMils(n) > awgCircularMils(n + 1), `AWG ${n} should beat ${n + 1}`);
  }
});

test('aught sizes are labelled the way the trade writes them', () => {
  assert.equal(awgLabel(0), '1/0');
  assert.equal(awgLabel(-3), '4/0');
  assert.equal(awgLabel(12), '12');
});

test('kcmil is a thousand circular mils', () => {
  assert.equal(kcmil(250).circularMils, 250000);
  assert.equal(kcmil(500).label, '500 kcmil');
});

test('parseSize understands the ways people write sizes', () => {
  assert.equal(parseSize('12')?.label, '12');
  assert.equal(parseSize('1/0')?.label, '1/0');
  assert.equal(parseSize(' 4 / 0 ')?.label, '4/0');
  assert.equal(parseSize('250 kcmil')?.circularMils, 250000);
  assert.equal(parseSize('250 MCM')?.circularMils, 250000);
  // A bare 250 can only mean kcmil: there is no 250 AWG.
  assert.equal(parseSize('250')?.circularMils, 250000);
  assert.equal(parseSize('banana'), null);
});

test('4/0 round-trips through fromGauge', () => {
  const c = fromGauge(-3);
  assert.equal(c.label, '4/0');
  assert.ok(Math.abs(c.diameterIn - 0.46) < 0.001);
});
