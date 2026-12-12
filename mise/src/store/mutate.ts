import type { Dataset } from './index.js';
import type { Ingredient, Recipe, SupplierProduct, Provenance } from '../catalog/types.js';
import { ALLERGENS, type AllergenKey, type AllergenEntry, ALLERGEN_META } from '../domain/allergens.js';
import { parsePack } from '../domain/units.js';
import { eur, type Micro } from '../domain/money.js';

/**
 * Changes a person makes.
 *
 * Every analysis in this system is read-only; this is the only module that
 * writes. It exists because the reports are worthless to a restaurant that
 * cannot answer them. "Needs a person" lists eleven decisions; without these
 * operations, the only way to make one is to edit a TypeScript fixture.
 *
 * Three rules hold throughout:
 *
 *   1. Every change carries provenance. Who decided, when, and on what
 *      evidence. An allergen review with no cited source is refused, because
 *      the point of a review is that somebody looked at something.
 *   2. Every change is validated against the same rules the engine enforces.
 *      A pack spec that `parsePack` cannot read is rejected HERE, with the
 *      reason, rather than silently becoming another gap later.
 *   3. Nothing is mutated in place. Each operation returns a new Dataset, so a
 *      rejected change leaves the file untouched.
 */

export type MutationResult =
  | { readonly ok: true; readonly data: Dataset; readonly summary: string }
  | { readonly ok: false; readonly reason: string };

function now(): string {
  return new Date().toISOString();
}

function human(by: string): Provenance {
  return { kind: 'human', by, at: now() };
}

function requireActor(by: string): string | null {
  const name = by.trim();
  if (name.length < 2) {
    return 'A change needs the name of the person making it. Provenance is not optional.';
  }
  return null;
}

/**
 * Record a supplier specification review of one ingredient's allergens.
 *
 * This is the operation that unblocks a menu. An ingredient whose profile has
 * no `reviewed` stamp is UNKNOWN, and one unknown ingredient withholds the
 * declaration of every dish it reaches. Reviewing it with an empty entry list
 * is a legitimate and common outcome -- olive oil really does carry none of
 * the fourteen -- and it is entirely different from never having looked.
 *
 * `source` is mandatory. "Reviewed by Anna, source: nothing" is not a review.
 */
export function reviewAllergens(
  data: Dataset,
  input: {
    readonly ingredientId: string;
    readonly entries: readonly AllergenEntry[];
    readonly by: string;
    /** What was actually read: "Bidfood spec sheet 2026-11", "packaging label". */
    readonly source: string;
  },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const source = input.source.trim();
  if (source.length < 3) {
    return {
      ok: false,
      reason:
        'An allergen review must cite what was read -- a supplier specification, ' +
        'a packaging label, a written answer from the supplier. A review with no ' +
        'source is an opinion, and this is the one place in the system where that ' +
        'is not good enough.',
    };
  }

  const ingredient = data.ingredients.find((i) => i.id === input.ingredientId);
  if (!ingredient) {
    return { ok: false, reason: `No ingredient "${input.ingredientId}".` };
  }

  for (const entry of input.entries) {
    if (!ALLERGENS.includes(entry.allergen)) {
      return { ok: false, reason: `"${entry.allergen}" is not one of the 14 Annex II allergens.` };
    }
    if (entry.source) {
      const permitted = ALLERGEN_META[entry.allergen].sources;
      if (permitted && !permitted.some((s) => s.key === entry.source)) {
        return {
          ok: false,
          reason:
            `"${entry.source}" is not a recognised source of ` +
            `${ALLERGEN_META[entry.allergen].en}. Permitted: ` +
            `${permitted.map((s) => s.key).join(', ')}.`,
        };
      }
    }
  }

  // Two entries for the same allergen would make "contains" and "may contain"
  // both true of one thing.
  const seen = new Set<AllergenKey>();
  for (const entry of input.entries) {
    if (seen.has(entry.allergen)) {
      return {
        ok: false,
        reason: `${ALLERGEN_META[entry.allergen].en} is listed twice. One status per allergen.`,
      };
    }
    seen.add(entry.allergen);
  }

  const updated: Ingredient = {
    ...ingredient,
    allergens: {
      entries: [...input.entries],
      reviewed: { by: input.by.trim(), at: now(), source },
    },
  };

  const count = input.entries.length;
  return {
    ok: true,
    data: { ...data, ingredients: data.ingredients.map((i) => (i.id === updated.id ? updated : i)) },
    summary:
      `${ingredient.name}: reviewed against ${source}, ` +
      (count === 0
        ? 'none of the 14 present.'
        : `${count} allergen${count === 1 ? '' : 's'} recorded.`),
  };
}

/**
 * A chef signs off a recipe.
 *
 * Until this happens the recipe can be costed but cannot produce an allergen
 * declaration, because a drafted recipe is a proposal about what is in a dish.
 */
export function confirmRecipe(
  data: Dataset,
  input: { readonly recipeId: string; readonly by: string },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const recipe = data.recipes.find((r) => r.id === input.recipeId);
  if (!recipe) return { ok: false, reason: `No recipe "${input.recipeId}".` };
  if (recipe.confirmedAt) {
    return { ok: false, reason: `"${recipe.name}" is already confirmed.` };
  }
  if (recipe.components.length === 0) {
    return {
      ok: false,
      reason: `"${recipe.name}" has no components. An empty recipe cannot be signed off.`,
    };
  }

  const updated: Recipe = { ...recipe, confirmedAt: now(), confirmedBy: input.by.trim() };
  return {
    ok: true,
    data: { ...data, recipes: data.recipes.map((r) => (r.id === updated.id ? updated : r)) },
    summary: `"${recipe.name}" signed off by ${input.by.trim()}.`,
  };
}

/**
 * Link a supplier's catalogue line to an ingredient.
 *
 * A wrong link is a wrong price on every dish using that ingredient, applied
 * retroactively across the whole price history, with nothing on any screen
 * looking unusual. That is why `isAutoLinkable` only ever returns true for an
 * exact supplier-code match, and why everything else arrives here.
 */
export function linkProduct(
  data: Dataset,
  input: {
    readonly productId: string;
    readonly ingredientId: string;
    readonly by: string;
  },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const product = data.products.find((p) => p.id === input.productId);
  if (!product) return { ok: false, reason: `No supplier product "${input.productId}".` };

  const ingredient = data.ingredients.find((i) => i.id === input.ingredientId);
  if (!ingredient) return { ok: false, reason: `No ingredient "${input.ingredientId}".` };

  if (product.ingredientId && product.ingredientId !== input.ingredientId) {
    const current = data.ingredients.find((i) => i.id === product.ingredientId);
    return {
      ok: false,
      reason:
        `"${product.description}" is already linked to ${current?.name ?? product.ingredientId}. ` +
        'Relinking rewrites the price history of both ingredients, so unlink it first ' +
        'and check what that does to their costs.',
    };
  }

  const updated: SupplierProduct = {
    ...product,
    ingredientId: input.ingredientId,
    linkProvenance: human(input.by),
  };
  return {
    ok: true,
    data: { ...data, products: data.products.map((p) => (p.id === updated.id ? updated : p)) },
    summary: `"${product.description}" is ${ingredient.name}.`,
  };
}

/**
 * State what is actually in a pack the invoice described uselessly.
 *
 * "KARTON" and a bare "5" are both real and both on the demo invoices. The new
 * text is run through the same parser the engine uses, so a spec that will not
 * read is refused now, with the reason, rather than becoming a fresh gap.
 */
export function setPackSpec(
  data: Dataset,
  input: { readonly productId: string; readonly packSpec: string; readonly by: string },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const product = data.products.find((p) => p.id === input.productId);
  if (!product) return { ok: false, reason: `No supplier product "${input.productId}".` };

  const parsed = parsePack(input.packSpec);
  if (!parsed.ok) {
    return {
      ok: false,
      reason:
        `"${input.packSpec}" still cannot be read: ${parsed.reason} ` +
        'Write what is physically in the pack, for example "6 x 800 g", "5 kg", "4 x 5 l".',
    };
  }

  const updated: SupplierProduct = { ...product, packSpec: input.packSpec.trim() };
  return {
    ok: true,
    data: { ...data, products: data.products.map((p) => (p.id === updated.id ? updated : p)) },
    summary: `"${product.description}" holds ${parsed.total.value} ${parsed.total.unit} per unit.`,
  };
}

/**
 * Record a trim yield somebody actually weighed.
 *
 * An ingredient with no yield is costed as if every gram bought reaches the
 * plate, which always understates cost. The bounds are deliberately wide but
 * not unlimited: a yield above 1 means the kitchen gains mass from trimming,
 * and below 0.2 is almost always a unit error rather than a very wasteful cut.
 */
export function setYield(
  data: Dataset,
  input: { readonly ingredientId: string; readonly yieldFactor: number; readonly by: string },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const ingredient = data.ingredients.find((i) => i.id === input.ingredientId);
  if (!ingredient) return { ok: false, reason: `No ingredient "${input.ingredientId}".` };

  const y = input.yieldFactor;
  if (!Number.isFinite(y) || y <= 0 || y > 1) {
    return {
      ok: false,
      reason:
        `A yield of ${y} is not possible. It is the usable fraction of what you buy: ` +
        'above 0 and at most 1. Weigh one case in and the usable product out, then ' +
        'divide the second by the first.',
    };
  }
  if (y < 0.2) {
    return {
      ok: false,
      reason:
        `A yield of ${(y * 100).toFixed(0)}% means losing four fifths of everything bought. ` +
        'That happens (whole fish to fillet is about 45%), but below 20% it is almost ' +
        'always a unit mix-up. Check the two weights are in the same unit.',
    };
  }

  const updated: Ingredient = { ...ingredient, yieldFactor: y };
  return {
    ok: true,
    data: { ...data, ingredients: data.ingredients.map((i) => (i.id === updated.id ? updated : i)) },
    summary:
      `${ingredient.name}: ${(y * 100).toFixed(0)}% yield, so 1 kg bought puts ` +
      `${(y * 1000).toFixed(0)} g on the plate.`,
  };
}

/**
 * Change a menu price.
 *
 * Takes the gross price a guest pays, in euros, because that is the number on
 * the menu and the number a chef thinks in. VAT is stripped downstream.
 */
export function setMenuPrice(
  data: Dataset,
  input: { readonly recipeId: string; readonly grossEur: number; readonly by: string },
): MutationResult {
  const actorProblem = requireActor(input.by);
  if (actorProblem) return { ok: false, reason: actorProblem };

  const recipe = data.recipes.find((r) => r.id === input.recipeId);
  if (!recipe) return { ok: false, reason: `No recipe "${input.recipeId}".` };
  if (recipe.kind !== 'dish') {
    return { ok: false, reason: `"${recipe.name}" is a prep, not a dish. Preps have no menu price.` };
  }
  if (!Number.isFinite(input.grossEur) || input.grossEur <= 0) {
    return { ok: false, reason: 'A menu price must be a positive amount in euros.' };
  }

  const price: Micro = eur(input.grossEur);
  const updated: Recipe = { ...recipe, menuPriceGross: price };
  return {
    ok: true,
    data: { ...data, recipes: data.recipes.map((r) => (r.id === updated.id ? updated : r)) },
    summary: `"${recipe.name}" is now EUR ${input.grossEur.toFixed(2)} on the menu.`,
  };
}
