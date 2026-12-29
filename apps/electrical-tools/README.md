# VoltDrop Tools

Voltage drop, wire size and conduit fill calculators. Static Astro site, no
client framework, everything computed in the browser.

## Why a second site

Same machinery as `apps/freight-tools`, pointed at a different keyword
cluster. Measured on 2026-12-29 (Semrush, US): voltage drop calculator
18,100/mo at KD 28, conduit fill 12,100/mo at KD 27, wire size 5,400/mo at
KD 32 — about 35,600 searches a month across the three, every one of them
easier than the freight site's own head term on the same scale.

## Commands

```
npm install
npm test            # 23 unit tests on the calculation modules
npm run build
npm run check-links # every internal link resolves under the Pages sub-path
npm run browser-check # 58 assertions driving the real pages in Chromium
npm run verify      # all of the above
```

## The legal line

The same line the freight site draws around NMFC data, drawn here around
NFPA's. **Nothing published by NFPA is reproduced.** Specifically:

- **Conductor areas are computed, not looked up.** AWG is a defined geometric
  series, `d(n) = 5 × 92^((36−n)/39)` mils, so `src/lib/awg.ts` computes from
  the definition. A unit test checks the computed series against the
  published ASTM B258 figures: worst disagreement is 0.08%, which is rounding
  in the published values.
- **Conduit fill asks for both diameters** rather than carrying the raceway
  and conductor dimension tables (NEC Chapter 9, Tables 4 and 5). The
  53/31/40 fill limits from Table 1 are stated with attribution — they are
  short factual limits, not prose.
- **Ampacity is not touched at all.** Table 310.16 is neither reproduced nor
  approximated, and every page that could be mistaken for sizing advice says
  that voltage drop and ampacity are separate requirements.
- Code articles are cited by number; none of the wording is reproduced.

A useful check that the method is sound rather than merely cautious: with the
published dimensions for 1/2 in EMT (0.622 in ID) and 12 AWG THHN (0.130 in
OD) entered, the calculator answers **nine conductors** — which is what the
published fill tables say, reached from geometry alone. That is a unit test
too.

## Deployment

Not deployed yet, and it must not be deployed on its own — see
[`deploy/README.md`](deploy/README.md). One repository has one Pages site, so
both apps have to publish from a single workflow.
