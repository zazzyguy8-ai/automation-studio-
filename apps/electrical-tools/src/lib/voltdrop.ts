/**
 * Voltage drop, and the inverse problem of picking a conductor that stays
 * inside a drop budget.
 *
 * Method: the K-factor form used throughout the trade,
 *
 *   single phase:  VD = 2 * K * I * L / CM
 *   three phase:   VD = sqrt(3) * K * I * L / CM
 *
 * where K is the resistivity of the conductor in ohm-circular-mils per foot,
 * I is the load in amperes, L the one-way run in feet, and CM the conductor
 * area in circular mils. The 2 is there because current goes out and comes
 * back; three-phase uses sqrt(3) instead for the line-to-line case.
 *
 * K is temperature dependent. The values below are the conventional ones for
 * conductors operating near 75 C, which is what the trade assumes unless it
 * says otherwise. Exact per-size AC resistance (which also includes skin
 * effect and conduit material) is published in NEC Chapter 9, Table 8 and
 * Table 9; this is the standard approximation, not that table, so results are
 * estimates and the site says so on every page.
 */

import { COMMON_SIZES, type Conductor } from './awg.ts';

export type Material = 'copper' | 'aluminum';
export type Phase = 'single' | 'three';

/** Ohm-circular-mils per foot at about 75 C. */
export const K: Record<Material, number> = {
  copper: 12.9,
  aluminum: 21.2,
};

/** sqrt(3), the three-phase line-to-line factor. */
const SQRT3 = Math.sqrt(3);

export function phaseFactor(phase: Phase): number {
  return phase === 'three' ? SQRT3 : 2;
}

export type DropInput = {
  material: Material;
  phase: Phase;
  /** Load current in amperes. */
  amps: number;
  /** One-way length of the run in feet. */
  lengthFt: number;
  /** Nominal system voltage, e.g. 120, 240, 208, 277, 480. */
  volts: number;
  circularMils: number;
};

export type DropResult = {
  /** Volts lost in the conductors. */
  dropVolts: number;
  /** That drop as a percentage of the nominal system voltage. */
  dropPercent: number;
  /** Voltage actually present at the load. */
  voltsAtLoad: number;
};

export function voltageDrop(i: DropInput): DropResult {
  const dropVolts =
    (phaseFactor(i.phase) * K[i.material] * i.amps * i.lengthFt) / i.circularMils;
  return {
    dropVolts,
    dropPercent: (dropVolts / i.volts) * 100,
    voltsAtLoad: i.volts - dropVolts,
  };
}

/**
 * Smallest common conductor whose drop stays at or under `maxPercent`.
 *
 * This answers the voltage-drop half of "what size wire do I need" and
 * nothing else. Ampacity - whether the conductor can carry the current at all
 * without overheating - is a separate requirement set by NEC 310.16 and the
 * overcurrent rules, and a conductor that passes here can still be illegal on
 * ampacity. Every page that uses this says so.
 */
export function sizeForDrop(
  i: Omit<DropInput, 'circularMils'>,
  maxPercent: number,
  sizes: Conductor[] = COMMON_SIZES,
): { conductor: Conductor; result: DropResult } | null {
  for (const c of sizes) {
    const result = voltageDrop({ ...i, circularMils: c.circularMils });
    if (result.dropPercent <= maxPercent) return { conductor: c, result };
  }
  return null;
}

/**
 * The limits everyone quotes: 3% on a branch circuit and 5% on feeder plus
 * branch combined. In the NEC these are informational notes (210.19(A) and
 * 215.2(A)), i.e. recommendations rather than enforceable rules, which is
 * worth saying plainly because people assume they are mandatory.
 */
export const RECOMMENDED = { branch: 3, total: 5 } as const;

export function verdict(dropPercent: number): 'good' | 'marginal' | 'over' {
  if (dropPercent <= RECOMMENDED.branch) return 'good';
  if (dropPercent <= RECOMMENDED.total) return 'marginal';
  return 'over';
}
