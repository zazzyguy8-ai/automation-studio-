'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireDataset, saveDataset } from '../store/index.js';
import {
  reviewAllergens, confirmRecipe, linkProduct, setPackSpec, setYield, setMenuPrice,
  type MutationResult,
} from '../store/mutate.js';
import { ALLERGENS, isAllergenKey, type AllergenEntry } from '../domain/allergens.js';

/**
 * The only writes in the application.
 *
 * Each action does the same three things: read the dataset, hand the change to
 * the validating operation in `store/mutate`, and save only if it came back
 * ok. The validation lives in the store rather than here so that the CLI, a
 * future import and these forms cannot drift apart on what is allowed.
 */

export interface ActionState {
  readonly ok?: boolean;
  readonly message?: string;
}

/**
 * Run a change and report what happened.
 *
 * A refusal comes back to the form, which is still on screen, so the person
 * reads it next to the field they got wrong.
 *
 * A success cannot: the queue re-renders without the item that was just
 * resolved, taking the form and its confirmation with it, and the item appears
 * to vanish silently. So a success redirects back with the summary as a flash
 * message, which the page shows at the top. The redirect has to happen outside
 * the try, because `redirect` signals by throwing and catching it here would
 * swallow the navigation.
 */
async function apply(
  returnTo: string,
  run: (data: Awaited<ReturnType<typeof requireDataset>>) => MutationResult,
): Promise<ActionState> {
  let summary: string;
  try {
    const data = await requireDataset();
    const result = run(data);
    if (!result.ok) return { ok: false, message: result.reason };
    await saveDataset(result.data);
    // Every page reads the whole dataset, and one review can change a cost, a
    // declaration and the inbox count at once.
    revalidatePath('/', 'layout');
    summary = result.summary;
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Unknown error.' };
  }

  const target = returnTo.startsWith('/') ? returnTo : '/inbox';
  redirect(`${target}?done=${encodeURIComponent(summary)}`);
}

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

export async function reviewAllergensAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const entries: AllergenEntry[] = [];
  for (const allergen of ALLERGENS) {
    const status = text(form, `status-${allergen}`);
    if (status !== 'contains' && status !== 'may_contain') continue;
    if (!isAllergenKey(allergen)) continue;
    const source = text(form, `source-${allergen}`).trim();
    entries.push(source ? { allergen, status, source } : { allergen, status });
  }

  return apply(text(form, 'returnTo'), (data) =>
    reviewAllergens(data, {
      ingredientId: text(form, 'ingredientId'),
      entries,
      by: text(form, 'by'),
      source: text(form, 'evidence'),
    }),
  );
}

export async function confirmRecipeAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  return apply(text(form, 'returnTo'), (data) =>
    confirmRecipe(data, { recipeId: text(form, 'recipeId'), by: text(form, 'by') }),
  );
}

export async function linkProductAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  return apply(text(form, 'returnTo'), (data) =>
    linkProduct(data, {
      productId: text(form, 'productId'),
      ingredientId: text(form, 'ingredientId'),
      by: text(form, 'by'),
    }),
  );
}

export async function setPackSpecAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  return apply(text(form, 'returnTo'), (data) =>
    setPackSpec(data, {
      productId: text(form, 'productId'),
      packSpec: text(form, 'packSpec'),
      by: text(form, 'by'),
    }),
  );
}

export async function setYieldAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  // Entered as a percentage, because that is how a kitchen says it.
  const percent = Number.parseFloat(text(form, 'percent').replace(',', '.'));
  return apply(text(form, 'returnTo'), (data) =>
    setYield(data, {
      ingredientId: text(form, 'ingredientId'),
      yieldFactor: percent / 100,
      by: text(form, 'by'),
    }),
  );
}

export async function setMenuPriceAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const price = Number.parseFloat(text(form, 'grossEur').replace(',', '.'));
  return apply(text(form, 'returnTo'), (data) =>
    setMenuPrice(data, {
      recipeId: text(form, 'recipeId'),
      grossEur: price,
      by: text(form, 'by'),
    }),
  );
}
