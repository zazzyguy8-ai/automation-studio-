import type { SupplierProduct, Ingredient } from '../catalog/types.js';

/**
 * Matching a supplier's words to your catalogue.
 *
 * "KURACIE STEHNÁ S KOSŤOU CHLAD." and "KURACIE STEHNA S KOSTOU, CHLADENE" are
 * the same product from the same butcher, written differently on two invoices.
 * A costing system that treats them as two products splits one price history
 * into two, and then reports neither.
 *
 * Three signals, in descending order of how much they can be trusted:
 *
 *   1. the supplier's own article code, which is stable and theirs
 *   2. an exact match on normalised description, same supplier
 *   3. token overlap, which is a suggestion and is labelled as one
 *
 * Nothing here links anything. It proposes, with a score and a reason, and a
 * human confirms -- because a wrong link silently reprices every recipe that
 * uses the ingredient, and the figure it produces still looks plausible.
 */

export type MatchBasis = 'supplier_code' | 'exact_description' | 'token_overlap';

export interface ProductMatch {
  readonly productId: string;
  readonly description: string;
  /** 0 to 1. */
  readonly score: number;
  readonly basis: MatchBasis;
  readonly ingredientId?: string;
  /** Plain words, for the confirmation screen. */
  readonly reason: string;
}

/** Fold diacritics, drop punctuation and pack noise, uppercase. */
export function normaliseDescription(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Words that carry no identifying information on a supplier invoice. */
const NOISE = new Set([
  'CHLAD', 'CHLADENE', 'CHLADENY', 'MRAZ', 'MRAZENE', 'MRAZENY',
  'KG', 'G', 'L', 'ML', 'KS', 'BAL', 'KARTON', 'KRT', 'CCA',
  'VAHA', 'VAKUUM', 'VAK', 'PREMIUM', 'STANDARD', 'AKCIA',
  'DOP', 'MES', 'M', 'X',
]);

function tokens(raw: string): string[] {
  return normaliseDescription(raw)
    .split(' ')
    .filter((t) => t.length > 1 && !NOISE.has(t) && !/^[0-9]+$/.test(t));
}

/**
 * How alike are two supplier descriptions?
 *
 * Token overlap, where a token pairs either exactly or on a shared stem of five
 * or more characters. The stem rule is there because Slovak and Czech inflect
 * endings: "ZEMIAKY KONZUMNE" and "ZEMIAKOV KONZUMNYCH" are one potato, and
 * without it declension alone splits a product's price history in two.
 *
 * Each token may pair only once, and the score is divided by the longer
 * description rather than by the union: two descriptions whose every word pairs
 * should score near 1 regardless of how many words they have.
 */
export function describeSimilarity(a: string, b: string): number {
  const ta = [...new Set(tokens(a))];
  const tb = [...new Set(tokens(b))];
  if (ta.length === 0 || tb.length === 0) return 0;

  const taken = new Array<boolean>(tb.length).fill(false);
  let exact = 0;
  let partial = 0;

  // Exact pairings first, so a stem match cannot consume a token that had a
  // perfect partner available.
  for (const x of ta) {
    const i = tb.findIndex((y, idx) => !taken[idx] && y === x);
    if (i >= 0) { taken[i] = true; exact++; }
  }
  for (const x of ta) {
    if (tb.some((y, idx) => taken[idx] && y === x)) continue;
    const i = tb.findIndex((y, idx) => !taken[idx] && commonPrefix(x, y) >= 5);
    if (i >= 0) { taken[i] = true; partial++; }
  }

  // A stem match is good evidence but not proof, so it is worth less than one.
  return Math.min(1, (exact + partial * 0.75) / Math.max(ta.length, tb.length));
}

function commonPrefix(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

export interface MatchQuery {
  readonly supplierId: string;
  readonly description: string;
  readonly code?: string;
}

/**
 * Find existing supplier products that this invoice line might be.
 *
 * Returns candidates, best first. An empty list means the line is a product
 * nobody has seen before, which is a different question for the human: "what
 * ingredient is this?" rather than "is this the same as that?".
 */
export function matchProduct(
  query: MatchQuery,
  products: readonly SupplierProduct[],
  options: { readonly minScore?: number; readonly limit?: number } = {},
): ProductMatch[] {
  const minScore = options.minScore ?? 0.45;
  const limit = options.limit ?? 5;
  const sameSupplier = products.filter((p) => p.supplierId === query.supplierId);
  const out: ProductMatch[] = [];

  for (const product of sameSupplier) {
    if (query.code && product.code && query.code.trim() === product.code.trim()) {
      out.push({
        productId: product.id,
        description: product.description,
        score: 1,
        basis: 'supplier_code',
        ...(product.ingredientId ? { ingredientId: product.ingredientId } : {}),
        reason: `the supplier's own article code ${product.code} matches exactly`,
      });
      continue;
    }
    if (normaliseDescription(product.description) === normaliseDescription(query.description)) {
      out.push({
        productId: product.id,
        description: product.description,
        score: 0.95,
        basis: 'exact_description',
        ...(product.ingredientId ? { ingredientId: product.ingredientId } : {}),
        reason: 'the description is identical once punctuation and accents are ignored',
      });
      continue;
    }
    const score = describeSimilarity(product.description, query.description);
    if (score >= minScore) {
      out.push({
        productId: product.id,
        description: product.description,
        score,
        basis: 'token_overlap',
        ...(product.ingredientId ? { ingredientId: product.ingredientId } : {}),
        reason: `${Math.round(score * 100)}% of the significant words overlap -- a suggestion, not a certainty`,
      });
    }
  }

  return out
    .sort((a, b) => b.score - a.score || a.description.localeCompare(b.description))
    .slice(0, limit);
}

export interface IngredientSuggestion {
  readonly ingredientId: string;
  readonly name: string;
  readonly score: number;
  readonly reason: string;
}

/** Suggest which catalogue ingredient a brand-new supplier product might be. */
export function suggestIngredient(
  description: string,
  ingredients: readonly Ingredient[],
  limit = 5,
): IngredientSuggestion[] {
  return ingredients
    .map((i) => ({
      ingredientId: i.id,
      name: i.name,
      score: describeSimilarity(i.name, description),
      reason: 'name similarity only; confirm against the delivery before linking',
    }))
    .filter((s) => s.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Should this match be applied without asking?
 *
 * Only a supplier's own article code qualifies. Everything else is a guess
 * dressed as a percentage, and the cost of a wrong link is a food-cost figure
 * that is wrong in a way nobody can see.
 */
export function isAutoLinkable(match: ProductMatch): boolean {
  return match.basis === 'supplier_code' && match.ingredientId !== undefined;
}
