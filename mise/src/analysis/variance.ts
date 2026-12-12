import type { SalesLine, StockCount, Ingredient, PricePoint } from '../catalog/types.js';
import { type Micro, scale, formatEur } from '../domain/money.js';
import { convert, formatQuantity, type BaseUnit } from '../domain/units.js';
import type { CostingContext } from '../costing/rollup.js';
import { explodeUsage } from '../costing/usage.js';
import type { PriceBook } from '../costing/price.js';

/**
 * Theoretical versus actual usage.
 *
 * Everything else in this system tells an operator what their food *should*
 * cost. This tells them what it did, and the gap between the two is the only
 * place the answer to "where is the money going" has ever been found.
 *
 *   theoretical = what the recipes say the dishes sold should have consumed
 *   actual      = opening stock + purchases - closing stock
 *   variance    = actual - theoretical
 *
 * A positive variance is food that left the building without being sold:
 * over-portioning, trim worse than the yield assumes, spoilage, breakage, staff
 * meals nobody booked, or theft. The system does not guess which -- it ranks
 * them by money and hands the chef a short list to walk the kitchen with.
 *
 * The output is in euros on purpose. "14.2 kg more chicken than the recipes
 * say" gets a shrug; "EUR 186 of chicken left without being sold" starts a
 * conversation.
 */

export interface VarianceInput {
  readonly sales: readonly SalesLine[];
  readonly opening: StockCount;
  readonly closing: StockCount;
  /** Price points inside the period, used for purchases actually received. */
  readonly purchases: readonly PricePoint[];
}

export interface IngredientVariance {
  readonly ingredientId: string;
  readonly name: string;
  readonly category: string;
  /** The trim yield the costing assumed, if one is on file. */
  readonly yieldFactor?: number;
  readonly unit: BaseUnit;
  readonly openingQty: number;
  readonly purchasedQty: number;
  readonly closingQty: number;
  /** opening + purchased - closing. */
  readonly actualQty: number;
  /** What the sales mix says should have been used. */
  readonly theoreticalQty: number;
  /** actual - theoretical. Positive means more went out than was sold. */
  readonly varianceQty: number;
  /** Variance as a percentage of theoretical usage. */
  readonly variancePercent: number | null;
  /** Variance valued at the period's purchase price. */
  readonly varianceValue: Micro;
  /** What the theoretical usage was worth, for proportion. */
  readonly theoreticalValue: Micro;
}

export interface VarianceReport {
  readonly items: readonly IngredientVariance[];
  readonly totals: {
    readonly theoreticalValue: Micro;
    readonly actualValue: Micro;
    readonly varianceValue: Micro;
    readonly variancePercent: number | null;
  };
  /** Ingredients left out because a stock count or price was missing. */
  readonly incomplete: readonly { ingredientId: string; name: string; reason: string }[];
  /** Dishes that sold but could not be exploded; their usage is missing below. */
  readonly unexplodedRecipeIds: readonly string[];
  readonly usageProblems: readonly string[];
}

export function analyseVariance(
  input: VarianceInput,
  ctx: CostingContext,
  book: PriceBook,
): VarianceReport {
  const theoretical = explodeUsage(input.sales, ctx);
  const opening = indexCounts(input.opening, ctx);
  const closing = indexCounts(input.closing, ctx);

  const purchased = new Map<string, number>();
  for (const p of input.purchases) {
    purchased.set(p.ingredientId, (purchased.get(p.ingredientId) ?? 0) + p.baseUnitsPurchased);
  }

  // Every ingredient that appears anywhere in the period.
  const ids = new Set<string>([
    ...theoretical.usage.keys(),
    ...opening.keys(),
    ...closing.keys(),
    ...purchased.keys(),
  ]);

  const items: IngredientVariance[] = [];
  const incomplete: { ingredientId: string; name: string; reason: string }[] = [];

  for (const id of ids) {
    const ingredient = ctx.ingredients.get(id);
    if (!ingredient) {
      incomplete.push({ ingredientId: id, name: id, reason: 'not in the ingredient catalogue' });
      continue;
    }

    const openingQty = opening.get(id);
    const closingQty = closing.get(id);

    // Without both counts there is no actual usage, only a guess. A variance
    // report built on a guess is worse than no report: it sends a chef looking
    // for a leak that is an uncounted shelf.
    if (openingQty === undefined || closingQty === undefined) {
      incomplete.push({
        ingredientId: id,
        name: ingredient.name,
        reason: openingQty === undefined && closingQty === undefined
          ? 'counted in neither the opening nor the closing stocktake'
          : openingQty === undefined
            ? 'missing from the opening stocktake'
            : 'missing from the closing stocktake',
      });
      continue;
    }

    const quote = book.latest(id);
    if (!quote) {
      incomplete.push({ ingredientId: id, name: ingredient.name, reason: 'no purchase price on record' });
      continue;
    }

    const purchasedQty = purchased.get(id) ?? 0;
    const theoreticalQty = theoretical.usage.get(id) ?? 0;
    const actualQty = openingQty + purchasedQty - closingQty;
    const varianceQty = actualQty - theoreticalQty;

    // Price the variance in the unit the recipes use, converting if the
    // ingredient is bought in another.
    let perBaseUnit = quote.perBaseUnit;
    if (quote.baseUnit !== ingredient.baseUnit) {
      const one = convert({ value: 1, unit: ingredient.baseUnit }, quote.baseUnit, {
        densityGPerMl: ingredient.densityGPerMl,
        unitWeightG: ingredient.unitWeightG,
        label: ingredient.name,
      });
      if (!one.ok) {
        incomplete.push({ ingredientId: id, name: ingredient.name, reason: one.reason });
        continue;
      }
      perBaseUnit = scale(quote.perBaseUnit, one.quantity.value);
    }

    items.push({
      ingredientId: id,
      name: ingredient.name,
      category: ingredient.category,
      ...(ingredient.yieldFactor !== undefined ? { yieldFactor: ingredient.yieldFactor } : {}),
      unit: ingredient.baseUnit,
      openingQty: round3(openingQty),
      purchasedQty: round3(purchasedQty),
      closingQty: round3(closingQty),
      actualQty: round3(actualQty),
      theoreticalQty: round3(theoreticalQty),
      varianceQty: round3(varianceQty),
      variancePercent: theoreticalQty > 0 ? (varianceQty / theoreticalQty) * 100 : null,
      varianceValue: scale(perBaseUnit, varianceQty),
      theoreticalValue: scale(perBaseUnit, theoreticalQty),
    });
  }

  const theoreticalValue = items.reduce((a, i) => a + i.theoreticalValue, 0);
  const varianceValue = items.reduce((a, i) => a + i.varianceValue, 0);

  return {
    // Worst money first; a 40% variance on parsley is not the headline.
    items: items.sort((a, b) => b.varianceValue - a.varianceValue),
    totals: {
      theoreticalValue,
      actualValue: theoreticalValue + varianceValue,
      varianceValue,
      variancePercent: theoreticalValue > 0 ? (varianceValue / theoreticalValue) * 100 : null,
    },
    incomplete,
    unexplodedRecipeIds: theoretical.unexplodedRecipeIds,
    usageProblems: theoretical.problems.map((p) => `${p.recipeId}: ${p.reason}`),
  };
}

function indexCounts(count: StockCount, ctx: CostingContext): Map<string, number> {
  const out = new Map<string, number>();
  for (const entry of count.counts) {
    const ingredient = ctx.ingredients.get(entry.ingredientId);
    if (!ingredient) continue;
    const converted = convert(entry.quantity, ingredient.baseUnit, {
      densityGPerMl: ingredient.densityGPerMl,
      unitWeightG: ingredient.unitWeightG,
      label: ingredient.name,
    });
    if (!converted.ok) continue;
    out.set(entry.ingredientId, (out.get(entry.ingredientId) ?? 0) + converted.quantity.value);
  }
  return out;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Plain-language reading of one variance line.
 *
 * It names the likely causes without claiming to know which one it is. The
 * system cannot tell over-portioning from theft, and pretending otherwise
 * would be both wrong and, pointed at a member of staff, worse than wrong.
 */
export function readVariance(v: IngredientVariance): string {
  const pct = v.variancePercent;
  const qty = formatQuantity({ value: Math.abs(v.varianceQty), unit: v.unit });
  const money = formatEur(Math.abs(v.varianceValue));

  if (v.varianceQty < 0) {
    return (
      `${qty} less than the recipes account for, worth ${money}. ` +
      'A negative variance is almost never a saving: look first for a shelf missed in the count, ' +
      'a unit entered wrongly, or a recipe that overstates the portion.'
    );
  }
  if (v.varianceQty === 0) return 'Matches its recipes exactly.';

  const over = pct === null ? '' : `${pct.toFixed(1)}% over, `;
  const headline = `${qty} more than the recipes account for, ${over}worth ${money}. `;

  // Under about ten euros a month, the cost of investigating exceeds the find.
  if (Math.abs(v.varianceValue) < 10_000_000) {
    return (
      headline +
      'The percentage is large but the money is not: likely counted in a different unit, ' +
      'or simply not worth the hour it would take to chase.'
    );
  }

  const hints: string[] = [];
  if (v.category === 'meat' || v.category === 'fish') {
    hints.push(
      'weigh ten portions off the pass against the spec -- a protein cut by eye runs five to ten per cent heavy',
    );
    if (v.yieldFactor !== undefined && v.yieldFactor < 1 && pct !== null && pct < 15) {
      hints.push(
        `check the ${(v.yieldFactor * 100).toFixed(0)}% trim yield on file by weighing one case in and the usable product out`,
      );
    }
  } else if (v.category === 'dairy' || v.category === 'oils') {
    hints.push('this is the classic unrecorded one: butter and oil go on by hand and never reach a waste sheet');
  } else if (v.category === 'produce') {
    hints.push('check trim and spoilage, and whether deliveries are being weighed in against the invoice');
  } else {
    hints.push('check the portion spec and whether waste and staff meals are being recorded');
  }
  hints.push('and confirm staff meals are booked rather than taken off the section');

  return `${headline}To find it: ${hints.join('; ')}.`;
}
