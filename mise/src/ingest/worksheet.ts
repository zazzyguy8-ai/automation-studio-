import type { Dataset } from '../store/index.js';
import type { Ingredient, Recipe, RecipeComponent } from '../catalog/types.js';
import { UNREVIEWED } from '../domain/allergens.js';
import { parseNumber, type BaseUnit } from '../domain/units.js';
import { eur } from '../domain/money.js';

/**
 * The worksheet a restaurant fills in.
 *
 * This is the onboarding path, and onboarding is where products like this die:
 * the engine is worthless until somebody's forty recipes are in it, and nobody
 * is going to type JSON. A pipe-separated text file is something a chef will
 * actually fill in, and something a model can draft from a photographed menu
 * for them to correct.
 *
 * It reports EVERY problem with line numbers rather than stopping at the
 * first, because a person fixing a worksheet wants one pass, not twenty.
 */

export interface ImportProblem {
  readonly line: number;
  readonly text: string;
  readonly reason: string;
}

export interface ImportResult {
  readonly ingredients: readonly Ingredient[];
  readonly recipes: readonly Recipe[];
  readonly problems: readonly ImportProblem[];
}

const UNITS: Record<string, BaseUnit> = {
  g: 'g', gram: 'g', grams: 'g', gramy: 'g', gramov: 'g', kg: 'g', dkg: 'g',
  ml: 'ml', l: 'ml', dl: 'ml',
  ea: 'ea', ks: 'ea', kus: 'ea', kusov: 'ea', unit: 'ea', units: 'ea', piece: 'ea', pieces: 'ea', pcs: 'ea', stk: 'ea',
};
/** Multiplier to reach the base unit, for quantities written in kg or l. */
const SCALE: Record<string, number> = { kg: 1000, l: 1000, dl: 100, dkg: 10 };

const CATEGORIES = ['meat', 'fish', 'dairy', 'produce', 'dry', 'oils', 'drinks'];

function slug(name: string): string {
  return name.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function cells(line: string): string[] {
  return line.split('|').map((c) => c.trim());
}

export function parseWorksheet(text: string): ImportResult {
  const ingredients: Ingredient[] = [];
  const recipes: Recipe[] = [];
  const problems: ImportProblem[] = [];
  const byName = new Map<string, string>();

  let section: 'none' | 'ingredients' | 'recipes' = 'none';
  let current: { recipe: Recipe; components: RecipeComponent[] } | null = null;

  const flush = () => {
    if (!current) return;
    recipes.push({ ...current.recipe, components: current.components });
    current = null;
  };

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? '';
    const n = i + 1;
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;

    const header = trimmed.toUpperCase();
    if (header === 'INGREDIENTS') { flush(); section = 'ingredients'; continue; }
    if (header === 'RECIPES') { flush(); section = 'recipes'; continue; }

    if (section === 'none') {
      problems.push({ line: n, text: trimmed, reason: 'before any INGREDIENTS or RECIPES heading' });
      continue;
    }

    if (section === 'ingredients') {
      const [name, unitCell, category, yieldCell, perPieceCell] = cells(trimmed);
      if (!name) {
        problems.push({ line: n, text: trimmed, reason: 'no ingredient name' });
        continue;
      }
      const unitKey = (unitCell ?? '').toLowerCase();
      const unit = UNITS[unitKey];
      if (!unit) {
        problems.push({
          line: n, text: trimmed,
          reason: `unit "${unitCell ?? ''}" is not one of g, ml, ea (or kg, l, dl, ks)`,
        });
        continue;
      }
      const cat = (category ?? '').toLowerCase();
      if (cat && !CATEGORIES.includes(cat)) {
        problems.push({
          line: n, text: trimmed,
          reason: `category "${category}" is not one of ${CATEGORIES.join(', ')}`,
        });
        continue;
      }

      let yieldFactor: number | undefined;
      if (yieldCell) {
        const parsed = parseNumber(yieldCell.replace('%', ''));
        if (parsed === null || parsed <= 0 || parsed > 100) {
          problems.push({ line: n, text: trimmed, reason: `yield "${yieldCell}" is not a percentage between 0 and 100` });
          continue;
        }
        yieldFactor = parsed / 100;
      }

      let unitWeightG: number | undefined;
      if (perPieceCell) {
        const parsed = parseNumber(perPieceCell);
        if (parsed === null || parsed <= 0) {
          problems.push({ line: n, text: trimmed, reason: `grams per piece "${perPieceCell}" is not a positive number` });
          continue;
        }
        unitWeightG = parsed;
      }

      const id = slug(name);
      if (byName.has(name.toLowerCase())) {
        problems.push({ line: n, text: trimmed, reason: `"${name}" is already defined` });
        continue;
      }
      byName.set(name.toLowerCase(), id);

      ingredients.push({
        id, name, category: cat || 'dry', baseUnit: unit,
        // Deliberately UNREVIEWED. A worksheet says what an ingredient IS,
        // not what a supplier declares is in it.
        allergens: UNREVIEWED,
        provenance: { kind: 'human', by: 'worksheet', at: new Date().toISOString() },
        ...(yieldFactor !== undefined ? { yieldFactor } : {}),
        ...(unitWeightG !== undefined ? { unitWeightG } : {}),
      });
      continue;
    }

    // --- recipes ---
    const indented = /^\s/.test(raw);
    if (!indented) {
      flush();
      const [kindCell, name, priceCell, yieldCell] = cells(trimmed);
      const kind = (kindCell ?? '').toLowerCase();
      if (kind !== 'dish' && kind !== 'prep') {
        problems.push({ line: n, text: trimmed, reason: `"${kindCell ?? ''}" must be "dish" or "prep"` });
        continue;
      }
      if (!name) {
        problems.push({ line: n, text: trimmed, reason: 'no recipe name' });
        continue;
      }

      const [yieldValue, yieldUnit] = (yieldCell ?? '1 ea').split(/\s+/);
      const yv = parseNumber(yieldValue ?? '1');
      const yu = UNITS[(yieldUnit ?? 'ea').toLowerCase()];
      if (yv === null || yv <= 0 || !yu) {
        problems.push({ line: n, text: trimmed, reason: `batch yield "${yieldCell ?? ''}" should read like "2 l" or "1 ea"` });
        continue;
      }
      const scale = SCALE[(yieldUnit ?? '').toLowerCase()] ?? 1;

      let menuPriceGross: number | undefined;
      if (priceCell) {
        const parsed = parseNumber(priceCell);
        if (parsed === null || parsed <= 0) {
          problems.push({ line: n, text: trimmed, reason: `menu price "${priceCell}" is not a positive amount` });
          continue;
        }
        menuPriceGross = eur(parsed);
      }
      if (kind === 'prep' && menuPriceGross !== undefined) {
        problems.push({ line: n, text: trimmed, reason: 'a prep is not sold, so it has no menu price' });
        continue;
      }

      const id = slug(name);
      byName.set(name.toLowerCase(), id);
      current = {
        recipe: {
          id, name, kind, batchYield: { value: yv * scale, unit: yu },
          components: [],
          provenance: { kind: 'human', by: 'worksheet', at: new Date().toISOString() },
          ...(menuPriceGross !== undefined ? { menuPriceGross } : {}),
        },
        components: [],
      };
      continue;
    }

    if (!current) {
      problems.push({ line: n, text: trimmed, reason: 'a component line before any recipe' });
      continue;
    }
    const [compName, qtyCell, unitCell] = cells(trimmed);
    if (!compName) {
      problems.push({ line: n, text: trimmed, reason: 'no component name' });
      continue;
    }
    const qty = parseNumber(qtyCell ?? '');
    if (qty === null || qty <= 0) {
      problems.push({ line: n, text: trimmed, reason: `quantity "${qtyCell ?? ''}" is not a positive number` });
      continue;
    }
    const cu = UNITS[(unitCell ?? '').toLowerCase()];
    if (!cu) {
      problems.push({ line: n, text: trimmed, reason: `unit "${unitCell ?? ''}" is not one of g, ml, ea (or kg, l, dl, ks)` });
      continue;
    }
    const cscale = SCALE[(unitCell ?? '').toLowerCase()] ?? 1;

    const targetId = byName.get(compName.toLowerCase());
    if (!targetId) {
      problems.push({
        line: n, text: trimmed,
        reason:
          `"${compName}" is not an ingredient or a recipe defined above this line. ` +
          'Define it in INGREDIENTS, or move the prep that makes it earlier.',
      });
      continue;
    }
    const isRecipe = recipes.some((r) => r.id === targetId) || current.recipe.id === targetId;
    if (current.recipe.id === targetId) {
      problems.push({ line: n, text: trimmed, reason: `"${compName}" contains itself` });
      continue;
    }

    current.components.push({
      ref: isRecipe ? { kind: 'recipe', id: targetId } : { kind: 'ingredient', id: targetId },
      quantity: { value: qty * cscale, unit: cu },
    });
  }
  flush();

  for (const r of recipes) {
    if (r.components.length === 0) {
      problems.push({ line: 0, text: r.name, reason: `"${r.name}" has no components` });
    }
  }

  return { ingredients, recipes, problems };
}

/** Merge a parsed worksheet into a dataset, replacing nothing that exists. */
export function applyWorksheet(data: Dataset, parsed: ImportResult): Dataset {
  const haveIngredient = new Set(data.ingredients.map((i) => i.id));
  const haveRecipe = new Set(data.recipes.map((r) => r.id));
  return {
    ...data,
    ingredients: [...data.ingredients, ...parsed.ingredients.filter((i) => !haveIngredient.has(i.id))],
    recipes: [...data.recipes, ...parsed.recipes.filter((r) => !haveRecipe.has(r.id))],
  };
}
