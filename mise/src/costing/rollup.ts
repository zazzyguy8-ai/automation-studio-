import type { Ingredient, Recipe, RecipeComponent } from '../catalog/types.js';
import type { BaseUnit, Quantity } from '../domain/units.js';
import { convert, formatQuantity } from '../domain/units.js';
import { type Micro, scale, divide, sum } from '../domain/money.js';
import type { AllergenContribution, UnconfirmedRecipe } from '../domain/allergens.js';

/**
 * Recipe cost rollup.
 *
 * Two conventions, stated once because every number below depends on them:
 *
 * 1. RECIPE QUANTITIES ARE AS-USED, NOT AS-PURCHASED. "180 g chicken thigh"
 *    means 180 g on the plate. If that ingredient trims at 68%, the kitchen
 *    has to buy 265 g to put 180 g out, and the dish is charged for 265 g.
 *    Costing the 180 g directly is the single most common way a food cost
 *    comes out three or four points lower than reality.
 *
 * 2. A PARTIAL COST IS NEVER PRESENTED AS A COST. Where a component cannot be
 *    resolved -- no price yet, a unit that needs a density, a missing recipe --
 *    the rollup still returns what it could compute, but `complete` is false
 *    and every gap is named. The caller may show progress; it may not show the
 *    subtotal as if it were the total.
 */

export interface PriceQuote {
  /** Money per one base unit AS PURCHASED, before yield loss. */
  readonly perBaseUnit: Micro;
  readonly baseUnit: BaseUnit;
  /** Date of the invoice this price came from. */
  readonly asOf: string;
  readonly invoiceId: string;
  readonly supplierProductId: string;
}

export interface CostingContext {
  readonly ingredients: ReadonlyMap<string, Ingredient>;
  readonly recipes: ReadonlyMap<string, Recipe>;
  /** Current purchase price for an ingredient, or null if nothing is known. */
  readonly priceFor: (ingredientId: string) => PriceQuote | null;
  /** Reference date, for judging how stale a price is. Defaults to today. */
  readonly asOf?: string;
}

export type CostProblem =
  | { kind: 'missing_ingredient'; id: string; via: readonly string[] }
  | { kind: 'missing_recipe'; id: string; via: readonly string[] }
  | { kind: 'no_price'; ingredientId: string; name: string; via: readonly string[] }
  | {
      kind: 'unconvertible';
      ingredientId: string;
      name: string;
      reason: string;
      needs: 'density' | 'unit_weight';
      via: readonly string[];
    }
  | { kind: 'cycle'; path: readonly string[] }
  | { kind: 'empty_recipe'; recipeId: string; via: readonly string[] }
  | { kind: 'zero_yield'; recipeId: string; via: readonly string[] }
  | {
      kind: 'sub_recipe_unit_mismatch';
      recipeId: string;
      wanted: string;
      produces: string;
      reason: string;
      via: readonly string[];
    };

/** Something the rollup had to assume. Shown, never hidden. */
export type CostAssumption =
  | { kind: 'no_yield_factor'; ingredientId: string; name: string; note: string }
  | { kind: 'stale_price'; ingredientId: string; name: string; asOf: string; daysOld: number };

/**
 * One assumption in words. Three call sites formatted this by hand and each
 * had to narrow the union itself; one more would have been a fourth copy.
 */
export function describeAssumption(a: CostAssumption): string {
  return a.kind === 'no_yield_factor'
    ? `${a.name}: ${a.note}`
    : `${a.name}: price is ${a.daysOld} days old, from ${a.asOf}`;
}

export interface CostLine {
  readonly label: string;
  readonly ref: RecipeComponent['ref'];
  /** What the recipe asked for. */
  readonly asUsed: Quantity;
  /** What has to be bought to put `asUsed` on the plate, after trim loss. */
  readonly asPurchased?: Quantity;
  /** Yield applied, 1 when none is established. */
  readonly yieldFactor: number;
  /** Cost of this component within one batch of the parent recipe. */
  readonly cost: Micro;
  /** Effective money per base unit after yield loss. */
  readonly effectivePerBaseUnit?: Micro;
  readonly priceAsOf?: string;
  /** Components of a nested sub-recipe, for a drill-down. */
  readonly children?: readonly CostLine[];
  /**
   * For a sub-recipe line: the batch `children` are costed against, and what
   * that whole batch costs.
   *
   * The children are the prep's FULL batch -- 500 g of butter inside a garlic
   * butter that a single plate takes 20 g of. Without the batch stated beside
   * them, a drill-down reads as if one portion of chicken contained half a kilo
   * of butter, which is both alarming and wrong.
   */
  readonly batch?: { readonly yield: Quantity; readonly cost: Micro };
}

export interface CostResult {
  readonly recipeId: string;
  readonly recipeName: string;
  /** Cost of one whole batch as the recipe defines it. */
  readonly batchCost: Micro;
  readonly batchYield: Quantity;
  /** Cost of one base unit of output. For a dish, the cost of one plate. */
  readonly costPerYieldUnit: Micro;
  readonly lines: readonly CostLine[];
  /** True only when every component resolved. */
  readonly complete: boolean;
  readonly problems: readonly CostProblem[];
  readonly assumptions: readonly CostAssumption[];
  /** How many components resolved, out of how many. */
  readonly resolved: { of: number; count: number };
}

const STALE_AFTER_DAYS = 45;

/**
 * Cost one recipe, walking nested sub-recipes.
 *
 * `collectAllergens`, when supplied, receives every leaf ingredient reached --
 * including through sub-recipes. Cost and allergens come out of one traversal
 * on purpose: two walks over the same tree are two chances to disagree about
 * what is in a dish, and the allergen answer is the one that must not be wrong.
 */
export function costRecipe(
  recipeId: string,
  ctx: CostingContext,
  collectAllergens?: AllergenContribution[],
  collectUnconfirmed?: UnconfirmedRecipe[],
): CostResult {
  const memo = new Map<string, CostResult>();
  return costNode(recipeId, ctx, [], memo, collectAllergens, collectUnconfirmed);
}

function costNode(
  recipeId: string,
  ctx: CostingContext,
  stack: readonly string[],
  memo: Map<string, CostResult>,
  collect: AllergenContribution[] | undefined,
  unconfirmed: UnconfirmedRecipe[] | undefined,
): CostResult {
  const recipe = ctx.recipes.get(recipeId);
  if (!recipe) {
    return emptyResult(recipeId, recipeId, [{ kind: 'missing_recipe', id: recipeId, via: stack }]);
  }

  if (stack.includes(recipeId)) {
    return emptyResult(recipeId, recipe.name, [
      { kind: 'cycle', path: [...stack, recipeId] },
    ]);
  }

  // Memoise only when allergens are not being collected: a shared sub-recipe
  // must contribute its ingredients once per use site, not once per run.
  const cached = collect || unconfirmed ? undefined : memo.get(recipeId);
  if (cached) return cached;

  if (unconfirmed && !recipe.confirmedAt) {
    unconfirmed.push({ id: recipe.id, name: recipe.name });
  }

  const nextStack = [...stack, recipeId];
  const lines: CostLine[] = [];
  const problems: CostProblem[] = [];
  const assumptions: CostAssumption[] = [];
  let resolvedCount = 0;

  if (recipe.components.length === 0) {
    problems.push({ kind: 'empty_recipe', recipeId, via: stack });
  }

  for (const component of recipe.components) {
    if (component.ref.kind === 'ingredient') {
      const outcome = costIngredient(component, component.ref.id, ctx, nextStack, collect, recipe.name);
      problems.push(...outcome.problems);
      assumptions.push(...outcome.assumptions);
      if (outcome.line) {
        lines.push(outcome.line);
        if (outcome.resolved) resolvedCount++;
      }
      continue;
    }

    // A sub-recipe: cost the whole batch, then charge this recipe the fraction
    // of that batch it actually consumes.
    const sub = costNode(component.ref.id, ctx, nextStack, memo, collect, unconfirmed);
    problems.push(...sub.problems);
    assumptions.push(...sub.assumptions);

    const share = batchShare(sub, component, ctx, nextStack);
    if (!share.ok) {
      problems.push(share.problem);
      lines.push({
        label: sub.recipeName,
        ref: component.ref,
        asUsed: component.quantity,
        yieldFactor: 1,
        cost: 0,
        children: sub.lines,
        batch: { yield: sub.batchYield, cost: sub.batchCost },
      });
      continue;
    }

    lines.push({
      label: sub.recipeName,
      ref: component.ref,
      asUsed: component.quantity,
      yieldFactor: 1,
      cost: share.cost,
      children: sub.lines,
      batch: { yield: sub.batchYield, cost: sub.batchCost },
    });
    if (sub.complete) resolvedCount++;
  }

  const batchCost = sum(lines.map((l) => l.cost));
  const yieldValue = recipe.batchYield.value;
  let costPerYieldUnit = 0;
  if (yieldValue > 0) {
    costPerYieldUnit = divide(batchCost, yieldValue);
  } else {
    problems.push({ kind: 'zero_yield', recipeId, via: stack });
  }

  const result: CostResult = {
    recipeId,
    recipeName: recipe.name,
    batchCost,
    batchYield: recipe.batchYield,
    costPerYieldUnit,
    lines,
    complete: problems.length === 0,
    problems,
    assumptions: dedupeAssumptions(assumptions),
    resolved: { of: recipe.components.length, count: resolvedCount },
  };

  if (!collect && !unconfirmed) memo.set(recipeId, result);
  return result;
}

interface IngredientOutcome {
  readonly line?: CostLine;
  readonly problems: readonly CostProblem[];
  readonly assumptions: readonly CostAssumption[];
  readonly resolved: boolean;
}

function costIngredient(
  component: RecipeComponent,
  ingredientId: string,
  ctx: CostingContext,
  stack: readonly string[],
  collect: AllergenContribution[] | undefined,
  parentName: string,
): IngredientOutcome {
  const ingredient = ctx.ingredients.get(ingredientId);
  if (!ingredient) {
    return {
      problems: [{ kind: 'missing_ingredient', id: ingredientId, via: stack }],
      assumptions: [],
      resolved: false,
    };
  }

  // An ingredient is in the dish whether or not it can be costed, so the
  // allergen contribution is recorded before anything can go wrong below.
  collect?.push({
    ingredientId,
    ingredientName: ingredient.name,
    profile: ingredient.allergens,
    via: [...stack.slice(0, -1), parentName],
  });

  const problems: CostProblem[] = [];
  const assumptions: CostAssumption[] = [];

  // Bring the recipe's stated quantity into the ingredient's own base unit.
  const inBase = convert(component.quantity, ingredient.baseUnit, {
    densityGPerMl: ingredient.densityGPerMl,
    unitWeightG: ingredient.unitWeightG,
    label: ingredient.name,
  });
  if (!inBase.ok) {
    problems.push({
      kind: 'unconvertible',
      ingredientId,
      name: ingredient.name,
      reason: inBase.reason,
      needs: inBase.needs,
      via: stack,
    });
    return {
      line: {
        label: ingredient.name,
        ref: component.ref,
        asUsed: component.quantity,
        yieldFactor: ingredient.yieldFactor ?? 1,
        cost: 0,
      },
      problems,
      assumptions,
      resolved: false,
    };
  }

  const yieldFactor = ingredient.yieldFactor ?? 1;
  if (ingredient.yieldFactor === undefined) {
    assumptions.push({
      kind: 'no_yield_factor',
      ingredientId,
      name: ingredient.name,
      note: 'no trim or cooking loss established; costed as if every gram bought reaches the plate',
    });
  }
  if (!(yieldFactor > 0) || yieldFactor > 1) {
    problems.push({
      kind: 'unconvertible',
      ingredientId,
      name: ingredient.name,
      reason: `yield factor must be greater than 0 and at most 1, got ${yieldFactor}`,
      needs: 'unit_weight',
      via: stack,
    });
    return { problems, assumptions, resolved: false };
  }

  // As-used -> as-purchased. 180 g at 68% yield means buying 264.7 g.
  const asPurchasedValue = inBase.quantity.value / yieldFactor;
  const asPurchased: Quantity = { value: round6(asPurchasedValue), unit: ingredient.baseUnit };

  const quote = ctx.priceFor(ingredientId);
  if (!quote) {
    problems.push({ kind: 'no_price', ingredientId, name: ingredient.name, via: stack });
    return {
      line: {
        label: ingredient.name,
        ref: component.ref,
        asUsed: component.quantity,
        asPurchased,
        yieldFactor,
        cost: 0,
      },
      problems,
      assumptions,
      resolved: false,
    };
  }

  // The price may be quoted in a different base unit than the recipe uses
  // (bought by the litre, cooked by the gram).
  let perBaseUnit = quote.perBaseUnit;
  if (quote.baseUnit !== ingredient.baseUnit) {
    const oneOfRecipeUnit = convert({ value: 1, unit: ingredient.baseUnit }, quote.baseUnit, {
      densityGPerMl: ingredient.densityGPerMl,
      unitWeightG: ingredient.unitWeightG,
      label: ingredient.name,
    });
    if (!oneOfRecipeUnit.ok) {
      problems.push({
        kind: 'unconvertible',
        ingredientId,
        name: ingredient.name,
        reason: `bought in ${quote.baseUnit}, used in ${ingredient.baseUnit}: ${oneOfRecipeUnit.reason}`,
        needs: oneOfRecipeUnit.needs,
        via: stack,
      });
      return {
        line: {
          label: ingredient.name,
          ref: component.ref,
          asUsed: component.quantity,
          asPurchased,
          yieldFactor,
          cost: 0,
        },
        problems,
        assumptions,
        resolved: false,
      };
    }
    perBaseUnit = scale(quote.perBaseUnit, oneOfRecipeUnit.quantity.value);
  }

  const daysOld = daysBetween(quote.asOf, ctx.asOf ?? todayIso());
  if (daysOld > STALE_AFTER_DAYS) {
    assumptions.push({
      kind: 'stale_price',
      ingredientId,
      name: ingredient.name,
      asOf: quote.asOf,
      daysOld,
    });
  }

  const effectivePerBaseUnit = divide(perBaseUnit, yieldFactor);
  const cost = scale(perBaseUnit, asPurchased.value);

  return {
    line: {
      label: ingredient.name,
      ref: component.ref,
      asUsed: component.quantity,
      asPurchased,
      yieldFactor,
      cost,
      effectivePerBaseUnit,
      priceAsOf: quote.asOf,
    },
    problems,
    assumptions,
    resolved: true,
  };
}

type Share =
  | { ok: true; cost: Micro }
  | { ok: false; problem: CostProblem };

/** What fraction of a prep batch this component consumes, and what it costs. */
function batchShare(
  sub: CostResult,
  component: RecipeComponent,
  ctx: CostingContext,
  stack: readonly string[],
): Share {
  if (sub.batchYield.value <= 0) {
    return { ok: false, problem: { kind: 'zero_yield', recipeId: sub.recipeId, via: stack } };
  }

  let wanted = component.quantity;
  if (wanted.unit !== sub.batchYield.unit) {
    // A prep's density is a property of the prep, not of any one ingredient, so
    // there is nothing here to convert with. Asking for 200 g of a stock
    // measured in litres is a recipe error worth surfacing, not guessing at.
    const converted = convert(wanted, sub.batchYield.unit, {});
    if (!converted.ok) {
      return {
        ok: false,
        problem: {
          kind: 'sub_recipe_unit_mismatch',
          recipeId: sub.recipeId,
          wanted: formatQuantity(component.quantity),
          produces: formatQuantity(sub.batchYield),
          reason: converted.reason,
          via: stack,
        },
      };
    }
    wanted = converted.quantity;
  }

  const fraction = wanted.value / sub.batchYield.value;
  return { ok: true, cost: scale(sub.batchCost, fraction) };
}

function emptyResult(id: string, name: string, problems: readonly CostProblem[]): CostResult {
  return {
    recipeId: id,
    recipeName: name,
    batchCost: 0,
    batchYield: { value: 1, unit: 'ea' },
    costPerYieldUnit: 0,
    lines: [],
    complete: false,
    problems,
    assumptions: [],
    resolved: { of: 0, count: 0 },
  };
}

/**
 * One assumption per ingredient per kind. Salt appears in four sub-recipes of
 * one dish; reporting it four times buries the assumption that matters.
 */
function dedupeAssumptions(list: readonly CostAssumption[]): CostAssumption[] {
  const seen = new Set<string>();
  const out: CostAssumption[] = [];
  for (const a of list) {
    const key = `${a.kind}:${a.ingredientId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  const ms = Date.parse(b) - Date.parse(a);
  if (!Number.isFinite(ms)) return 0;
  return Math.floor(ms / 86_400_000);
}

/** A one-line explanation of a problem, for an operator rather than a developer. */
export function explainProblem(p: CostProblem): string {
  switch (p.kind) {
    case 'missing_ingredient':
      return `Ingredient ${p.id} is referenced by a recipe but is not in the catalogue.`;
    case 'missing_recipe':
      return `Recipe ${p.id} is referenced but does not exist.`;
    case 'no_price':
      return `${p.name} has never appeared on a priced invoice line, so it cannot be costed.`;
    case 'unconvertible':
      return `${p.name}: ${p.reason}`;
    case 'cycle':
      return `Recipes reference each other in a loop: ${p.path.join(' -> ')}.`;
    case 'empty_recipe':
      return `Recipe ${p.recipeId} has no components.`;
    case 'zero_yield':
      return `Recipe ${p.recipeId} states a yield of zero, so a per-portion cost is undefined.`;
    case 'sub_recipe_unit_mismatch':
      return `${p.recipeId} produces ${p.produces} but a recipe asks for ${p.wanted}: ${p.reason}`;
  }
}
