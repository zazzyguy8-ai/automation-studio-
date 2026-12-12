import { z } from 'zod';
import { callTool, hasKey, DEFAULT_MODEL, NoKeyError } from './anthropic.js';
import type { Ingredient, Recipe, RecipeComponent } from '../catalog/types.js';
import type { BaseUnit } from '../domain/units.js';

/**
 * Drafting a recipe.
 *
 * The reason restaurants have no costed recipes is not that costing is hard. It
 * is that somebody has to sit down and write out eighty dishes, ingredient by
 * ingredient, in grams, before a single number appears -- and the payoff for
 * that evening's work is diffuse and arrives later.
 *
 * So the model drafts and the chef corrects. Correcting a plausible draft of a
 * dish you cook every day takes a minute or two; authoring it from an empty
 * form takes ten and never happens. That is the entire difference between a
 * system a kitchen adopts and one it abandons during onboarding.
 *
 * Three constraints make the draft safe to hand to a chef:
 *
 *   1. It may only reference ingredients already in the catalogue. A model
 *      inventing "chicken stock concentrate" creates an ingredient with no
 *      price, no allergen review and no supplier.
 *   2. It is never confirmed. The recipe is stored with confirmedAt unset, and
 *      an unconfirmed recipe cannot produce an allergen declaration.
 *   3. Every component carries the model's reasoning, so the chef is checking a
 *      claim rather than a number.
 */

export interface DraftComponent {
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly quantity: number;
  readonly unit: BaseUnit;
  /** Why the model thinks this amount is right. The chef is correcting this. */
  readonly rationale: string;
  readonly confidence: number;
}

export interface RecipeDraft {
  readonly name: string;
  readonly components: readonly DraftComponent[];
  /** Ingredients the dish needs that are not in the catalogue. */
  readonly missingIngredients: readonly { name: string; note: string }[];
  readonly notes: readonly string[];
  readonly model: string;
}

const DraftSchema = z.object({
  components: z.array(
    z.object({
      ingredient_id: z.string().min(1),
      quantity: z.number().positive(),
      unit: z.enum(['g', 'ml', 'ea']),
      rationale: z.string().min(1),
      confidence: z.number().min(0).max(1),
    }),
  ),
  missing_ingredients: z.array(z.object({ name: z.string(), note: z.string() })),
  notes: z.array(z.string()),
});

const SYSTEM = `You draft restaurant recipes for a chef to correct.

You are given a dish and the restaurant's ingredient catalogue. Propose the
components of ONE PORTION as it would leave the pass.

Rules:

1. Use only ingredient_id values from the catalogue you are given. If the dish
   needs something that is not there, put it in missing_ingredients instead of
   substituting a different ingredient. A substitution the chef does not notice
   is worse than a gap the chef can see.

2. Quantities are AS PLATED, before any trim or cooking loss. The system applies
   yield factors itself. If the recipe uses 180 g of trimmed meat, say 180 g.

3. Use the unit the catalogue gives for that ingredient.

4. Season realistically. Restaurant portions of salt and pepper are grams, not
   pinches, and leaving them out understates cost by little but makes the recipe
   look unfinished to a chef, who then trusts none of it.

5. Your confidence should reflect how standard the dish is. A schnitzel is well
   defined; a chef's own creation from its menu description is mostly inference,
   and saying so is more useful than a confident guess.

6. Put anything a chef should decide in notes: a choice between two methods, an
   assumed garnish, a portion size that varies by venue.

You are drafting, not deciding. Everything you produce will be checked.`;

export async function draftRecipe(
  dishName: string,
  description: string,
  ingredients: readonly Ingredient[],
): Promise<RecipeDraft> {
  if (!hasKey()) throw new NoKeyError();

  const catalogue = ingredients
    .map((i) => `${i.id} | ${i.name} | measured in ${i.baseUnit} | ${i.category}`)
    .join('\n');

  const parsed = await callTool({
    system: SYSTEM,
    prompt:
      `Dish: ${dishName}\n` +
      `Description: ${description || '(none given)'}\n\n` +
      `Ingredient catalogue (id | name | unit | category):\n${catalogue}`,
    toolName: 'draft_recipe',
    toolDescription: 'Propose the components of one portion for a chef to confirm.',
    inputSchema: {
      type: 'object',
      properties: {
        components: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ingredient_id: { type: 'string', description: 'An id from the catalogue. Never invent one.' },
              quantity: { type: 'number', description: 'Amount per portion, as plated.' },
              unit: { type: 'string', enum: ['g', 'ml', 'ea'] },
              rationale: { type: 'string', description: 'One short line: why this amount.' },
              confidence: { type: 'number' },
            },
            required: ['ingredient_id', 'quantity', 'unit', 'rationale', 'confidence'],
          },
        },
        missing_ingredients: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              note: { type: 'string', description: 'What it is for in this dish.' },
            },
            required: ['name', 'note'],
          },
          description: 'Ingredients the dish needs that the catalogue does not contain.',
        },
        notes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Decisions the chef should make.',
        },
      },
      required: ['components', 'missing_ingredients', 'notes'],
    },
    validator: DraftSchema,
    maxTokens: 4000,
  });

  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const components: DraftComponent[] = [];
  const notes = [...parsed.notes];

  for (const c of parsed.components) {
    const ingredient = byId.get(c.ingredient_id);
    // A hallucinated id is dropped rather than carried through as a component
    // referencing nothing, and the chef is told it happened.
    if (!ingredient) {
      notes.push(`Dropped a proposed component referencing unknown ingredient "${c.ingredient_id}".`);
      continue;
    }
    components.push({
      ingredientId: c.ingredient_id,
      ingredientName: ingredient.name,
      quantity: c.quantity,
      unit: c.unit,
      rationale: c.rationale,
      confidence: c.confidence,
    });
  }

  return {
    name: dishName,
    components,
    missingIngredients: parsed.missing_ingredients,
    notes,
    model: process.env.MISE_MODEL ?? DEFAULT_MODEL,
  };
}

/**
 * Turn a draft into a storable recipe.
 *
 * `confirmedAt` is deliberately absent. The recipe can be costed -- a chef
 * wants to see the number before deciding whether the draft is worth
 * correcting -- but it cannot produce an allergen declaration until a person
 * signs it off.
 */
export function draftToRecipe(
  draft: RecipeDraft,
  id: string,
  menuPriceGross?: number,
): Recipe {
  const components: RecipeComponent[] = draft.components.map((c) => ({
    ref: { kind: 'ingredient', id: c.ingredientId },
    quantity: { value: c.quantity, unit: c.unit },
    note: c.rationale,
  }));

  const averageConfidence = draft.components.length > 0
    ? draft.components.reduce((a, c) => a + c.confidence, 0) / draft.components.length
    : 0;

  return {
    id,
    name: draft.name,
    kind: 'dish',
    batchYield: { value: 1, unit: 'ea' },
    components,
    ...(menuPriceGross !== undefined ? { menuPriceGross } : {}),
    provenance: {
      kind: 'ai_draft',
      model: draft.model,
      at: new Date().toISOString(),
      confidence: averageConfidence,
    },
  };
}
