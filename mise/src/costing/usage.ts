import type { SalesLine } from '../catalog/types.js';
import type { CostingContext } from './rollup.js';
import { convert } from '../domain/units.js';

/**
 * Explode a sales mix into ingredient quantities.
 *
 * "We sold 214 schnitzels" becomes "we should therefore have used 41.2 kg of
 * pork loin, 6.4 kg of breadcrumbs, 428 eggs". That is the theoretical side of
 * the only calculation that finds where food actually goes missing.
 *
 * Quantities come out AS PURCHASED -- after trim loss -- because that is what
 * leaves the store and what a stock count measures.
 */

export interface UsageProblem {
  readonly recipeId: string;
  readonly reason: string;
}

export interface UsageResult {
  /** ingredientId -> base units that should have been consumed. */
  readonly usage: ReadonlyMap<string, number>;
  /** Units per ingredient, so a mixed-unit ingredient is never summed wrongly. */
  readonly units: ReadonlyMap<string, string>;
  readonly problems: readonly UsageProblem[];
  /** Dishes that sold but could not be exploded, and so are missing from usage. */
  readonly unexplodedRecipeIds: readonly string[];
}

export function explodeUsage(sales: readonly SalesLine[], ctx: CostingContext): UsageResult {
  const usage = new Map<string, number>();
  const units = new Map<string, string>();
  const problems: UsageProblem[] = [];
  const unexploded = new Set<string>();

  for (const line of sales) {
    if (line.quantity <= 0) continue;
    const before = problems.length;
    walk(line.recipeId, line.quantity, ctx, [], usage, units, problems);
    if (problems.length > before) unexploded.add(line.recipeId);
  }

  return { usage, units, problems, unexplodedRecipeIds: [...unexploded] };
}

function walk(
  recipeId: string,
  multiplier: number,
  ctx: CostingContext,
  stack: readonly string[],
  usage: Map<string, number>,
  units: Map<string, string>,
  problems: UsageProblem[],
): void {
  if (stack.includes(recipeId)) {
    problems.push({ recipeId, reason: `recipe loop: ${[...stack, recipeId].join(' -> ')}` });
    return;
  }
  const recipe = ctx.recipes.get(recipeId);
  if (!recipe) {
    problems.push({ recipeId, reason: 'recipe not found' });
    return;
  }

  // A dish normally yields one plate; a prep yields a batch. Either way the
  // components below describe one whole batch, so a sale of N portions of a
  // dish whose batch yield is 1 plate multiplies by N.
  const perBatch = recipe.batchYield.value > 0 ? multiplier / recipe.batchYield.value : 0;
  if (recipe.batchYield.value <= 0) {
    problems.push({ recipeId, reason: 'recipe yields zero, so usage cannot be apportioned' });
    return;
  }

  for (const component of recipe.components) {
    if (component.ref.kind === 'recipe') {
      const sub = ctx.recipes.get(component.ref.id);
      if (!sub) {
        problems.push({ recipeId, reason: `sub-recipe ${component.ref.id} not found` });
        continue;
      }
      let wanted = component.quantity;
      if (wanted.unit !== sub.batchYield.unit) {
        const converted = convert(wanted, sub.batchYield.unit, {});
        if (!converted.ok) {
          problems.push({ recipeId, reason: `${sub.name}: ${converted.reason}` });
          continue;
        }
        wanted = converted.quantity;
      }
      // perBatch already carries this recipe's own scaling; the sub-recipe is
      // then scaled by how much of its batch one batch of the parent consumes.
      walk(component.ref.id, perBatch * wanted.value, ctx, [...stack, recipeId], usage, units, problems);
      continue;
    }

    const ingredient = ctx.ingredients.get(component.ref.id);
    if (!ingredient) {
      problems.push({ recipeId, reason: `ingredient ${component.ref.id} not found` });
      continue;
    }
    const inBase = convert(component.quantity, ingredient.baseUnit, {
      densityGPerMl: ingredient.densityGPerMl,
      unitWeightG: ingredient.unitWeightG,
      label: ingredient.name,
    });
    if (!inBase.ok) {
      problems.push({ recipeId, reason: `${ingredient.name}: ${inBase.reason}` });
      continue;
    }
    const yieldFactor = ingredient.yieldFactor ?? 1;
    if (!(yieldFactor > 0)) {
      problems.push({ recipeId, reason: `${ingredient.name}: yield factor ${yieldFactor} is not usable` });
      continue;
    }
    const asPurchased = (inBase.quantity.value / yieldFactor) * perBatch;
    usage.set(component.ref.id, (usage.get(component.ref.id) ?? 0) + asPurchased);
    units.set(component.ref.id, ingredient.baseUnit);
  }
}
