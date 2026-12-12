import type { Recipe, SalesLine, Restaurant } from '../catalog/types.js';
import { type Micro, MICRO, scale, divide, percentOf, formatEur } from '../domain/money.js';
import { costRecipe, type CostingContext, type CostResult } from '../costing/rollup.js';

/**
 * Menu engineering.
 *
 * A restaurant knows its revenue to the cent and its food cost as a single
 * blended percentage that arrives with the month-end accounts. Between those
 * two facts sits the question nobody can answer on a Tuesday: which dishes are
 * carrying this place, and which are quietly being sold at a loss?
 *
 * The classification below is Kasavana and Smith's, which is forty years old
 * and still right: rank every dish on how often it sells and how much cash it
 * contributes, and treat the four quadrants differently. What is added here is
 * that the margin side is computed from invoices rather than from a figure
 * somebody typed into a spreadsheet in 2023, and that VAT is removed before
 * anything is compared.
 */

export type MenuClass = 'star' | 'plowhorse' | 'puzzle' | 'dog';

export interface DishEconomics {
  readonly recipeId: string;
  readonly name: string;
  /** What the guest pays. */
  readonly priceGross: Micro;
  /** What the restaurant keeps before cost: gross less VAT. */
  readonly priceNet: Micro;
  readonly vatRate: number;
  readonly cost: Micro;
  /** priceNet - cost. The cash this dish puts in the till, per plate. */
  readonly contribution: Micro;
  /** cost / priceNet, as a percentage. The real food cost of this dish. */
  readonly foodCostPercent: number | null;
  readonly quantitySold: number;
  /** Share of all portions sold, as a percentage. */
  readonly menuShare: number;
  /** contribution x quantitySold. What it contributed over the period. */
  readonly totalContribution: Micro;
  readonly classification: MenuClass;
  /** False when the dish could not be fully costed. */
  readonly costComplete: boolean;
  readonly costDetail: CostResult;
}

export interface MenuAnalysis {
  readonly dishes: readonly DishEconomics[];
  /** Average contribution per portion across everything sold. */
  readonly averageContribution: Micro;
  /** The popularity line: 70% of an even share, the conventional cut. */
  readonly popularityThreshold: number;
  readonly totals: {
    readonly portions: number;
    readonly revenueGross: Micro;
    readonly revenueNet: Micro;
    readonly foodCost: Micro;
    readonly contribution: Micro;
    readonly foodCostPercent: number | null;
  };
  /** What hitting the target food cost would have been worth over this period. */
  readonly targetGap: {
    readonly targetPercent: number;
    readonly actualPercent: number | null;
    readonly moneyAtStake: Micro;
  };
  /** Dishes excluded from the analysis, and why. */
  readonly excluded: readonly { recipeId: string; name: string; reason: string }[];
}

export function analyseMenu(
  sales: readonly SalesLine[],
  ctx: CostingContext,
  restaurant: Restaurant,
): MenuAnalysis {
  const rows: Omit<DishEconomics, 'classification' | 'menuShare'>[] = [];
  const excluded: { recipeId: string; name: string; reason: string }[] = [];

  let totalPortions = 0;
  for (const line of sales) totalPortions += Math.max(0, line.quantity);

  for (const line of sales) {
    const recipe = ctx.recipes.get(line.recipeId);
    if (!recipe) {
      excluded.push({ recipeId: line.recipeId, name: line.recipeId, reason: 'recipe not found' });
      continue;
    }
    if (recipe.kind !== 'dish') {
      excluded.push({ recipeId: recipe.id, name: recipe.name, reason: 'not a dish' });
      continue;
    }
    if (recipe.menuPriceGross === undefined) {
      excluded.push({ recipeId: recipe.id, name: recipe.name, reason: 'no menu price set' });
      continue;
    }

    const detail = costRecipe(recipe.id, ctx);
    const vatRate = recipe.vatRate ?? restaurant.defaultVatRate;
    const priceNet = netOfVat(recipe.menuPriceGross, vatRate);
    // The cost of one portion, not of the whole batch.
    const cost = detail.costPerYieldUnit;
    const contribution = priceNet - cost;

    rows.push({
      recipeId: recipe.id,
      name: recipe.name,
      priceGross: recipe.menuPriceGross,
      priceNet,
      vatRate,
      cost,
      contribution,
      foodCostPercent: percentOf(cost, priceNet),
      quantitySold: Math.max(0, line.quantity),
      totalContribution: scale(contribution, Math.max(0, line.quantity)),
      costComplete: detail.complete,
      costDetail: detail,
    });
  }

  const soldPortions = rows.reduce((a, r) => a + r.quantitySold, 0);
  const totalContribution = rows.reduce((a, r) => a + r.totalContribution, 0);
  const averageContribution = soldPortions > 0
    ? Math.round(totalContribution / soldPortions)
    : 0;

  // The conventional cut: a dish is "popular" if it takes at least 70% of what
  // it would get if every dish sold equally.
  const popularityThreshold = rows.length > 0 ? (100 / rows.length) * 0.7 : 0;

  const dishes: DishEconomics[] = rows.map((r) => {
    const menuShare = soldPortions > 0 ? (r.quantitySold / soldPortions) * 100 : 0;
    const popular = menuShare >= popularityThreshold;
    const profitable = r.contribution >= averageContribution;
    const classification: MenuClass = popular
      ? (profitable ? 'star' : 'plowhorse')
      : (profitable ? 'puzzle' : 'dog');
    return { ...r, menuShare, classification };
  });

  const revenueGross = rows.reduce((a, r) => a + scale(r.priceGross, r.quantitySold), 0);
  const revenueNet = rows.reduce((a, r) => a + scale(r.priceNet, r.quantitySold), 0);
  const foodCost = rows.reduce((a, r) => a + scale(r.cost, r.quantitySold), 0);
  const actualPercent = percentOf(foodCost, revenueNet);
  const targetPercent = restaurant.targetFoodCostRatio * 100;
  const targetCost = scale(revenueNet, restaurant.targetFoodCostRatio);

  return {
    dishes: dishes.sort((a, b) => b.totalContribution - a.totalContribution),
    averageContribution,
    popularityThreshold,
    totals: {
      portions: totalPortions,
      revenueGross,
      revenueNet,
      foodCost,
      contribution: revenueNet - foodCost,
      foodCostPercent: actualPercent,
    },
    targetGap: {
      targetPercent,
      actualPercent,
      moneyAtStake: foodCost - targetCost,
    },
    excluded,
  };
}

/** Strip VAT from a gross price. 12.90 at 19% is 10.84 net. */
export function netOfVat(gross: Micro, vatRate: number): Micro {
  if (vatRate <= -1) throw new RangeError(`impossible VAT rate: ${vatRate}`);
  return divide(gross, 1 + vatRate);
}

export function grossOfNet(net: Micro, vatRate: number): Micro {
  return scale(net, 1 + vatRate);
}

/**
 * What would this dish have to sell for to hit a target food cost?
 *
 * Returned alongside a menu-friendly rounding, because a price of EUR 13.47
 * never goes on a menu and quietly rounding it without saying so changes the
 * answer the operator was given.
 */
export function priceForTargetCost(
  cost: Micro,
  targetRatio: number,
  vatRate: number,
): { exactGross: Micro; suggestedGross: Micro; rounding: string } {
  if (!(targetRatio > 0)) throw new RangeError(`target ratio must be positive, got ${targetRatio}`);
  const requiredNet = divide(cost, targetRatio);
  const exactGross = grossOfNet(requiredNet, vatRate);
  const suggestedGross = roundToMenuPrice(exactGross);
  return {
    exactGross,
    suggestedGross,
    rounding: `${formatEur(exactGross)} rounded up to ${formatEur(suggestedGross)}`,
  };
}

/**
 * Round up to the next .50 or .90 ending, the two that read as a price.
 *
 * Done in integer micro-euros rather than on the euro value: a price of exactly
 * 11.90 has a fractional part of 0.9000000000000004 in binary floating point,
 * which falls through a `<= 0.9` test and rounds a correct price up to 12.50.
 */
export function roundToMenuPrice(gross: Micro): Micro {
  const whole = Math.floor(gross / MICRO);
  const frac = gross - whole * MICRO;
  if (frac <= 500_000) return whole * MICRO + 500_000;
  if (frac <= 900_000) return whole * MICRO + 900_000;
  return (whole + 1) * MICRO + 500_000;
}

/**
 * What to do about a dish.
 *
 * Deliberately specific. "Monitor this item" is the kind of advice that makes
 * an operator stop opening the report.
 */
export function actionFor(
  d: DishEconomics,
  restaurant: Restaurant,
  averageContribution: Micro,
): string {
  const target = priceForTargetCost(d.cost, restaurant.targetFoodCostRatio, d.vatRate);
  const fc = d.foodCostPercent;
  const shortfall = averageContribution - d.contribution;

  switch (d.classification) {
    case 'star':
      return fc !== null && fc > restaurant.targetFoodCostRatio * 100 + 5
        ? `Sells well and still earns, but at ${fc.toFixed(1)}% food cost. Protect the recipe spec and hold the price; this is where a supplier rise hurts most.`
        : 'Sells well and earns well. Keep it on the menu, keep the spec tight, and do not discount it.';
    case 'plowhorse':
      return (
        `Popular at ${d.menuShare.toFixed(1)}% of covers but contributes ${formatEur(d.contribution)} a plate, ` +
        `${formatEur(shortfall)} below the menu average. Over ${d.quantitySold} portions that is ` +
        `${formatEur(scale(shortfall, d.quantitySold))} of contribution the menu did not earn. ` +
        `Either lift the price toward ${formatEur(target.suggestedGross)}, or take cost out of the plate -- ` +
        'guests who order it are already sold, so a small rise rarely moves volume.'
      );
    case 'puzzle':
      return (
        `Earns ${formatEur(d.contribution)} a plate but only ${d.menuShare.toFixed(1)}% of covers order it. ` +
        'Move it up the menu, give it to the floor to recommend, or rename it. If it still does not sell in a month, cut it.'
      );
    case 'dog':
      return (
        `Neither sells nor earns: ${d.menuShare.toFixed(1)}% of covers at ${formatEur(d.contribution)} a plate. ` +
        'Cut it, unless it exists to hold ingredients the rest of the menu needs.'
      );
  }
}

export const CLASS_LABEL: Record<MenuClass, string> = {
  star: 'Star',
  plowhorse: 'Plowhorse',
  puzzle: 'Puzzle',
  dog: 'Dog',
};

export const CLASS_MEANING: Record<MenuClass, string> = {
  star: 'sells often, earns well',
  plowhorse: 'sells often, earns little',
  puzzle: 'earns well, sells rarely',
  dog: 'sells rarely, earns little',
};
