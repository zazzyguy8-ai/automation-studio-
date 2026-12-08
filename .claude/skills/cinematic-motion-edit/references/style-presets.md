# Style presets

A preset bundles a grade, a type treatment, a cut rhythm and a graphics
vocabulary under one name, so a spot can be asked for as "the quiet editorial
one" and come out consistent across a month of content.

> **Status: these are craft defaults, not Friedmann Media's house style.**
> They are reasonable starting points, nothing more. The house styles get
> written here from reference videos, by measuring them. Until that happens,
> treat every preset below as provisional and say so when using one.

## Reading a style off a reference video

Do this before writing a preset. Every step produces a number, not an
impression.

**1. Count the cuts and measure their lengths.**

```bash
ffprobe -v error -f lavfi -i "movie=ref.mp4,select=gt(scene\,0.12)" \
  -show_entries frame=pts_time -of csv=p=0
```

Each line is a cut point. Subtract consecutive values to get shot lengths.
Note the shortest, the longest, and whether the pattern is even or varied.

This detects hard cuts reliably. It misses slow dissolves — if the count looks
too low for what the video feels like, there are dissolves, and those have to
be found by stepping through frames.

**2. Read the grade.**

```bash
python3 scripts/palette.py ref.mp4 --samples 12
```

Black point above ~18 means lifted — a film look. Below ~8 means crushed.
Saturation under 25% is deliberately muted. Compare the dominant colours
against the `GRADES` table in `render.py` and pick the closest, then adjust.

**3. Find the type.** Step through the frames where titles appear:

```bash
ffmpeg -ss 2.4 -i ref.mp4 -frames:v 1 t1.png
```

Record, for each title: where it sits in the frame as a fraction, roughly what
cap height it has relative to the frame, whether it is upper or mixed case,
how wide the letter spacing is, whether it has a plate behind it, and how long
it stays. Then find its entrance by pulling frames 2–4 frames apart across the
moment it appears — that reveals whether it fades, wipes, rises or tracks in.

**4. Time the beats.** Where does the headline land, where does the price land,
how long is the endcard held. As fractions of total length, so it transfers to
a different duration.

**5. Write it up below** in the same shape as the presets that follow, and
name it for what it is used for, not for the brand it came from.

## Provisional presets

### `quiet-editorial`
For considered brands — knitwear, tailoring, ceramics, anything sold on
material rather than novelty.

```json
{"grade": "editorial", "looks": ["grain_light", "vignette_soft"],
 "theme": {"ink": "#0D0D0D", "paper": "#F6F3EE", "accent": "#8C7B6B"}}
```

Shots 1.8–2.6s, all cuts, at most one dissolve. Type: `kicker` top-left,
one `hero` at two lines with `blur_in`, `lower_third` for the product, no
badges, no ticker. The endcard runs 2.0s on a near-still shot. Accent is used
once, on a rule.

### `drop`
For streetwear and anything with a release date.

```json
{"grade": "night", "looks": ["grain", "vignette"],
 "theme": {"ink": "#000000", "paper": "#FFFFFF", "accent": "#E4FF3A"}}
```

Shots 0.7–1.4s, hard cuts, one `flash` on the strongest beat. Type: `words`
rather than `hero`, a `ticker` on its own band, a `badge` for the discount,
`counter` for hours left. Endcard 1.4s. Loud on purpose, so everything else
has to be disciplined — one ticker, one badge, one counter.

### `clean-product`
For e-shop product videos where the job is to show the thing clearly.

```json
{"grade": "clean", "looks": [],
 "theme": {"ink": "#1A1A1A", "paper": "#FFFFFF", "accent": "#C8553D"}}
```

Shots 1.4–2.2s, cuts only, `push` on the hero shot and `still` everywhere
else. Type: `lower_third` for the name and spec, `price` with `was`, nothing
else. `block` at 0.85 opacity under the type if the background is busy. No
grain — it reads as dirt on a product shot.

### `warm-lifestyle`
For apparel on people, in a place.

```json
{"grade": "warm_film", "looks": ["grain_light", "halation"],
 "theme": {"ink": "#2A211C", "paper": "#FBF6EE", "accent": "#B4654A"}}
```

Shots 1.6–2.4s with drifts rather than pushes, one dissolve mid-film. Type:
`kicker`, one `hero`, one `sub`. Prices only at the end, if at all.

## When the client has a brand guide

The `theme` block is the whole interface: `ink`, `paper`, `accent`. Put the
brand's colours there and the graphics follow. Fonts are `display`, `body`,
`mono` in `theme` — available here are Inter, Inter Display, JetBrains Mono,
DejaVu, Liberation. A brand font has to be installed first:

```bash
fc-list : family | sort -u        # what is available
```

If the brand's font is not available, say so rather than substituting
silently. A near-miss font is more noticeable in a title card than anywhere
else.
