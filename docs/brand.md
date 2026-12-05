# Friedmann Media — brand and content system

Everything visual comes out of code, so a decision is made once and applied
everywhere: the carousels, the logo, and the web app all read the same tokens.

## Picking a direction

Three palettes are live in `src/lib/brand/tokens.ts`. They are real and
complete, not swatches — any of them can render the whole system today.

| id | name | reads as |
| --- | --- | --- |
| `atelier` | Atelier | Editorial / gallery. Bone paper, warm ink, burnt terracotta. |
| `midnight` | Midnight | Near-black, warm cream, one electric lime. |
| `terra` | Terra | Clay, sage, sand, charcoal. Deliberately un-techy. |

A theme is not one background. `surfaces` is an ordered list the carousel
cycles through, so slide 1 and slide 3 differ the way the reference deck moves
orange → pink → purple — but tuned to sit next to each other in a feed.

Four marks are in `src/lib/brand/logo.ts` (`monolith`, `signal`, `aperture`,
`arc`). Each is one flat colour with no strokes, so there is never a second
version for small sizes or one-colour print.

## Making a carousel

A post is a JSON file in `content/`. See `content/what-we-build.json`.

```bash
npm run carousel -- content/what-we-build.json
npm run carousel -- content/what-we-build.json --theme midnight
npm run carousel -- content/what-we-build.json --all-themes
```

PNGs land in `out/carousels/<slug>/01.png …` at 2160×2700 (Instagram's 4:5 at
2×). `_preview.html` is written beside them, so a render that looks wrong can
be opened and inspected rather than guessed at.

### Slide kinds

- `cover` — italic eyebrow, the slab headline, an optional line under it.
- `numbered` — the big `01`, a slab title, an optional italic tail
  (`"/ AI Search"`), up to 6 arrowed bullets, and up to 6 images.
- `statement` — one thought set large in the display italic.
- `cta` — italic question, slab headline, outlined tags, contact.

Headlines are shrunk to fit their column at render time, so copy is never
silently clipped — write the line you want and let the renderer size it.

### Images

`media[].src` is relative to the spec file. A missing file fails the render
rather than producing a blank frame: a broken post is far cheaper to find here
than after it is live. One image bleeds wide; two to six tile on a six-column
grid with the first given the most room.

## Previews

```bash
npm run logo-sheet          # all four marks, large, reversed, and at 18px
```

## The site

```bash
npm run site                      # out/site/, atelier + monolith
npm run site -- --theme midnight  # try another direction
```

The output is one `index.html` and a `fonts/` folder — nothing to install and
nothing to run. Upload both to the Webhouse hosting for `friedmann-media.com`
over FTP and the site is live.

It reads the same tokens as the carousels, so a palette change moves the site
and the daily posts together. That is the only reason they share a repository.

The work section renders labelled empty frames until real photographs are
dropped in. A placeholder that admits what it is cannot be mistaken for a
finished page.

## The mark

`monolith` is the mark. `lineage` — the Friedmann Production wedge carrying an
F — is the better idea on paper and keeps the two companies looking related,
but `npm run mark-sizes` settles it: at 14 and 18px the F closes up inside the
taper, and a favicon and a slide watermark are where a mark spends most of its
life. The wedge is still available as a large graphic device, which keeps the
family resemblance without asking a broken shape to carry it.

```bash
npm run mark-sizes               # lineage and monolith at 96 down to 14px
npm run mark-sizes -- aperture   # or any other candidate
```
