/**
 * AWG conductor geometry.
 *
 * American Wire Gauge is a defined geometric series, not a lookup table: the
 * diameter of gauge n is 5 * 92^((36 - n) / 39) mils, by definition, with
 * 4/0 fixed at 460 mils and 36 AWG at 5 mils. Computing from the definition
 * rather than transcribing a published table keeps this file free of anyone
 * else's copyrighted material, and it is exact rather than rounded.
 *
 * Gauge numbers run the usual way for 36..1, then continue negative for the
 * "aught" sizes, because 1/0 is one step larger than 1:
 *   1/0 -> 0,  2/0 -> -1,  3/0 -> -2,  4/0 -> -3.
 *
 * Above 4/0 the trade stops using gauges and names conductors directly by
 * area in thousands of circular mils (kcmil), so those need no formula.
 */

export type Conductor = {
  /** Display label, e.g. "12", "1/0", "250 kcmil". */
  label: string;
  /** Cross-sectional area in circular mils. */
  circularMils: number;
  /** Bare conductor diameter in inches. */
  diameterIn: number;
};

/** Diameter in mils (thousandths of an inch) for an AWG gauge number. */
export function awgDiameterMils(gauge: number): number {
  return 5 * Math.pow(92, (36 - gauge) / 39);
}

/** Area in circular mils for an AWG gauge number. A circular mil is d^2. */
export function awgCircularMils(gauge: number): number {
  const d = awgDiameterMils(gauge);
  return d * d;
}

/** "1/0" for gauge 0, "4/0" for -3, otherwise the plain number. */
export function awgLabel(gauge: number): string {
  return gauge <= 0 ? `${1 - gauge}/0` : String(gauge);
}

/** Parse "12", "1/0", "4/0", "250 kcmil", "250" (as kcmil above 4/0). */
export function parseSize(input: string): Conductor | null {
  const s = input.trim().toLowerCase();
  const kc = s.match(/^(\d+)\s*(kcmil|mcm)$/);
  if (kc) return kcmil(Number(kc[1]));
  const aught = s.match(/^([1-4])\s*\/\s*0$/);
  if (aught) return fromGauge(1 - Number(aught[1]));
  const plain = s.match(/^-?\d+$/);
  if (plain) {
    const n = Number(s);
    // A bare number of 250 or more means kcmil: there is no 250 AWG.
    return n >= 250 ? kcmil(n) : fromGauge(n);
  }
  return null;
}

export function fromGauge(gauge: number): Conductor {
  const cm = awgCircularMils(gauge);
  return {
    label: awgLabel(gauge),
    circularMils: cm,
    diameterIn: awgDiameterMils(gauge) / 1000,
  };
}

export function kcmil(k: number): Conductor {
  const cm = k * 1000;
  return {
    label: `${k} kcmil`,
    circularMils: cm,
    // A stranded conductor is slightly larger than this, so it is the
    // equivalent solid diameter, used only for display.
    diameterIn: Math.sqrt(cm) / 1000,
  };
}

/**
 * The sizes an electrician actually reaches for, smallest first. Branch
 * circuits start at 14 AWG; below that is control and signal wiring, which
 * this site does not cover.
 */
export const COMMON_SIZES: Conductor[] = [
  ...[14, 12, 10, 8, 6, 4, 3, 2, 1, 0, -1, -2, -3].map(fromGauge),
  ...[250, 300, 350, 400, 500, 600, 750, 1000].map(kcmil),
];
