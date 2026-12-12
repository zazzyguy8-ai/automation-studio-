# Mise

**What the food actually costs.**

Costing, margin, price-watch and EU allergen declarations for independent
restaurants — the two-to-six-site operators that the existing inventory
platforms price out and over-build for.

```bash
npm install
npm run seed      # build the demo restaurant: 16 weeks of invoices and sales
npm test          # 503 assertions
npm run dev       # http://localhost:3100
```

For a real restaurant instead of the demo:

```bash
npm run new -- --name "Bistro Example"   # empty dataset + a worksheet to fill in
npm run import worksheet.txt             # load its ingredients and recipes
npm run ingest <invoice file>            # prices, from supplier invoices
```

No API key is needed for any of the above. One is needed only for the AI
ingest (`npm run ingest`), which falls back to a deterministic pattern reader
without it.

---

## Why this exists

A restaurant's gross margin is decided by a few hundred small facts: what each
ingredient costs this week, how much of it goes on each plate, how much is lost
to trim, and how often each dish sells. Every one of those facts is knowable.
Almost no independent restaurant knows them, because keeping them current is
unpaid data entry that goes stale the week a supplier reprices.

So the P&L arrives three weeks late with one blended food-cost percentage, and
it cannot answer the question that matters: **which dish lost me money this
month, and why.**

Two things make that tractable now:

1. **The same recipe data produces the legally required allergen declaration.**
   Under Regulation (EU) 1169/2011 Article 44, allergen information for
   non-prepacked food is mandatory. Most kitchens maintain it in a folder that
   drifts from the kitchen the week somebody changes a sauce. Derive it from
   the costing tree instead and the recipe data stops being overhead — it is
   the thing you already have to keep right.

2. **A model can draft; a chef can correct.** The barrier was never the
   analysis, it was the setup: typing in forty recipes and six hundred
   supplier products. Correcting a draft is an order of magnitude cheaper than
   authoring one.

## What it does

| | |
|---|---|
| **Dish costing** | Nested sub-recipes, batch yields, trim yields, per-portion cost traced to the invoice line that set each price |
| **Menu margin** | Kasavana–Smith classification against contribution and popularity, VAT handled correctly, a price for a target food cost |
| **Usage variance** | `opening + purchases − closing` against what the recipes say should have been used, valued in euros and ranked by money |
| **Price watch** | Creep detection against a median baseline, ranked by annualised exposure, joined to the dishes that carry it |
| **Allergens** | All 14 Annex II allergens derived through the recipe tree, with the specific source named, and the declaration withheld when anything is unverified |
| **Invoice ingest** | Claude reads a scanned invoice into structured lines, reconciled against the document's own stated total |

Each is a CLI (`npm run cost`, `margin`, `variance`, `prices`, `allergens`,
`ingest`) and a page in the web UI. The web layer does no analysis of its own —
it renders what the CLI prints, from the same functions, so the two can never
tell an operator different things about the same month.

**Everything the reports ask for can be answered in the app.** *Needs a person*
is a work queue, not a list of complaints: each item opens the form that closes
it — review an ingredient's allergens, sign off a recipe, link a supplier
product, state what is in a pack, record a weighed yield, change a menu price.
Every change is validated by the same rules the engine enforces and recorded
with the name of whoever made it and what they read.

## The rules this codebase enforces

The parent repo's honesty rules, applied to a domain where a wrong number is
expensive rather than merely embarrassing.

**Silence is not absence.** An ingredient nobody has checked against a supplier
specification is *unknown*, never "free from". One unverified ingredient
withholds the whole dish's allergen declaration, and `menuDeclaration()`
returns a refusal naming what blocks it. There is no override.

**An AI draft cannot print an allergen line.** A drafted recipe can be costed —
a chef wants to see the number before deciding whether the draft is worth
correcting — but `confirmedAt` is deliberately absent until a human signs it
off, and until then the dish is not declarable.

**Never guess a unit.** `convert()` refuses mass↔volume without a density and
count↔mass without a unit weight, returning `{ ok: false, needs: 'density' }`
rather than a number. A wrong pack size silently repricing every recipe that
uses an ingredient is the worst failure this system can have.

**Never mix units in a sum.** Every price point is restated in the
*ingredient's* base unit at extraction, not the pack's. Parsley is bought in
bunches and cooked in grams; a point that kept the bunch gets added to a gram
stock figure and the dish reads as 92% under-used, in euros, on a page a chef
acts on. Nothing throws. That bug was in this codebase twice and has a
regression test both times.

**Money is integer micro-euros.** 1 EUR = 1,000,000 µEUR. A case price divided
to a per-gram price, multiplied through a four-level recipe tree, summed over
2,000 portions, must not drift. Unit prices print to five decimals below
EUR 0.10, because butter at 0.0116/g and 0.0138/g are not the same number and
both print as "EUR 0.01".

**Every gap is named, never filled.** An unreadable pack size, an unlinked
product, a missing stock count — each becomes a row on *Needs a person* with
the reason and the invoice line, not an estimate. `isAutoLinkable()` returns
true only for an exact supplier-code match; fuzzy description matches are
always proposals.

**Say which number is missing.** A dish with an uncosted component is reported
as incompletely costed, never quietly understated. A price older than 45 days
is flagged as an assumption with its age.

## What is deliberately not here

- **No POS integration.** Sales arrive as a list of dish/quantity/price. Every
  POS in this market (Dotykačka, Storyous, eKasa) has a different, mostly
  undocumented export. That is integration work, not product design.
- **No stock app.** Mise reads two stocktakes. Counting is a clipboard job and
  pretending otherwise is how these products get abandoned.
- **No ordering, no supplier EDI, no labour scheduling, no reservations.**
- **No multi-site roll-up.** One restaurant, done properly.
- **No authentication, no database, no multi-tenancy.** The store is a JSON
  file. All three are straightforward and none teaches you anything about
  whether the costing is right — but see `docs/SELLING.md`: a shared ingredient
  and allergen library across restaurants is the one missing piece that changes
  the economics, and it needs all three first.

## Known limits

- **The Slovak allergen numbering is the common convention, not a cited legal
  instrument.** Annex II's order is from the Regulation; the practice of
  printing bare numbers on menus is a member-state convention I found widely
  used and could not verify against a primary Slovak source. Verify before
  anyone prints a menu from this. It is an operational tool, not legal advice.
- **Yields are per ingredient, not per cut or season.** A chicken's trim yield
  differs by supplier and by week. One number per ingredient is a large
  improvement on no number and is still an approximation.
- **Variance cannot tell you *why*.** It separates over-portioning from
  spoilage from theft only by inference from category, and says so.
- **The demo data is synthetic.** Generated from realistic Slovak wholesale
  prices with designed variance, so the numbers are plausible and internally
  consistent, but no real restaurant's figures are in here.
- **`detectPriceMoves` needs at least three observations** and ignores anything
  under 4% or under EUR 50/year of exposure. Low-volume ingredients are
  therefore invisible to it by design.

## Layout

```
src/domain/      money, units, allergens  — no dependency on anything else
src/catalog/     the data model
src/costing/     recipe rollup, price history, usage explosion
src/analysis/    menu engineering, usage variance
src/ingest/      Claude-backed invoice and recipe reading, worksheet import,
                 product matching
src/store/       JSON persistence, workspace assembly, the validated writes
src/app/         Next.js pages and server actions — presentation only
scripts/         CLIs, eight test suites, the seed, onboarding and import
fixtures/        the demo restaurant
```

- `docs/ARCHITECTURE.md` — the parts where the reasoning is not obvious from
  the code.
- `docs/SELLING.md` — what this is worth, what it can be sold as, what must be
  true before taking money, and why EUR 500 a month is the wrong price while
  EUR 500 once is the right one.

## Tests

```
npm test
```

503 assertions across eight suites, plus `tsc --noEmit` under `strict` with
`noUncheckedIndexedAccess`, run on every push by `.github/workflows/mise.yml`.
The end-to-end suite runs the full seeded dataset through every analysis and
asserts on the actual figures, which is what catches the unit bugs: they do not
throw, they produce a plausible wrong number.
