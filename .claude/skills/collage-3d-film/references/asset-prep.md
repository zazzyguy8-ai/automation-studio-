# Preparing artwork

Most of whether a collage film looks handmade or generated is decided
before Blender opens.

## Knocking out a background

`prep_assets.py`'s `knockout` floods in from the border and removes only
background that is **connected to the edge** and near-white.

That connectivity test is the whole point. A plain colour key — "delete
every pixel lighter than 240" — eats the white of an eye, the paper of a
playing card, the highlight on a knuckle. Flood fill from the border cannot
reach those, so they survive.

Two numbers per image, and they are worth tuning individually:

| | |
|---|---|
| `thresh` | how light a pixel must be to count as background |
| `sat_max` | how colourless it must be, as `max(RGB) - min(RGB)` |

Cream or off-white subjects on a white ground — old paper, bone, a worn
card — need `thresh` up near 250 and `sat_max` down near 12, or the subject
goes with the background. Black line art on white is forgiving: 232 / 36.

Feather the alpha by about one pixel afterwards. A hard alpha edge on a
scanned object reads as a sticker.

## Tearing the edge

A photograph of a painting is a rectangle. A rectangle in a 3D scene reads
as a screenshot, every time, no matter how good the painting is.

`torn` carves an irregular margin off all four sides using a smoothed
random walk per edge, so the depth of the tear varies along it the way a
real tear does. `depth` is the maximum bite as a fraction of the side, and
0.025–0.04 is the useful range: enough to break the straight line, not so
much that it eats the art.

Use `torn` for anything that is itself a complete artwork, and `knockout`
for anything that is an object on a background.

## Splitting composites

An image holding three symbols can only ever do one thing. Split into three
files, the same three symbols can arrive one at a time, drift apart, or be
scattered through a scene as a field.

`split_parts.py` separates by **connected components**: label every blob of
non-transparent pixels, keep the largest few, crop each to its own bounds.
Splitting by row or column gaps fails as soon as the parts overlap
vertically, which hand-drawn symbols nearly always do.

For a composite whose parts genuinely touch — a drawing of a joint and its
smoke, two hands sharing an outline — cut on a straight line at a chosen
fraction of the height or width instead, and accept the seam.

Always tight-crop each part to its own alpha afterwards. A part carrying a
large transparent margin behaves wrongly the moment it is scaled or
rotated, because it rotates about the margin's centre and not its own.

## What a usable set looks like

A film needs more kinds of element than it needs elements:

- **two or three artworks that can fill the frame** — the emotional beats
- **four to eight scraps** — portraits, photos, textures, for depth and travel
- **one or two hands or gestures** — the only things that can reach into frame
- **one small symbol** — for instancing as a field; the most reusable asset
- **one typographic element** — a word, a mark, something that can land

If the set has no small symbol, make one. A single shape repeated across a
sky carries a whole act, and it is the cheapest element to produce.

## Sizes

Resize anything over about 1400 px on its long edge. Texture memory is the
first thing to run out in a scene with a hundred planes, and nothing in a
1080-wide render benefits from more.

Keep the originals. Every cutout decision — threshold, tear depth, where a
composite splits — gets revisited once the elements are moving.
