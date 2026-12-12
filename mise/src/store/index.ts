import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type {
  Restaurant, Supplier, SupplierProduct, Ingredient, Invoice, Recipe,
  SalesLine, StockCount, Period,
} from '../catalog/types.js';
import { PriceBook } from '../costing/price.js';
import { extractPricePoints, type PriceExtraction } from '../costing/price.js';
import type { CostingContext } from '../costing/rollup.js';

/**
 * Storage.
 *
 * One JSON document per restaurant, behind a narrow interface. The parent
 * project's reasoning applies here too: the whole engine should run before any
 * database exists, so the file store is the development default and Postgres is
 * a later swap behind the same three functions.
 */

export interface Dataset {
  readonly restaurant: Restaurant;
  readonly suppliers: readonly Supplier[];
  readonly products: readonly SupplierProduct[];
  readonly ingredients: readonly Ingredient[];
  readonly invoices: readonly Invoice[];
  readonly recipes: readonly Recipe[];
  readonly sales: readonly { period: Period; lines: readonly SalesLine[] }[];
  readonly stockCounts: readonly StockCount[];
}

const DEFAULT_PATH = '.data/mise.json';

export function datasetPath(): string {
  return resolve(process.env.MISE_DATA ?? DEFAULT_PATH);
}

export async function saveDataset(data: Dataset, path = datasetPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export async function loadDataset(path = datasetPath()): Promise<Dataset | null> {
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf8');
  return JSON.parse(raw) as Dataset;
}

export async function requireDataset(path = datasetPath()): Promise<Dataset> {
  const data = await loadDataset(path);
  if (!data) {
    throw new Error(
      `No data at ${path}. Run "npm run seed" to build the demo restaurant, or set MISE_DATA.`,
    );
  }
  return data;
}

/**
 * Everything the engine needs, derived once: indexes, the price book, and the
 * list of invoice lines that could not become prices.
 */
export interface Workspace {
  readonly data: Dataset;
  readonly ctx: CostingContext;
  readonly book: PriceBook;
  readonly suppliers: ReadonlyMap<string, Supplier>;
  readonly products: ReadonlyMap<string, SupplierProduct>;
  /** Invoice lines that need a human: an unlinked product, an unreadable pack. */
  readonly gaps: readonly Extract<PriceExtraction, { ok: false }>[];
  readonly asOf: string;
}

export function buildWorkspace(data: Dataset, asOf?: string): Workspace {
  const ingredients = new Map(data.ingredients.map((i) => [i.id, i]));
  const recipes = new Map(data.recipes.map((r) => [r.id, r]));
  const products = new Map(data.products.map((p) => [p.id, p]));
  const suppliers = new Map(data.suppliers.map((s) => [s.id, s]));

  const points = [];
  const gaps: Extract<PriceExtraction, { ok: false }>[] = [];
  for (const invoice of data.invoices) {
    for (const extraction of extractPricePoints(invoice, products, ingredients)) {
      if (extraction.ok) points.push(extraction.point);
      else gaps.push(extraction);
    }
  }

  const book = new PriceBook(points);
  const effectiveAsOf = asOf ?? latestInvoiceDate(data) ?? new Date().toISOString().slice(0, 10);

  return {
    data,
    ctx: {
      ingredients,
      recipes,
      priceFor: book.resolver(),
      asOf: effectiveAsOf,
    },
    book,
    suppliers,
    products,
    gaps,
    asOf: effectiveAsOf,
  };
}

function latestInvoiceDate(data: Dataset): string | null {
  let latest: string | null = null;
  for (const i of data.invoices) {
    if (latest === null || i.date > latest) latest = i.date;
  }
  return latest;
}

/** Price points inside a period, for variance. */
export function pricePointsInPeriod(ws: Workspace, period: Period) {
  const out = [];
  for (const id of ws.book.ingredientIds()) {
    for (const p of ws.book.history(id)) {
      if (p.date >= period.from && p.date <= period.to) out.push(p);
    }
  }
  return out;
}
