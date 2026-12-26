# FreightClass tools

A free LTL freight calculator site: freight class, density, chargeable weight
and linear feet, built on the NMFTA standard density schedule in force since
19 July 2025.

Static Astro site. Every calculator runs in the browser, so there is no server
to pay for and nothing a visitor types leaves their machine.

## Commands

```bash
npm install
npm test        # 53 assertions over the calculation library
npm run build   # static output into dist/
npm run preview # serve dist/ locally on :4321
```

`npm test` is the one that matters. The density scale is the product; the tests
assert every band boundary, that the scale has no gaps, and that bands are
lower-bound inclusive (exactly 15.0 pcf is class 70, not 85 — the single
commonest way a freight class calculator is wrong).

## Where the numbers come from

`src/lib/freight.ts` holds the scale and the arithmetic, with the source and
effective date in the file header. The browser gets the scale serialized from
that same module, so the page and the test suite cannot drift apart.

The site deliberately does **not** reproduce the NMFC. Item numbers and
commodity descriptions are NMFTA's licensed publication. Only the density
arithmetic is implemented, and every result is labelled an estimate.

## Going live

Everything that changes on launch is in `src/site.js`:

| Field | What to set |
|---|---|
| `url` | the real domain, once registered. Re-points canonicals, sitemap and robots.txt |
| `name`, `shortName` | brand, if the domain differs from the placeholder |
| `operator` | legal entity, country and a reachable email — ad networks require this |
| `adsense.client` | `ca-pub-…` once approved. Empty emits no ad script at all |
| `analytics.domain` | optional, cookie-free analytics |

The brand string in `src/layouts/Base.astro` (the header wordmark) is the only
other place the placeholder name appears.

### Cloudflare Pages

Connect the repository and set:

- Build command: `npm run build`
- Output directory: `dist`
- Root directory: `apps/freight-tools`

Free tier is sufficient: the whole site is static files.

## Deliberate constraints

- No framework ships to the browser. The calculators are plain DOM, because a
  lot of this traffic is a phone on warehouse wifi.
- No quote form, no signup, no gate. The incumbent pages ranking for these
  terms all exist to capture a lead; not doing that is the differentiator.
- Band-edge warnings are the feature nobody else has: a shipment within 5% of a
  band boundary is the one that comes back as a reclassification charge.
