/**
 * Conduit fill.
 *
 * The rule is geometric: add up the cross-sectional area of the conductors
 * and compare it with the usable area of the raceway. What counts as usable
 * depends only on how many conductors are in it:
 *
 *   1 conductor    53%
 *   2 conductors   31%
 *   3 or more      40%
 *
 * Those three percentages are NEC Chapter 9, Table 1. They are short factual
 * limits rather than anyone's prose, and the site states them with that
 * attribution and links NFPA as the authority.
 *
 * What this module deliberately does NOT carry is the dimension tables:
 * raceway internal areas (Chapter 9, Table 4) and insulated conductor areas
 * (Chapter 9, Table 5) are NFPA's published work. The calculator asks for the
 * two diameters instead - both are printed in any manufacturer's catalogue
 * and on the conductor itself - and computes from those.
 */

export const FILL_LIMITS = { one: 53, two: 31, many: 40 } as const;

export function fillLimitPercent(conductorCount: number): number {
  if (conductorCount <= 0) return 0;
  if (conductorCount === 1) return FILL_LIMITS.one;
  if (conductorCount === 2) return FILL_LIMITS.two;
  return FILL_LIMITS.many;
}

/** Area of a circle from its diameter, in the same square unit. */
export function circleArea(diameter: number): number {
  return (Math.PI / 4) * diameter * diameter;
}

export type FillGroup = {
  /** Outside diameter of one conductor, including insulation, in inches. */
  odIn: number;
  count: number;
};

export type FillResult = {
  conductorCount: number;
  conductorAreaIn2: number;
  racewayAreaIn2: number;
  usableAreaIn2: number;
  fillPercent: number;
  limitPercent: number;
  ok: boolean;
};

export function conduitFill(racewayIdIn: number, groups: FillGroup[]): FillResult {
  const conductorCount = groups.reduce((n, g) => n + g.count, 0);
  const conductorAreaIn2 = groups.reduce((a, g) => a + circleArea(g.odIn) * g.count, 0);
  const racewayAreaIn2 = circleArea(racewayIdIn);
  const limitPercent = fillLimitPercent(conductorCount);
  const usableAreaIn2 = racewayAreaIn2 * (limitPercent / 100);
  const fillPercent = racewayAreaIn2 > 0 ? (conductorAreaIn2 / racewayAreaIn2) * 100 : 0;
  return {
    conductorCount,
    conductorAreaIn2,
    racewayAreaIn2,
    usableAreaIn2,
    fillPercent,
    limitPercent,
    ok: conductorAreaIn2 <= usableAreaIn2 + 1e-12,
  };
}

/**
 * How many conductors of one size fit. Note the limit itself moves with the
 * count - one conductor may use 53% of the raceway but three may only use
 * 40% - so this cannot be a single division.
 */
export function maxConductors(racewayIdIn: number, odIn: number): number {
  const racewayArea = circleArea(racewayIdIn);
  const each = circleArea(odIn);
  if (each <= 0 || racewayArea <= 0) return 0;
  let best = 0;
  for (let n = 1; n <= 1000; n++) {
    const usable = racewayArea * (fillLimitPercent(n) / 100);
    if (each * n <= usable + 1e-12) best = n;
    else if (n > 2) break;
  }
  return best;
}
