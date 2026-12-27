# Venture plan: LTL freight tools site

Goal: $100/month passive income within 3 months, $150/month within 6-12, with
near-zero ongoing work from the owner.

## The pick

A free toolkit for US LTL (less-than-truckload) freight shippers: freight class
/ density calculator, chargeable & dimensional weight, pallet and container
load planning, transit-time estimates, plus reference pages explaining the
post-2025 classification system.

## Why this one (measured, not guessed)

Keyword data pulled from Ahrefs on 2026-12-26, United States:

| Keyword | Volume/mo | Difficulty | CPC |
|---|---|---|---|
| ltl freight | 12,000 | 9 | $2.50 |
| freight class calculator | 11,000 | 12 | $1.90 |
| nmfc code lookup | 3,300 | 2 | $4.00 |
| freight class | 2,000 | 10 | $3.50 |
| ltl freight quote | 1,600 | 7 | $10.00 |
| freight calculator | 1,300 | 22 | $2.00 |
| freight density calculator | 900 | 11 | $3.50 |
| pallet calculator | 900 | 7 | $2.50 |
| ltl freight rates | 350 | 10 | $8.00 |
| ltl freight brokers | 250 | 1 | $7.00 |

90 keywords came back at difficulty <= 25 and volume >= 150, totalling roughly
75,000 US searches a month. The whole cluster is soft.

**Who currently ranks for "freight class calculator":**

| # | Site | Domain rating | Backlinks to page |
|---|---|---|---|
| 1 | freightclasscalc.com | 30 | 80 |
| 2 | fedexfreight.com | 60 | 126 |
| 3 | estes-express.com | 69 | 118 |
| 4 | streamlogistics.com | 19 | **2** |
| 10 | taylorlogistics.com | 26 | **0** |

A one-purpose micro-site at domain rating 30 outranks FedEx Freight. Pages with
0-2 backlinks sit in the top 10. This is a beatable SERP.

**The timing wedge.** NMFTA Docket 2025-1 replaced the old scale with a 13-step
density scale, effective 19 July 2025, moving 2,000+ commodities to fully
density-based classification. Dockets 2026-1 and 2026-2 continued the change.
Most pages ranking today still describe the pre-2025 system. A site that
implements the current scale correctly, dates it, and keeps it current has a
real quality edge over every incumbent.

**Why the carriers are weak here.** Every top result is a carrier or 3PL
marketing page whose purpose is to make you request a quote. None of them
serves the shipper a complete, accurate, fast tool. That is the gap.

## Monetization, in order of arrival

1. **Display ads** (AdSense, then Ezoic once traffic allows). In-niche CPC is
   $2-10, so expect roughly $10-18 per 1,000 pageviews. 5,000 visits/mo is
   about $40-90; 10,000 is about $80-180.
2. **Pro tier**, $19-29/mo: bulk CSV classification and an API for small 3PLs
   and e-commerce shippers who classify dozens of SKUs. Three to five
   customers alone clears $100/mo. This is the fastest route to the target and
   does not depend on ad traffic volume.
3. **Referral/affiliate** to freight marketplaces and TMS vendors, added once
   there is traffic to negotiate with.

## Hard constraints to respect

- **Do not republish the NMFC database.** NMFC item numbers and commodity
  descriptions are NMFTA's licensed publication. The site computes class from
  density (a factual scale, attributed) and links to ClassIT as the
  authoritative source. Every result is labelled an estimate.
- Carrier tariffs differ. Never state a class as binding.

## Honest odds

- $100/month by day 90: roughly 25-35%. A new domain is usually suppressed in
  search for the first 3-6 months, and that is the binding constraint.
- $100-150/month by day 180: roughly 65-75%.
- The Pro tier is what can beat the 90-day clock, because it needs 3-5
  customers rather than 10,000 visitors.

## What the owner has to do (one time, ~1 hour total)

Buy a domain; create Cloudflare, AdSense and Stripe accounts in their own name.
Identity-verified accounts cannot be created by an agent. AdSense address
verification arrives by post and can take 2-4 weeks, so it goes first.

Running cost: about $12/year for the domain, $0 hosting on free tiers.

---

## Revised monetization, 26 December 2026

The original plan led with display ads and treated the paid tier as later
upside. Two findings reverse that order.

**Ezoic is no longer available to a new site.** Sites added after
19 February 2026 need roughly 250,000 monthly users to join directly; smaller
publishers are routed to its Incubator. Mediavine needs 50,000 sessions. That
leaves AdSense as the only realistic network for a site of this age, at a
typical $3–12 RPM rather than the $10–25 an Ezoic-class network pays.

**So the ad path needs traffic we will not have by March.** At $8 RPM, $100 a
month is about 12,500 monthly pageviews. For a site that is not yet indexed,
that is not a three-month outcome. Stating it plainly now is better than
discovering it at the deadline.

**The paid tier needs roughly a tenth of that.** $100/month is four customers
at $25. A site drawing 1,000–2,000 monthly visitors with a 0.3–0.5% conversion
to a paid plan reaches four customers; the same traffic earns $8–16 in ads.
The paid tier is therefore the primary route to the target, not the upside.

### What that changes

- The free tools are the funnel, not the product. The bulk CSV classifier is
  the demonstration; the paid tier is API access, larger batches and a saved
  SKU library.
- Ads stay, because they cost nothing to run once approved and they compound
  with the content. They are no longer the plan.
- Lead generation is worth testing: brokers reportedly pay $150–500 for a
  booked shipper appointment, and affiliate programmes in adjacent freight
  services advertise around $25 per lead. Four qualified leads a month would
  match the target. This needs a partner, so it needs the owner.

### What is still blocked on the owner

1. **Enabling GitHub Pages** — one dropdown. Nothing is indexed until then,
   and every path above depends on traffic.
2. **A reachable contact address** for the site. `contact@example.com` is a
   placeholder; ad networks require a real one, and a paid tier needs somewhere
   for customers to write.
3. **Stripe**, when the paid tier is ready. Identity-verified, as all payment
   processing is.

### Honest odds, revised

Ads alone to $100/month by late March 2027: low, perhaps 10%. Paid tier plus
ads: materially better, but it depends on the site being live within days
rather than weeks, because indexing is the long pole and nothing else starts
until it does.

## Status and the critical path, 27 December 2026

The site is live at <https://zazzyguy8-ai.github.io/automation-studio-/>: 56
pages, 121 unit tests, 69 browser assertions run against production rather than
a preview, 2,817 internal links checked on every build.

**A product now exists.** An Excel and Google Sheets workbook, the *LTL Freight
Class Toolkit*, at $19 one-time. 250 classification rows, inches or
centimetres, pounds or kilograms, a warning on any row whose density sits
within 5% of a band edge, and the thirteen bands as an editable lookup table.

It is generated rather than hand-built: `scripts/export-scale.mjs` emits the
same `DENSITY_SCALE` the site and the unit tests use, and
`scripts/build-workbook.py` reads that, so the workbook cannot drift from the
calculator. It is also verified rather than assumed — the generator writes
formulas without evaluating them, so two test scripts fill real rows,
recalculate the real file in a spreadsheet engine and read the answers back: 33
values across both unit systems, then a sweep of 59 densities covering all
thirteen bands, every boundary and a thousandth either side of each, every one
compared against `bandForDensity`.

The `.xlsx` is gitignored in both `.gitignore` files. **This repository is
public**, so committing the product would hand it to anyone who clones.
Rebuild with `npm run workbook`; verify with `npm run workbook-test`.

### Why a product rather than only ads

$100/month from AdSense at a $3–12 RPM needs roughly 12,500 monthly pageviews.
Five sales of a $19 workbook need about a tenth of that traffic, and *"freight
class calculator excel"* is a query people type. Ads stay in the plan; they are
no longer the thing the target depends on.

### What is blocked on the owner, and nothing else

Everything buildable has been built. These four need a verified human identity
and cannot be delegated:

1. **A checkout.** Gumroad or Lemon Squeezy, one signup, no monthly fee. Then
   set `PRODUCT.buyUrl` in `apps/freight-tools/src/site.js` to the product
   link. Until it is set, `/excel-toolkit/` renders as a plain notice and sets
   `noindex`, rather than sending a searcher to a dead button.
2. **A contact email for the site.** `contact@example.com` is a placeholder.
   It must not be the owner's personal address: that address would be
   published on a public website and scraped within days.
3. **Submit the sitemap** in Search Console. One click. The old ping endpoint
   was retired in 2023, so this cannot be automated from a session.
4. **AdSense**, once there is traffic worth showing ads against.

### Honest expectation, restated

Google sandboxes new domains, and this one is a project sub-path on
`github.io` with no backlinks. Traffic in January and February will be close to
nothing regardless of how good the pages are; March is the first month where
long-tail rankings could plausibly produce sales. $100/month by late March is
possible but not likely on this path alone — the content and the product are
the parts that can be built without the owner, and both now exist.
