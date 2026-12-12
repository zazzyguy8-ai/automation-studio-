# Architecture

Notes on the parts where the reasoning is not obvious from reading the code.
For what the product is and why, see `../README.md`.

## Dependency direction

```
domain/  ──▶  catalog/  ──▶  costing/  ──▶  analysis/  ──▶  app/
                               │
                      ingest/ ─┘        store/ ──▶ lib/workspace ──▶ app/
```

`src/domain` depends on nothing. `src/app` contains no arithmetic. Everything a
page displays comes from a function a CLI also calls, so the dashboard and the
terminal cannot disagree about the same month.

## Money

Integer micro-euros, `1 EUR = 1_000_000 µEUR`, in `src/domain/money.ts`.

Floating point is wrong here in a way that is hard to see. A case price is
divided to a per-gram price, multiplied by a plated weight, divided by a yield
factor, summed across a four-level recipe tree, multiplied by portions sold and
compared against a target. Cents are too coarse for the middle of that chain —
butter is about EUR 0.0116 per gram — and binary floats accumulate drift that
shows up as a dish whose components do not sum to its total.

`divide()` throws on a zero divisor rather than returning `Infinity`.
`percentOf()` returns `null` on a zero base rather than `NaN`, because a null
is rendered as "—" and a `NaN` is rendered as a number that is not one.
`formatUnitPrice()` switches to five decimals below EUR 0.10: two decimals make
every spice and every herb cost "EUR 0.01" per gram.

## Units

Three base units — `g`, `ml`, `ea` — and a refusal type.

```ts
convert(qty, to, ctx): { ok: true; quantity: Quantity }
                     | { ok: false; reason: string; needs: 'density' | 'unit_weight' }
```

Mass↔volume needs a density. Count↔mass needs a unit weight. Neither is ever
assumed. The alternative — guessing that 1 ml of oil is 1 g — silently misprices
every dish using that ingredient by about 8%, and nothing anywhere in the system
would look wrong.

**Central European units are first-class.** `dkg` is 10 g, the Slovak, Czech and
Austrian dekagram, and reading it as a decagram-shaped typo for `kg` or `g` is a
10× error on a unit that appears on real invoices. `dl` is 100 ml. `ks`, `stk`
and `szt` are counts. `parseNumber()` handles `1.234,56`, `1,234.56`, `2,5` and
`1.500` — the last being fifteen hundred, not one and a half.

Pack specs are parsed to a discriminated union, not to a nullable number:

```ts
parsePack('10 x 250 g')  // → { ok: true, packs: 10, perPack: 250 g, total: 2500 g }
parsePack('karton')      // → { ok: false, reason: '"karton" is 1 karton with no
                         //      stated content', needs: 'weight' }
```

Both of those appear in the demo data, because both appear on real invoices.

### Where units get mixed, and how that is prevented

This is the failure mode the project exists to prevent, and it occurred twice
during development. Both times the symptom was a plausible number, not a crash.

The first: the seed divided a gram requirement by a pack size expressed in `ea`,
producing about 1,180 bunches of parsley a week and EUR 5,289 a year of
"exposure" on a garnish.

The second: a `PricePoint` carried the *pack's* unit, so parsley bought in
bunches was summed into a stock figure in grams. The variance report read the
dish as 92% under-used and the month's total variance netted to EUR 0.63
instead of EUR 138.09 — a figure that looked, if anything, reassuring.

The fix for the second is structural: `extractPricePoints()` takes the
ingredient map and restates every purchase in the *ingredient's* base unit
before the point exists. A conversion it cannot prove produces a named gap, not
a number. Nothing downstream can mix units because nothing downstream ever sees
the pack's unit.

`perIngredientUnit()` remains for quotes that arrive from elsewhere, and
returns `null` rather than a guess.

## Costing

`costRecipe()` in `src/costing/rollup.ts` walks the tree with memoisation and
cycle detection, returning a `CostResult` that carries four lists:

- `lines` — the tree, each node with as-used and as-purchased quantities
- `problems` — a discriminated union of reasons a component has no cost
- `assumptions` — things taken on trust, each with the reason and its age
- `allergens` / `unconfirmedRecipes` — collected during the same walk

### Yields

Recipe quantities are **as used** — what goes on the plate. Cost is charged on
**as purchased**:

```
asPurchased = asUsed / yieldFactor
```

200 g of chicken thigh at a 68% yield means buying 294 g. Costing the plated
weight instead is how a food cost comes out a third too low, and it is the
single most common error in hand-built spreadsheets. An ingredient with no
yield on file is costed at 1.0 and *recorded as an assumption*, so the dish
page can say so rather than implying the number is complete.

### Sub-recipes

A prep is costed as a whole batch, then the parent is charged the fraction it
consumes. A `CostLine` for a sub-recipe therefore carries `batch: { yield,
cost }` alongside `children`: without it a drill-down shows 500 g of butter
inside a EUR 2.53 plate, which is both alarming and wrong.

`batchShare()` refuses when the parent asks for a unit the batch is not
measured in and no conversion is provable, rather than assuming 1 ml = 1 g.

### Assumptions are deduplicated

Salt appears in four sub-recipes of one dish. Reporting "no yield established
for salt" four times trains people to stop reading the list, so
`dedupeAssumptions()` keys on `kind:ingredientId`.

## Allergens

`src/domain/allergens.ts`. All 14 Annex II allergens with their numbers, Slovak
and English names, and permitted sub-sources (wheat/rye/barley/oats/spelt/kamut;
almond/hazelnut/walnut/cashew/pecan/brazil/pistachio/macadamia), because Annex II
requires the specific source — "contains wheat", not "contains gluten".

### The invariant

```ts
interface AllergenProfile {
  entries: AllergenEntry[];
  reviewed?: { by: string; at: string; source: string };
}
```

**An empty `entries` with no `reviewed` means nobody has looked.** It does not
mean the ingredient is free of allergens. This distinction is the whole safety
property: a vegetable stock cube carries celery and wheat more often than not,
and an unreviewed one that reads as "contains nothing" is how someone gets hurt.

`deriveAllergens()` returns `complete: false` while any contributing ingredient
is unreviewed, and `menuDeclaration()` then returns a refusal naming the
blocking ingredients instead of a line. There is no force flag.

`suitableFor(derived, allergen)` returns three answers, not two: `'yes'`,
`'no'`, and **`'unsafe_to_say'`**. A waiter asked "is this gluten free?" needs
the third one to exist.

### Confirmed and trace sources are separate pools

Walnuts that a supplier packs on a line also handling hazelnuts *contain*
walnut and *may contain* hazelnut. Both are Annex II number 8. An earlier
version pooled the sub-sources and printed
`Obsahuje: orechy (lieskové orechy, vlašské orechy)` — telling a
hazelnut-allergic guest the dish definitely contained hazelnut, which no
supplier had said. `sources` and `traceSources` are now separate, and an
allergen can legitimately appear in both the contains line and the traces line
with different sources named in each.

### Drafts cannot declare

`Recipe.confirmedAt` is absent on anything a model produced. `costRecipe()`
collects unconfirmed recipes in the tree, `deriveAllergens()` carries them, and
`menuDeclaration()` refuses. A drafted recipe is a proposal about what is in a
dish; it can be costed, because a chef wants the number before deciding whether
to correct the draft, and it is not a basis for telling someone with a nut
allergy that they can eat something.

## Price history

`PriceBook` indexes points by ingredient. `detectPriceMoves()` reports a move
only when all of these hold:

- at least **3 observations** — two points are an anecdote
- the change exceeds **4%**
- annualised exposure exceeds **EUR 50/year**

The baseline is the **median of the earlier window**, not its first price.
Produce bounces around a stable mean; a first-price baseline reports every
seasonal wobble as a trend and the alerts get ignored within a fortnight.

Everything is ranked by **annualised euro exposure at the volume actually
purchased**, never by percentage. A 30% rise on something ordered twice a year
is noise; 6% on the main protein is the rent. The CLI and the page both refuse
to print a percentage without the money beside it.

`detectSupplierSpread()` compares the same ingredient across suppliers and
guards on `baseUnit` equality before comparing — and frames the result as a
question, since delivery days, minimum orders and quality are not in the data.

## Variance

```
theoretical = what the recipes say the sold dishes consumed
actual      = opening + purchases − closing
variance    = actual − theoretical
```

Valued in euros at the current price, ranked by money. The output is euros on
purpose: "14.2 kg more chicken than the recipes say" gets a shrug; "EUR 186 of
chicken left without being sold" starts a conversation.

`readVariance()` gives category-aware advice — proteins get portioning and
trim-yield checks, dairy and oils get the unrecorded-use conversation, produce
gets spoilage — and explicitly demotes large percentages on trivial money:
black pepper 86% over is EUR 4.32 and says so. A negative variance is never
reported as a saving; it means a count or a delivery is wrong.

## Ingest

`src/ingest/anthropic.ts` wraps the SDK with forced tool use, a JSON Schema,
and zod validation of what comes back — schema compliance from the API is not
the same as the values being sane. It distinguishes a `max_tokens` truncation
from a schema failure, because the remedies differ.

`readInvoice()` prompts for verbatim descriptions, net rather than gross, and
credits as negative, and forbids inventing a number that is not on the page.
Then **the arithmetic is the check**: `reconcile()` sums the extracted lines
against the document's *own stated net total*. A document with no stated total
is `ok: false` — unverifiable, not assumed correct.

That check earns its place. It caught `parseNumber()` silently rejecting minus
signs, which dropped every credit-note line: the reconciliation difference was
exactly the missing EUR 29.15.

`inferPackQuantity()` resolves the quantity/unit-price column ambiguity using
the line's own arithmetic — find the `q` where `q × unitPrice = lineTotal` —
rather than trusting column order, which differs by supplier.

Without an API key the pattern reader runs instead and the CLI says which one
produced the result.

### Matching

`describeSimilarity()` pairs tokens one-to-one, exact matches first, then
shared stems of five or more characters at 0.75 weight, divided by the larger
token count. Slovak declension means the same product is `ZEMIAKY KONZUMNÉ` on
one invoice and `ZEMIAKOV KONZUMNÝCH` on the next; a Jaccard overlap scores that
0.3 and the stem pairing scores it 1.0.

`isAutoLinkable()` returns true for **exactly one** case: a supplier-code match
on a product already linked to an ingredient. Everything else is a proposal for
a human, because a wrong link is a wrong price on every dish using that
ingredient, applied retroactively, with nothing on any screen looking unusual.

## Demo data

`scripts/seed.ts` does not hand-write numbers. It derives purchase volumes from
`explodeUsage()` over the sales mix, converts each requirement into the pack's
unit before dividing, rounds pack counts up, and solves closing stock from

```
closing = opening + purchased − theoretical × (1 + designed_variance)
```

which is the identity the variance report inverts. If closing stock would go
negative — too few days of cover for the period's usage — **the seed exits
non-zero** rather than writing a dataset whose variance report is a lie. That
guard has fired twice and both times the underlying arithmetic was wrong.

`DESIGNED_VARIANCE` sets known per-ingredient variances so the variance report
can be checked against an intended answer: pork loin +9.4%, butter +12.8%,
parsley +21%, black pepper +86% (large percentage, trivial money), potatoes
−2.8%. The end-to-end suite asserts the report recovers them.

Three invoice lines are deliberately unreadable — a `karton` with no stated
content, an unlinked demi-glace concentrate, a bare `5` with no unit — because
a demo where everything resolves teaches nothing about how the system behaves
when something does not.

## Testing

Six suites, 435 assertions, run with `tsx` against a tiny harness in
`src/lib/expect.ts`. No framework: the suites are programs that exit non-zero.

`scripts/test-e2e.ts` runs the full seeded dataset through every analysis and
asserts on the actual figures. That is deliberate. The unit bugs in this domain
do not throw — they produce a plausible wrong number — so the only test that
catches them is one that knows what the number should be.

## Writes

`src/store/mutate.ts` is the only module that changes anything. Every analysis
is read-only; this exists because reports are worthless to a restaurant that
cannot answer them, and before it the only way to resolve an item on *Needs a
person* was to edit a TypeScript fixture.

Three rules hold across all six operations:

1. **Every change carries provenance.** Who decided, when, on what evidence.
   An allergen review with no cited source is refused — the point of a review
   is that somebody looked at something.
2. **Validation lives in the store, not the form.** `setPackSpec` runs the new
   text through the same `parsePack` the engine uses and rejects it there, so
   a spec that will not read never becomes a fresh gap. The CLI, the importer
   and the web forms cannot drift apart on what is allowed.
3. **Nothing is mutated in place.** Each operation returns a new `Dataset`, so
   a rejected change leaves the file untouched. There is a test for exactly
   that.

The refusals are written to be read by a chef and shown verbatim in the UI. A
yield of 8% is refused as a probable unit mix-up rather than as "invalid
input", because 8% is what you get dividing grams by kilograms and the person
needs to know that is what probably happened.

### Why a success redirects

Server actions return their result to the form, which works for a refusal: the
form is still on screen next to the field that was wrong. It does not work for
a success, because the queue re-renders without the item that was just
resolved — taking the form, and its confirmation, with it. The item appears to
vanish silently.

So a success redirects back to the originating page with the summary as a
flash message. The redirect happens outside the `try`, because `redirect`
signals by throwing and catching it there would swallow the navigation.

## Onboarding

`scripts/new-restaurant.ts` writes an empty dataset and a worksheet;
`src/ingest/worksheet.ts` reads the worksheet back.

The format is pipe-separated text because a chef will fill that in and will
not fill in JSON, and because a model can draft it from a photographed menu
for a human to correct. Indentation marks a component; a component naming a
recipe defined earlier becomes a sub-recipe reference.

Two properties matter more than the format:

**Every problem is reported at once, with line numbers.** A person fixing a
worksheet wants one list, not twenty runs that each reveal the next typo.

**Nothing is written unless the whole file parses.** A half-imported catalogue
is worse than none: the costing would run, produce numbers, and be missing
exactly the recipes whose lines had a typo — and nothing on screen would say
so.

An imported ingredient is `UNREVIEWED`, never allergen-free. A worksheet says
what an ingredient *is*; it does not say what a supplier declares is in it.
A brand new restaurant can therefore declare nothing until somebody reviews
something, and `scripts/import.ts` says that out loud rather than letting it
be discovered.

## Print

`/print/allergens` and `/print/dishes` are the handover: A4, bilingual
Slovak/English, sized in points so the screen matches the paper.

The allergen sheet shows only what can be stated. A dish with an unverified
ingredient goes in a separate bordered block saying it cannot be declared and
naming what blocks it, rather than being quietly left off a page where nobody
would notice it was missing — which is the failure mode that makes a printed
allergen list dangerous rather than merely incomplete.
