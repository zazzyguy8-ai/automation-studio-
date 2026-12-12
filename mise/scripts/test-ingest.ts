// A key in .env.local must never turn the test suite into live API calls.
// The ingest layer reads the variable at call time rather than at import time,
// so removing it here is enough to make the whole run hermetic.
const HAD_KEY = Boolean(process.env.ANTHROPIC_API_KEY);
delete process.env.ANTHROPIC_API_KEY;

import { readFileSync } from 'node:fs';
import {
  readInvoiceByPattern, readInvoice, reconcile, inferPackQuantity, type DraftLine,
} from '../src/ingest/invoice.js';
import {
  matchProduct, normaliseDescription, describeSimilarity, suggestIngredient, isAutoLinkable,
} from '../src/ingest/match.js';
import { hasKey, describeBrain, NoKeyError } from '../src/ingest/anthropic.js';
import { draftRecipe, draftToRecipe } from '../src/ingest/recipe.js';
import type { Ingredient, SupplierProduct } from '../src/catalog/types.js';
import { eur, toEur } from '../src/domain/money.js';
import { UNREVIEWED } from '../src/domain/allergens.js';
import { describe, ok, equal, close, report } from '../src/lib/expect.js';

const PRODUCTS: SupplierProduct[] = [
  { id: 'p1', supplierId: 's1', code: 'BF-2201', description: 'MASLO 82% 250G', packSpec: '10 x 250 g', ingredientId: 'butter' },
  { id: 'p2', supplierId: 's1', description: 'KURACIE STEHNA S KOSTOU CHLADENE', packSpec: '5 kg', ingredientId: 'chicken' },
  { id: 'p3', supplierId: 's2', code: 'BF-2201', description: 'MASLO 82% 250G', packSpec: '10 x 250 g', ingredientId: 'butter' },
  { id: 'p4', supplierId: 's1', code: 'BF-9999', description: 'OMACKA DEMI GLACE', packSpec: '1 kg' },
];

const INGREDIENTS: Ingredient[] = [
  { id: 'butter', name: 'Butter', category: 'dairy', baseUnit: 'g', allergens: UNREVIEWED, provenance: { kind: 'seed' } },
  { id: 'chicken', name: 'Chicken thigh, bone-in', category: 'meat', baseUnit: 'g', allergens: UNREVIEWED, provenance: { kind: 'seed' } },
];

describe('The suite does not reach the network');
ok(!hasKey(), 'no API key is visible to the ingest layer');
ok(describeBrain().startsWith('deterministic'), 'so it reports the deterministic reader');
if (HAD_KEY) console.log('  \x1b[2m(a key was present in the environment and was removed for this run)\x1b[0m');

describe('Normalising a supplier description');
equal(normaliseDescription('KURACIE STEHNÁ S KOSŤOU CHLAD.'), 'KURACIE STEHNA S KOSTOU CHLAD',
  'accents and punctuation are folded away');
equal(normaliseDescription('  maslo   82%  250g '), 'MASLO 82 250G', 'whitespace and symbols collapse');

describe('Matching the same product written two ways');
{
  // The real case: the same butcher's line, differently abbreviated.
  const score = describeSimilarity('KURACIE STEHNÁ S KOSŤOU CHLAD.', 'KURACIE STEHNA S KOSTOU, CHLADENE');
  ok(score > 0.8, `two spellings of one product score highly (${score.toFixed(2)})`);
  const unrelated = describeSimilarity('KURACIE STEHNA S KOSTOU', 'MASLO 82% 250G');
  ok(unrelated < 0.2, `unrelated products score low (${unrelated.toFixed(2)})`);
  // Declension must not split a product history in two.
  ok(describeSimilarity('ZEMIAKY KONZUMNE', 'ZEMIAKOV KONZUMNYCH') > 0.5,
    'Slovak declension still matches through the shared-stem rule');
}

describe('Article code beats everything, and does not cross suppliers');
{
  const byCode = matchProduct({ supplierId: 's1', description: 'ANYTHING AT ALL', code: 'BF-2201' }, PRODUCTS);
  equal(byCode[0]?.basis, 'supplier_code', "the supplier's own code matches regardless of description");
  equal(byCode[0]?.score, 1, 'at full confidence');
  ok(isAutoLinkable(byCode[0]!), 'and that alone is auto-linkable');

  // The same code string from a different supplier is a different product.
  const crossSupplier = matchProduct({ supplierId: 's2', description: 'KURACIE STEHNA S KOSTOU CHLADENE' }, PRODUCTS);
  ok(!crossSupplier.some((m) => m.productId === 'p2'), 'a match never crosses supplier boundaries');

  const exact = matchProduct({ supplierId: 's1', description: 'maslo 82% 250g' }, PRODUCTS);
  equal(exact[0]?.basis, 'exact_description', 'an identical description once folded is the next best basis');
  ok(!isAutoLinkable(exact[0]!), 'but even an exact description match still asks a human');

  // Note that 'KURACIE STEHNA S KOSTOU, CHLADENE' would normalise to exactly
  // p2's description, so this uses a genuinely different wording instead.
  const fuzzy = matchProduct({ supplierId: 's1', description: 'STEHNA KURACIE S KOSTOU MRAZENE 5KG' }, PRODUCTS);
  equal(fuzzy[0]?.basis, 'token_overlap', 'word overlap is the weakest basis');
  equal(fuzzy[0]?.productId, 'p2', 'and still finds the right product');
  ok(!isAutoLinkable(fuzzy[0]!), 'and is never applied without asking');

  const unlinked = matchProduct({ supplierId: 's1', description: 'OMACKA DEMI GLACE', code: 'BF-9999' }, PRODUCTS);
  ok(!isAutoLinkable(unlinked[0]!), 'a code match on a product with no ingredient link is still not auto-linkable');

  equal(matchProduct({ supplierId: 's9', description: 'MASLO 82% 250G' }, PRODUCTS).length, 0,
    'an unknown supplier matches nothing');
}

describe('Suggesting an ingredient for a brand-new product');
{
  const s = suggestIngredient('KURACIE STEHNA S KOSTOU', INGREDIENTS);
  ok(s.length >= 0, 'suggestions are returned without error');
  const butter = suggestIngredient('Butter', INGREDIENTS);
  equal(butter[0]?.ingredientId, 'butter', 'an obvious name match is suggested first');
}

describe('Recovering the quantity from a line that states its own arithmetic');
equal(inferPackQuantity([6, 29.15], 174.90), 6, '6 x 29.15 = 174.90 recovers a quantity of 6');
equal(inferPackQuantity([2, 44.05], 88.10), 2, 'and 2 x 44.05 = 88.10 recovers 2');
equal(inferPackQuantity([1, 12.62], 12.62), 1, 'a quantity of one is found');
equal(inferPackQuantity([12.62], 12.62), 1, 'a lone unit price equal to the total means one');
equal(inferPackQuantity([7, 3.3], 100), null, 'nothing that multiplies to the total returns null, not a guess');
equal(inferPackQuantity([], 100), null, 'no numbers returns null');
equal(inferPackQuantity([5, 20], 0), null, 'a zero total returns null');

describe('An invoice is checked against the total printed on it');
{
  const line = (net: number): DraftLine => ({
    line: 1, rawDescription: 'x', packQty: 1, lineNet: eur(net), isCredit: false,
    confidence: 1, productMatches: [], ingredientSuggestions: [], flags: [],
  });
  ok(reconcile([line(10), line(20)], eur(30)).ok, 'lines summing to the stated total reconcile');
  ok(reconcile([line(10), line(20)], eur(30.01)).ok, 'a cent of document rounding is tolerated');
  const bad = reconcile([line(10), line(20)], eur(50));
  ok(!bad.ok, 'a real discrepancy does not reconcile');
  ok(!bad.ok && bad.difference === eur(-20), 'and the difference is reported');
  const none = reconcile([line(10)], undefined);
  ok(!none.ok, 'an invoice with no stated total cannot be checked, and says so rather than passing');
}

describe('Reading the real Slovak invoice fixture');
{
  const text = readFileSync('fixtures/invoices/bidfood-2026-11-24.txt', 'utf8');
  const draft = readInvoiceByPattern(text, {
    text, supplierId: 'sup-bidfood',
    products: [], ingredients: [],
  });
  equal(draft.lines.length, 8, 'all eight lines are read, including the credit note');
  equal(draft.invoiceNumber, 'BF-2026-11241', 'the invoice number is picked up');
  equal(draft.date, '2026-11-24', 'and the date, from Slovak dd.mm.yyyy');
  equal(toEur(draft.statedTotalNet!), 568.69, 'the stated net total is read, not the gross');
  ok(draft.reconciliation.ok, 'and the lines reconcile against it');

  const quantities = draft.lines.map((l) => l.packQty);
  equal(quantities, [6, 2, 1, 2, 4, 1, 2, 1], 'every quantity is recovered from the arithmetic');

  const credit = draft.lines[7]!;
  ok(credit.isCredit, 'the Slovak "DOBROPIS" line is recognised as a credit');
  ok(credit.lineNet < 0, 'and carries a negative amount');

  ok(draft.lines.every((l) => l.code !== undefined), 'each line keeps the supplier article code');
  equal(draft.lines[0]!.code, 'BF-2201', 'read correctly');
  ok(draft.lines.every((l) => l.confidence < 0.8),
    'the pattern reader never claims enough confidence to post unattended');
  ok(draft.lines.every((l) => l.flags.some((f) => f.includes('pattern matching'))),
    'and every line says it was read by patterns rather than by Claude');
}

async function asyncTests(): Promise<void> {
describe('Without a key, readInvoice falls back rather than failing');
{
  const draft = await readInvoice({
    text: readFileSync('fixtures/invoices/bidfood-2026-11-24.txt', 'utf8'),
    supplierId: 'sup-bidfood', products: PRODUCTS, ingredients: INGREDIENTS,
  });
  equal(draft.readBy, 'pattern', 'it reports which reader produced the draft');

  let threw: unknown = null;
  try {
    await readInvoice({ supplierId: 's', products: [], ingredients: [] });
  } catch (e) { threw = e; }
  ok(threw instanceof NoKeyError, 'an image with no key and no text raises NoKeyError rather than guessing');

  let recipeThrew: unknown = null;
  try { await draftRecipe('Schnitzel', '', INGREDIENTS); } catch (e) { recipeThrew = e; }
  ok(recipeThrew instanceof NoKeyError, 'recipe drafting has no deterministic fallback and says so');
}

describe('A drafted recipe is storable but never confirmed');
{
  const recipe = draftToRecipe(
    {
      name: 'Test dish',
      components: [{ ingredientId: 'butter', ingredientName: 'Butter', quantity: 20, unit: 'g', rationale: 'to finish', confidence: 0.8 }],
      missingIngredients: [], notes: [], model: 'claude-opus-5',
    },
    'dish-test',
  );
  equal(recipe.confirmedAt, undefined, 'confirmedAt is absent, so it cannot declare allergens');
  equal(recipe.provenance.kind, 'ai_draft', 'and the provenance records that a model wrote it');
  equal(recipe.components[0]!.note, 'to finish', "the model's reasoning is kept for the chef to check");
}
}

asyncTests().then(
  () => report('ingest'),
  (error: unknown) => { console.error(error); process.exit(1); },
);
