/**
 * Money, in integer micro-euros.
 *
 * Why not euros-as-float: food costing divides a case price down to a per-gram
 * price (a 1000x division), multiplies it by a fractional portion, rolls that
 * up through nested sub-recipes, then compares the result against a menu price
 * to two decimals. Binary floating point drifts across that chain, and the
 * drift lands exactly where the product makes its claim -- "this dish earns
 * 68 cents". Integers in a unit small enough to hold a per-gram price keep the
 * arithmetic exact until the single rounding step at the end.
 *
 * 1 EUR = 1_000_000 micro. A per-gram price of olive oil (~0.0082 EUR/g) is
 * 8_200 micro: four significant digits of headroom below a cent.
 */

export const MICRO = 1_000_000;

/** Integer micro-euros. Negative is legal (credit notes, negative variance). */
export type Micro = number;

export function eur(amount: number): Micro {
  if (!Number.isFinite(amount)) throw new RangeError(`not a finite amount: ${amount}`);
  return Math.round(amount * MICRO);
}

export function cents(amount: number): Micro {
  if (!Number.isFinite(amount)) throw new RangeError(`not a finite amount: ${amount}`);
  return Math.round(amount * 10_000);
}

export function toEur(m: Micro): number {
  return m / MICRO;
}

/** Multiply money by a dimensionless quantity, rounding to whole micro. */
export function scale(m: Micro, factor: number): Micro {
  if (!Number.isFinite(factor)) throw new RangeError(`not a finite factor: ${factor}`);
  return Math.round(m * factor);
}

/** Divide money by a quantity, rounding to whole micro. Refuses division by zero. */
export function divide(m: Micro, divisor: number): Micro {
  if (!Number.isFinite(divisor)) throw new RangeError(`not a finite divisor: ${divisor}`);
  if (divisor === 0) throw new RangeError('division by zero');
  return Math.round(m / divisor);
}

export function sum(values: readonly Micro[]): Micro {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/** Format for a human, always two decimals and always with the currency. */
export function formatEur(m: Micro): string {
  const negative = m < 0;
  const abs = Math.abs(m);
  const whole = Math.floor(abs / MICRO);
  const frac = Math.round((abs % MICRO) / 10_000);
  // Rounding the fraction can carry into the whole part (0.999 -> 1.00).
  const carried = frac === 100 ? { whole: whole + 1, frac: 0 } : { whole, frac };
  const body = `${carried.whole}.${String(carried.frac).padStart(2, '0')}`;
  return `${negative ? '-' : ''}EUR ${body}`;
}

/**
 * Format a price that is smaller than a cent without lying about it being
 * zero. A per-gram ingredient price is routinely 0.008 EUR; printing
 * "EUR 0.01" or "EUR 0.00" both mislead, so sub-cent values keep more digits.
 */
export function formatUnitPrice(m: Micro): string {
  const abs = Math.abs(m);
  if (abs === 0) return 'EUR 0.00';
  // Below 10 cents, two decimals destroy the comparison the number exists for:
  // butter at 0.0116/g and 0.0138/g both print as "EUR 0.01".
  if (abs < 100_000) return `${m < 0 ? '-' : ''}EUR ${(abs / MICRO).toFixed(5)}`;
  return formatEur(m);
}

/** Percentage of a of b, as a number 0-100, or null when b is zero. */
export function percentOf(a: Micro, b: Micro): number | null {
  if (b === 0) return null;
  return (a / b) * 100;
}
