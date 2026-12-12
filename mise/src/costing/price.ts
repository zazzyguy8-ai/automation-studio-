import type {
  Invoice, PricePoint, SupplierProduct, Ingredient, Supplier,
} from '../catalog/types.js';
import { parsePack, convert } from '../domain/units.js';
import { type Micro, divide, scale, formatEur, formatUnitPrice } from '../domain/money.js';
import type { PriceQuote } from './rollup.js';
import { daysBetween } from './rollup.js';

/**
 * Prices.
 *
 * A restaurant's food cost moves without anyone deciding it should. Produce and
 * protein reprice weekly, a supplier adjusts a list price between deliveries,
 * and the first anyone notices is a worse month with no obvious cause -- because
 * the P&L reports one blended food-cost percentage, arriving weeks late, and a
 * 6% rise on the main protein and a 30% rise on a garnish look identical in it.
 *
 * So the unit of alarm here is money, not percentage. A 30% rise on an item
 * bought twice a year is noise. A 6% rise on the chicken is the rent. Every
 * alert below is ranked by what it actually costs over a year at current
 * purchase volume, and a percentage is never reported on its own.
 */

export type PriceExtraction =
  | { ok: true; point: PricePoint }
  | { ok: false; invoiceId: string; line: number; description: string; reason: string; needs: string };

/**
 * Turn invoice lines into price observations.
 *
 * A line is only usable once four things are known: which product it is, which
 * ingredient that product is, how much is in the pack, and how that pack's unit
 * relates to the unit the ingredient is kept in. Anything missing comes back as
 * a named gap for a human to close -- it is never estimated, because a wrong
 * pack size silently repricing every recipe that uses an ingredient is the
 * worst failure this system can have.
 *
 * Every point leaves here denominated in the INGREDIENT's base unit, never the
 * pack's. Parsley arrives as bunches and is cooked in grams; if the point kept
 * the bunch, every downstream sum -- purchase volume, annual exposure, the
 * stock-movement identity in the variance report -- would be adding bunches to
 * grams and reporting the result in euros with a straight face. Normalising
 * here, once, is what stops that: a conversion that cannot be proven produces a
 * gap, not a number.
 */
export function extractPricePoints(
  invoice: Invoice,
  products: ReadonlyMap<string, SupplierProduct>,
  ingredients: ReadonlyMap<string, Ingredient>,
): PriceExtraction[] {
  const out: PriceExtraction[] = [];

  for (const line of invoice.lines) {
    const product = products.get(line.supplierProductId);
    if (!product) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: line.supplierProductId,
        reason: 'no supplier product with this id',
        needs: 'product',
      });
      continue;
    }

    // A credit note tells you money moved, not what a unit costs. Letting a
    // return or a rebate write a price point would drag the price history to a
    // number nobody can buy at.
    if (line.isCredit) continue;

    if (!product.ingredientId) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: product.description,
        reason: `"${product.description}" is not yet linked to an ingredient`,
        needs: 'ingredient_link',
      });
      continue;
    }

    const pack = parsePack(product.packSpec);
    if (!pack.ok) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: product.description,
        reason: pack.reason,
        needs: pack.needs,
      });
      continue;
    }

    const purchased = pack.total.value * line.packQty;
    if (purchased <= 0) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: product.description,
        reason: `pack quantity ${line.packQty} gives a non-positive amount`,
        needs: 'review',
      });
      continue;
    }

    const ingredient = ingredients.get(product.ingredientId);
    if (!ingredient) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: product.description,
        reason: `"${product.description}" is linked to ingredient ` +
          `"${product.ingredientId}", which is not in the catalogue`,
        needs: 'ingredient_link',
      });
      continue;
    }

    // The pack's unit and the ingredient's unit are different things. Restate
    // the purchase in the ingredient's unit before anyone can add it to
    // anything, and refuse the line outright if that restatement needs a
    // density or a unit weight nobody has supplied.
    const inIngredientUnit = convert(
      { value: purchased, unit: pack.total.unit },
      ingredient.baseUnit,
      {
        densityGPerMl: ingredient.densityGPerMl,
        unitWeightG: ingredient.unitWeightG,
        label: ingredient.name,
      },
    );
    if (!inIngredientUnit.ok) {
      out.push({
        ok: false,
        invoiceId: invoice.id,
        line: line.line,
        description: product.description,
        reason: inIngredientUnit.reason,
        needs: inIngredientUnit.needs === 'density' ? 'review' : 'weight',
      });
      continue;
    }

    const baseUnits = inIngredientUnit.quantity.value;

    out.push({
      ok: true,
      point: {
        supplierProductId: product.id,
        ingredientId: product.ingredientId,
        date: invoice.date,
        perBaseUnit: divide(line.lineNet, baseUnits),
        baseUnit: ingredient.baseUnit,
        baseUnitsPurchased: baseUnits,
        invoiceId: invoice.id,
      },
    });
  }

  return out;
}

/** An indexed price history, built once and queried many times. */
export class PriceBook {
  private readonly byIngredient = new Map<string, PricePoint[]>();

  constructor(points: readonly PricePoint[]) {
    for (const p of points) {
      const list = this.byIngredient.get(p.ingredientId) ?? [];
      list.push(p);
      this.byIngredient.set(p.ingredientId, list);
    }
    // Oldest first, so "latest" is the last element and windows are easy.
    for (const list of this.byIngredient.values()) {
      list.sort((a, b) => a.date.localeCompare(b.date) || a.invoiceId.localeCompare(b.invoiceId));
    }
  }

  history(ingredientId: string): readonly PricePoint[] {
    return this.byIngredient.get(ingredientId) ?? [];
  }

  ingredientIds(): readonly string[] {
    return [...this.byIngredient.keys()];
  }

  /**
   * The price to cost a recipe at: the most recent one actually paid.
   *
   * Replacement cost, not an average. The question a chef is asking of a menu
   * is "what does this plate cost me if I make it now", and an average over a
   * quarter answers a different, less useful one.
   */
  latest(ingredientId: string): PriceQuote | null {
    const list = this.history(ingredientId);
    const last = list[list.length - 1];
    if (!last) return null;
    return {
      perBaseUnit: last.perBaseUnit,
      baseUnit: last.baseUnit,
      asOf: last.date,
      invoiceId: last.invoiceId,
      supplierProductId: last.supplierProductId,
    };
  }

  /** A resolver to hand to the costing context. */
  resolver(): (ingredientId: string) => PriceQuote | null {
    return (id) => this.latest(id);
  }

  /** Volume-weighted average over a trailing window, for budgeting. */
  weightedAverage(ingredientId: string, asOf: string, days: number): Micro | null {
    const list = this.history(ingredientId).filter((p) => daysBetween(p.date, asOf) <= days && daysBetween(p.date, asOf) >= 0);
    if (list.length === 0) return null;
    let units = 0;
    let money = 0;
    for (const p of list) {
      units += p.baseUnitsPurchased;
      money += p.perBaseUnit * p.baseUnitsPurchased;
    }
    if (units <= 0) return null;
    return Math.round(money / units);
  }
}

export type MoveDirection = 'up' | 'down';

export interface PriceMove {
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly direction: MoveDirection;
  /** The baseline this is measured against: the median of the earlier window. */
  readonly baselinePerBaseUnit: Micro;
  readonly currentPerBaseUnit: Micro;
  readonly baseUnit: string;
  readonly changePercent: number;
  /**
   * What the move costs, or saves, over a year at the purchase volume actually
   * observed. This is the number that decides whether anybody should care.
   */
  readonly annualExposure: Micro;
  /** Base units bought in the measured window, annualised. */
  readonly annualVolume: number;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly observations: number;
  readonly supplierProductId: string;
}

export interface MoveOptions {
  /** Reference date. */
  readonly asOf: string;
  /** How far back to look. */
  readonly windowDays?: number;
  /** Ignore moves smaller than this fraction, e.g. 0.04 for 4%. */
  readonly minChange?: number;
  /** Ignore moves whose annual exposure is under this, in micro-euros. */
  readonly minAnnualExposure?: Micro;
}

/**
 * Find the supplier price moves that matter.
 *
 * The baseline is the MEDIAN of the earlier half of the window, not its first
 * price. Produce bounces; a single cheap week at the start of a window would
 * otherwise read as a permanent rise, and an alert that cries wolf twice gets
 * the whole feature switched off.
 */
export function detectPriceMoves(
  book: PriceBook,
  ingredients: ReadonlyMap<string, Ingredient>,
  options: MoveOptions,
): PriceMove[] {
  const windowDays = options.windowDays ?? 120;
  const minChange = options.minChange ?? 0.04;
  const minAnnualExposure = options.minAnnualExposure ?? 50_000_000; // EUR 50/year
  const moves: PriceMove[] = [];

  for (const ingredientId of book.ingredientIds()) {
    const all = book.history(ingredientId);
    const window = all.filter((p) => {
      const age = daysBetween(p.date, options.asOf);
      return age >= 0 && age <= windowDays;
    });
    // Two observations cannot establish a baseline and a move; three can.
    if (window.length < 3) continue;

    const current = window[window.length - 1]!;
    const earlier = window.slice(0, -1);
    const baseline = median(earlier.map((p) => p.perBaseUnit));
    if (baseline <= 0) continue;

    const changePercent = ((current.perBaseUnit - baseline) / baseline) * 100;
    if (Math.abs(changePercent) < minChange * 100) continue;

    // Annualise the volume actually bought in the window.
    const spanDays = Math.max(
      1,
      daysBetween(window[0]!.date, current.date),
    );
    const unitsInWindow = window.reduce((a, p) => a + p.baseUnitsPurchased, 0);
    const annualVolume = (unitsInWindow / spanDays) * 365;
    const annualExposure = scale(current.perBaseUnit - baseline, annualVolume);

    if (Math.abs(annualExposure) < minAnnualExposure) continue;

    const ingredient = ingredients.get(ingredientId);
    moves.push({
      ingredientId,
      ingredientName: ingredient?.name ?? ingredientId,
      direction: changePercent >= 0 ? 'up' : 'down',
      baselinePerBaseUnit: baseline,
      currentPerBaseUnit: current.perBaseUnit,
      baseUnit: current.baseUnit,
      changePercent,
      annualExposure,
      annualVolume,
      firstSeen: window[0]!.date,
      lastSeen: current.date,
      observations: window.length,
      supplierProductId: current.supplierProductId,
    });
  }

  // Worst money first. A rise that costs EUR 900 a year outranks one that
  // costs EUR 60 even if the second is a bigger percentage.
  return moves.sort((a, b) => b.annualExposure - a.annualExposure);
}

export function median(values: readonly Micro[]): Micro {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

export interface SupplierSpread {
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly cheapest: { supplierId: string; supplierName: string; perBaseUnit: Micro; asOf: string };
  readonly dearest: { supplierId: string; supplierName: string; perBaseUnit: Micro; asOf: string };
  readonly baseUnit: string;
  readonly spreadPercent: number;
  /** Saving over a year if every unit came from the cheaper source. */
  readonly annualSaving: Micro;
}

/**
 * The same ingredient, bought from two suppliers at two prices.
 *
 * Reported as a question, not an instruction: the dearer supplier may deliver
 * six days a week, take small orders, or be the only one whose quality holds.
 * This surfaces the price of that choice so it is made knowingly.
 */
export function detectSupplierSpread(
  book: PriceBook,
  ingredients: ReadonlyMap<string, Ingredient>,
  products: ReadonlyMap<string, SupplierProduct>,
  suppliers: ReadonlyMap<string, Supplier>,
  asOf: string,
  windowDays = 120,
): SupplierSpread[] {
  const out: SupplierSpread[] = [];

  for (const ingredientId of book.ingredientIds()) {
    const window = book.history(ingredientId).filter((p) => {
      const age = daysBetween(p.date, asOf);
      return age >= 0 && age <= windowDays;
    });
    if (window.length === 0) continue;

    // Latest price per supplier, and total volume across all of them.
    const latestBySupplier = new Map<string, PricePoint>();
    let totalUnits = 0;
    let spanStart = window[0]!.date;
    for (const p of window) {
      totalUnits += p.baseUnitsPurchased;
      if (p.date < spanStart) spanStart = p.date;
      const product = products.get(p.supplierProductId);
      if (!product) continue;
      const existing = latestBySupplier.get(product.supplierId);
      if (!existing || p.date >= existing.date) latestBySupplier.set(product.supplierId, p);
    }
    if (latestBySupplier.size < 2) continue;

    const entries = [...latestBySupplier.entries()].sort(
      (a, b) => a[1].perBaseUnit - b[1].perBaseUnit,
    );
    const low = entries[0]!;
    const high = entries[entries.length - 1]!;
    if (low[1].perBaseUnit <= 0) continue;

    // Only compare like with like: a price per gram and a price per unit are
    // not two offers for the same thing.
    if (low[1].baseUnit !== high[1].baseUnit) continue;

    const spreadPercent = ((high[1].perBaseUnit - low[1].perBaseUnit) / low[1].perBaseUnit) * 100;
    if (spreadPercent < 3) continue;

    const spanDays = Math.max(1, daysBetween(spanStart, asOf));
    const annualVolume = (totalUnits / spanDays) * 365;
    const annualSaving = scale(high[1].perBaseUnit - low[1].perBaseUnit, annualVolume);

    out.push({
      ingredientId,
      ingredientName: ingredients.get(ingredientId)?.name ?? ingredientId,
      cheapest: {
        supplierId: low[0],
        supplierName: suppliers.get(low[0])?.name ?? low[0],
        perBaseUnit: low[1].perBaseUnit,
        asOf: low[1].date,
      },
      dearest: {
        supplierId: high[0],
        supplierName: suppliers.get(high[0])?.name ?? high[0],
        perBaseUnit: high[1].perBaseUnit,
        asOf: high[1].date,
      },
      baseUnit: low[1].baseUnit,
      spreadPercent,
      annualSaving,
    });
  }

  return out.sort((a, b) => b.annualSaving - a.annualSaving);
}

/**
 * Restate a purchase price in the unit the recipes use.
 *
 * Parsley is bought by the bunch and cooked by the gram; olive oil is bought by
 * the litre and measured by the millilitre. Multiplying a price per bunch by a
 * quantity in grams is the arithmetic this function exists to stop, and it
 * returns null rather than a number when the conversion cannot be proved.
 */
export function perIngredientUnit(
  quote: { perBaseUnit: Micro; baseUnit: string },
  ingredient: Ingredient,
): Micro | null {
  if (quote.baseUnit === ingredient.baseUnit) return quote.perBaseUnit;
  const one = convert({ value: 1, unit: ingredient.baseUnit }, quote.baseUnit as 'g' | 'ml' | 'ea', {
    densityGPerMl: ingredient.densityGPerMl,
    unitWeightG: ingredient.unitWeightG,
    label: ingredient.name,
  });
  if (!one.ok) return null;
  return scale(quote.perBaseUnit, one.quantity.value);
}

export function describeMove(m: PriceMove): string {
  const arrow = m.direction === 'up' ? 'up' : 'down';
  return (
    `${m.ingredientName} ${arrow} ${Math.abs(m.changePercent).toFixed(1)}% ` +
    `(${formatUnitPrice(m.baselinePerBaseUnit)} -> ${formatUnitPrice(m.currentPerBaseUnit)} per ${m.baseUnit}), ` +
    `${m.annualExposure >= 0 ? 'costing' : 'saving'} about ${formatEur(Math.abs(m.annualExposure))} a year ` +
    `at ${Math.round(m.annualVolume).toLocaleString('en-GB')} ${m.baseUnit}/year`
  );
}
