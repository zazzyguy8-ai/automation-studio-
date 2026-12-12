import { formatEur, formatUnitPrice, type Micro } from '../domain/money.js';

/** Money, coloured by whether it is going the right way for the operator. */
export function Money({ value, signed = false, invert = false }: {
  value: Micro;
  /** Show an explicit + for a positive value. */
  signed?: boolean;
  /** By default a positive number is bad (it is a cost). Invert for income. */
  invert?: boolean;
}) {
  const bad = invert ? value < 0 : value > 0;
  const good = invert ? value > 0 : value < 0;
  const cls = value === 0 ? '' : bad ? 't-bad' : good ? 't-good' : '';
  const body = signed && value > 0 ? `+${formatEur(value)}` : formatEur(value);
  return <span className={cls}>{body}</span>;
}

export function Plain({ value }: { value: Micro }) {
  return <>{formatEur(value)}</>;
}

export function UnitPrice({ value }: { value: Micro }) {
  return <>{formatUnitPrice(value)}</>;
}

export function Percent({ value, digits = 1, signed = false }: {
  value: number | null;
  digits?: number;
  signed?: boolean;
}) {
  if (value === null) return <span className="t-dim">--</span>;
  const sign = signed && value > 0 ? '+' : '';
  return <>{`${sign}${value.toFixed(digits)}%`}</>;
}

/** A food cost ratio, judged against the target. */
export function Ratio({ value, target }: { value: number | null; target: number }) {
  if (value === null) return <span className="t-dim">--</span>;
  const cls = value <= target ? 't-good' : value <= target + 3 ? 't-warn' : 't-bad';
  return <span className={cls}>{value.toFixed(1)}%</span>;
}
