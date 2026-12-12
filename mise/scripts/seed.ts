import type {
  Invoice, InvoiceLine, SalesLine, StockCount, SupplierProduct,
} from '../src/catalog/types.js';
import { INGREDIENTS, RECIPES, RESTAURANT, SUPPLIERS } from '../fixtures/catalog.js';
import { PRODUCTS, PROBLEM_PRODUCTS, priceAtWeek } from '../fixtures/prices.js';
import { eur } from '../src/domain/money.js';
import { parsePack, convert } from '../src/domain/units.js';
import { explodeUsage } from '../src/costing/usage.js';
import { saveDataset, datasetPath, type Dataset } from '../src/store/index.js';

/**
 * Build the demo restaurant.
 *
 * Purchase volumes and closing stock are DERIVED from what the recipes and the
 * sales mix actually imply, not typed in. A demo whose numbers do not reconcile
 * teaches an operator to distrust the real one, and the first thing a chef does
 * with a variance report is check it against a number they already know.
 */

const WEEKS = 16;
const FIRST_MONDAY = '2026-08-17';
const PERIOD = { from: '2026-11-01', to: '2026-11-30' };

/** Portions sold in November. A 60-cover bistro doing roughly 1,900 covers. */
const SALES_MIX: Record<string, number> = {
  'dish-schnitzel': 412,
  'dish-halusky': 356,
  'dish-soup': 403,
  'dish-chicken': 198,
  'dish-makovnik': 187,
  'dish-ragu-pasta': 164,
  'dish-mushroom': 149,
  'dish-salad': 122,
  'dish-trout': 86,
  'dish-duck': 71,
};

/**
 * Designed usage variances, as a fraction of theoretical usage.
 *
 * Positive means more left the store than the recipes account for. These are
 * the findings the demo is meant to surface, and each is a real pattern:
 * schnitzel cut generously by eye, butter used freely on the pass, and herbs
 * thrown away -- which is a large percentage and almost no money, the exact
 * case that makes percentage-ranked reports useless.
 */
const DESIGNED_VARIANCE: Record<string, number> = {
  // The finding: schnitzel cut by eye, nine percent heavier than the spec.
  'pork-loin': 0.094,
  // Butter used freely on the pass and never recorded.
  'butter': 0.128,
  // A trim yield on file that is more optimistic than the kitchen achieves.
  'chicken-thigh': 0.067,
  'bryndza': 0.047,
  'parmesan': 0.085,
  'parsley': 0.21,
  // Large percentage, trivial money. Present so the report can be seen saying
  // out loud that it is not worth anybody's morning.
  'pepper': 0.86,
  // Negative: almost always a miscount rather than a saving, and labelled so.
  'potato': -0.028,
};

/** Days of stock held, by ingredient category. */
const COVER_DAYS: Record<string, number> = {
  produce: 4,
  meat: 5,
  fish: 4,
  dairy: 8,
  dry: 50,
  oils: 40,
  drinks: 35,
};

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Deterministic jitter, so a reseed does not move every number. */
function jitter(seed: string, spread: number): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const unit = ((h >>> 0) % 10000) / 10000;
  return 1 + (unit - 0.5) * 2 * spread;
}

function main(): Promise<void> {
  const ingredients = new Map(INGREDIENTS.map((i) => [i.id, i]));
  const recipes = new Map(RECIPES.map((r) => [r.id, r]));

  const salesLines: SalesLine[] = Object.entries(SALES_MIX).map(([recipeId, quantity]) => {
    const recipe = recipes.get(recipeId);
    const price = recipe?.menuPriceGross ?? 0;
    return { recipeId, quantity, grossRevenue: price * quantity };
  });

  // What the menu says November should have consumed, per ingredient.
  const theoretical = explodeUsage(salesLines, {
    ingredients,
    recipes,
    priceFor: () => null,
  });
  if (theoretical.problems.length > 0) {
    console.error('The fixture recipes do not explode cleanly:');
    for (const p of theoretical.problems) console.error(`  ${p.recipeId}: ${p.reason}`);
    process.exit(1);
  }

  // --- Supplier products ---
  const products: SupplierProduct[] = PRODUCTS.map((p) => ({
    id: p.productId,
    supplierId: p.supplierId,
    ...(p.code ? { code: p.code } : {}),
    description: p.description,
    packSpec: p.packSpec,
    ingredientId: p.ingredientId,
    linkProvenance: { kind: 'human' as const, by: 'chef', at: '2026-08-15T10:00:00.000Z' },
  }));

  for (const p of PROBLEM_PRODUCTS) {
    products.push({
      id: p.productId,
      supplierId: p.supplierId,
      code: p.code,
      description: p.description,
      packSpec: p.packSpec,
      // The unlinked one deliberately has no ingredientId.
      ...('ingredientId' in p && p.ingredientId
        ? {
            ingredientId: p.ingredientId,
            linkProvenance: { kind: 'human' as const, by: 'chef', at: '2026-08-15T10:00:00.000Z' },
          }
        : {}),
    });
  }

  // --- Invoices ---
  // Weekly consumption implied by November, used to size deliveries so that
  // purchases, usage and stock reconcile.
  const weeklyNeed = new Map<string, number>();
  for (const [id, qty] of theoretical.usage) {
    weeklyNeed.set(id, qty / 4.345);
  }

  const invoices: Invoice[] = [];
  let invoiceSeq = 0;

  for (let week = 0; week < WEEKS; week++) {
    const date = addDays(FIRST_MONDAY, week * 7);

    for (const supplier of SUPPLIERS) {
      const due = PRODUCTS.filter(
        (p) => p.supplierId === supplier.id && week % p.everyWeeks === 0,
      );
      if (due.length === 0) continue;

      const lines: InvoiceLine[] = [];
      let lineNo = 0;

      for (const spec of due) {
        const pack = parsePack(spec.packSpec);
        if (!pack.ok) continue;
        const ingredient = ingredients.get(spec.ingredientId);
        if (!ingredient) continue;

        // Buy enough to cover the weeks until the next delivery. The
        // requirement is in the unit the recipes use; the pack may be in
        // another. Parsley is needed in grams and sold by the bunch, so the
        // requirement is converted into the pack's unit before it is divided --
        // dividing grams by a pack size measured in bunches is exactly the
        // silent corruption this project exists to prevent.
        const needInRecipeUnit = (weeklyNeed.get(spec.ingredientId) ?? 0) * spec.everyWeeks;
        if (needInRecipeUnit <= 0) continue;

        const needInPackUnit = convert(
          { value: needInRecipeUnit, unit: ingredient.baseUnit },
          pack.total.unit,
          {
            densityGPerMl: ingredient.densityGPerMl,
            unitWeightG: ingredient.unitWeightG,
            label: ingredient.name,
          },
        );
        if (!needInPackUnit.ok) {
          console.error(`  ! ${ingredient.name}: ${needInPackUnit.reason}`);
          process.exit(1);
        }

        // Round up: you cannot order two thirds of a case, and a kitchen that
        // needs 6.03 kg of a 2.5 kg pack buys three.
        const packQty = Math.max(1, Math.ceil(needInPackUnit.quantity.value / pack.total.value));

        const unitPrice = priceAtWeek(spec, week, WEEKS)
          * jitter(`${spec.productId}-${week}`, 0.012);

        lines.push({
          line: ++lineNo,
          supplierProductId: spec.productId,
          packQty,
          lineNet: eur(Math.round(unitPrice * packQty * 100) / 100),
        });
      }

      // Drop the unreadable lines onto a few invoices so the gap queue has
      // something real in it.
      if (supplier.id === 'sup-metro' && week === 4) {
        lines.push({ line: ++lineNo, supplierProductId: 'p-metro-oil-case', packQty: 1, lineNet: eur(74.0) });
      }
      if (supplier.id === 'sup-bidfood' && week === 6) {
        lines.push({ line: ++lineNo, supplierProductId: 'p-bid-unknown', packQty: 3, lineNet: eur(55.2) });
      }
      if (supplier.id === 'sup-maso' && week === 9) {
        lines.push({ line: ++lineNo, supplierProductId: 'p-maso-bare', packQty: 1, lineNet: eur(44.5) });
      }
      // One credit note, so the extractor can be seen declining to read a
      // price out of a return.
      if (supplier.id === 'sup-bidfood' && week === 11) {
        lines.push({
          line: ++lineNo,
          supplierProductId: 'p-bid-butter',
          packQty: 1,
          lineNet: eur(-29.15),
          isCredit: true,
        });
      }

      if (lines.length === 0) continue;

      invoiceSeq++;
      invoices.push({
        id: `inv-${String(invoiceSeq).padStart(4, '0')}`,
        supplierId: supplier.id,
        number: `${supplier.id.replace('sup-', '').toUpperCase()}-2026-${String(invoiceSeq).padStart(4, '0')}`,
        date,
        lines,
        statedTotalNet: lines.reduce((a, l) => a + l.lineNet, 0),
        provenance: { kind: 'seed' },
      });
    }
  }

  // --- Stock counts ---
  // Opening stock is roughly ten days of cover. Closing stock is then solved
  // so that actual usage equals theoretical usage times the designed variance:
  //
  //   closing = opening + purchased - theoretical x (1 + variance)
  //
  // which is the identity the variance report inverts.
  const purchasedInPeriod = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.date < PERIOD.from || invoice.date > PERIOD.to) continue;
    for (const line of invoice.lines) {
      if (line.isCredit) continue;
      const spec = PRODUCTS.find((p) => p.productId === line.supplierProductId);
      if (!spec) continue;
      const pack = parsePack(spec.packSpec);
      if (!pack.ok) continue;
      const ingredient = ingredients.get(spec.ingredientId);
      if (!ingredient) continue;
      const bought = convert(
        { value: pack.total.value * line.packQty, unit: pack.total.unit },
        ingredient.baseUnit,
        {
          densityGPerMl: ingredient.densityGPerMl,
          unitWeightG: ingredient.unitWeightG,
          label: ingredient.name,
        },
      );
      if (!bought.ok) continue;
      purchasedInPeriod.set(
        spec.ingredientId,
        (purchasedInPeriod.get(spec.ingredientId) ?? 0) + bought.quantity.value,
      );
    }
  }

  const openingCounts: { ingredientId: string; quantity: { value: number; unit: 'g' | 'ml' | 'ea' } }[] = [];
  const closingCounts: typeof openingCounts = [];

  for (const [id, monthlyUsage] of theoretical.usage) {
    const ingredient = ingredients.get(id);
    if (!ingredient) continue;
    const unit = ingredient.baseUnit;

    // Days of cover held on the shelf, by category. Dry goods and oils are
    // bought in sacks and drums and sit for weeks; produce is bought to use.
    // Getting this wrong makes closing stock go negative, which then reads as
    // a huge false variance -- the exact artefact this demo must not contain.
    const coverDays = COVER_DAYS[ingredient.category] ?? 14;
    const opening = round3(monthlyUsage * (coverDays / 30) * jitter(`open-${id}`, 0.1));
    const purchased = purchasedInPeriod.get(id) ?? 0;
    const variance = DESIGNED_VARIANCE[id] ?? jitter(`var-${id}`, 0.012) - 1;
    const actual = monthlyUsage * (1 + variance);
    const closing = opening + purchased - actual;
    if (closing < 0) {
      console.error(
        `  ! ${ingredient.name}: ${coverDays} days of cover is not enough to ` +
        'absorb the period\'s usage; closing stock would be negative.',
      );
      process.exit(1);
    }

    openingCounts.push({ ingredientId: id, quantity: { value: opening, unit } });
    closingCounts.push({ ingredientId: id, quantity: { value: round3(closing), unit } });
  }

  const dataset: Dataset = {
    restaurant: RESTAURANT,
    suppliers: SUPPLIERS,
    products,
    ingredients: INGREDIENTS,
    invoices,
    recipes: RECIPES,
    sales: [{ period: PERIOD, lines: salesLines }],
    stockCounts: [
      { date: PERIOD.from, counts: openingCounts },
      { date: PERIOD.to, counts: closingCounts },
    ],
  };

  const totalLines = invoices.reduce((a, i) => a + i.lines.length, 0);
  console.log(`Bistro Podhradie seeded:`);
  console.log(`  ${INGREDIENTS.length} ingredients, ${RECIPES.length} recipes ` +
    `(${RECIPES.filter((r) => r.kind === 'dish').length} dishes, ${RECIPES.filter((r) => r.kind === 'prep').length} preps)`);
  console.log(`  ${SUPPLIERS.length} suppliers, ${products.length} supplier products`);
  console.log(`  ${invoices.length} invoices, ${totalLines} lines, ${FIRST_MONDAY} to ${addDays(FIRST_MONDAY, (WEEKS - 1) * 7)}`);
  console.log(`  sales period ${PERIOD.from} to ${PERIOD.to}, ${salesLines.reduce((a, l) => a + l.quantity, 0)} portions`);
  console.log(`  stock counted on ${PERIOD.from} and ${PERIOD.to}`);
  console.log(`\nWritten to ${datasetPath()}`);

  return saveDataset(dataset);
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
