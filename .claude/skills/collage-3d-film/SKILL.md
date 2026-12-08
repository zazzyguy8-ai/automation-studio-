---
name: collage-3d-film
description: Build surreal 3D collage films from flat artwork - cutouts flying through 3D space, parallax camera moves, symbols as constellations, objects tumbling past - rendered headless in Blender and finished with a film look pass. Use when asked to animate artwork, photos, graffiti, logos or paste-up elements into a music video, art reel, TikTok edit or title sequence, when a reference video shows objects moving through 3D space in a handmade or scrapbook style, or when a brief says "animate these images" rather than "edit this footage". Not for editing existing video clips - that is cinematic-motion-edit.
---

# 3D collage film

Flat artwork becomes a film by being placed in real 3D space and flown
through. A scan of a torn poster has no depth; twelve scans at twelve
depths, with a camera moving past them, has nothing but depth.

This is the pipeline behind pieces in the style of @wockysob and the wider
surreal-collage corner of TikTok: cutouts with alpha, strong parallax,
objects with personality, a frame narrative, and a heavy printed finish.

```
artwork ──prep_assets──▶ cutouts ──build.py (Blender)──▶ RGBA acts
                                                              │
                              finished film ◀──look.py──  assemble.py
```

## Rules of the form

**Depth is the whole trick.** A plane 1 unit from the camera and a plane 8
units away move at completely different speeds when the camera translates.
That difference is what sells a flat scan as an object in a world. Spread
depths hard: 0.5, 1.2, 2.2, 3.6, 5.4 — not 3, 3.2, 3.4.

**Cut the artwork out, then tear it.** A rectangle reads as a JPEG. The
same rectangle with a ragged alpha edge reads as a scrap of paper someone
tore. `prep_assets.py` does both.

**Break composites into parts.** Three symbols in one file can only ever do
one thing. Split into three and they can arrive one at a time, which is a
performance. `split_parts.py` splits by connected components.

**Never pure black.** A collage is a physical object. Put mottled paper
behind everything at low emission and add fine grain at full resolution in
the look pass. Pure black is the single clearest tell of a 3D render.

**Give one element a job no other element has.** A symbol that becomes the
stars, a hand that reaches in, a face that fills the frame. Elements used
interchangeably read as a slideshow with effects on it.

**The look pass is not optional.** The clean render always looks like a
render. Grain, halation, gate weave, chromatic aberration, a halftone
screen and a print curve are what make it look made rather than generated.

## Workflow

**1. Prepare the artwork.**

```bash
python3 scripts/prep_assets.py src/ cut/        # knock out, tear edges
python3 scripts/split_parts.py cut/ parts/      # split composites
python3 scripts/overlays.py ov/                 # look-pass plates
```

`prep_assets.py` carries a per-image `PLAN` table — edit it for the job.
`knockout` flood-fills the background in from the border, so white *inside*
a subject survives; `torn` gives a rectangle a ragged paper edge.

**Look at the cutouts over a checkerboard before going further.** A bad
alpha is invisible in a file listing and obvious in a render.

**2. Write the acts.** Copy `scripts/build_example.py` and rewrite the act
blocks. Each act is a self-contained 3D scene with its own camera move,
rendered to its own RGBA sequence. Keep acts to one idea each — see
`references/staging.md` for the act structures and the framing maths.

**3. Test at quarter scale first.**

```bash
BL_ENGINE=EEVEE blender -b --factory-startup -noaudio -P build.py -- \
    <act> assets/ test/<act> 0.25
```

Then build a contact sheet from the frames and read it. Quarter scale is
roughly sixteen times faster and shows every staging mistake.

**4. Render full size, then assemble.**

```bash
BL_ENGINE=EEVEE blender -b --factory-startup -noaudio -P build.py -- \
    <act> assets/ render/<act> 1.0
python3 scripts/assemble.py --root . --out out/
```

`assemble.py` flattens the acts, writes an edit spec, hands it to
`cinematic-motion-edit`'s renderer for the cuts and the typography, then
runs the look pass.

## Headless Blender: the four things that will waste your afternoon

All four are verified on Blender 4.0 in a cloud container with no GPU.

**1. EEVEE needs an EGL platform, and says so badly.** Without it you get
`Couldn't open libEGL.so.1`, or an `EGL_BAD_MATCH` and no render. Install
`libegl1 libgl1-mesa-dri libosmesa6` and export:

```bash
export LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe EGL_PLATFORM=surfaceless
```

`EGL_PLATFORM=surfaceless` is the one that matters. It still prints an
`EGL_BAD_MATCH` line and renders correctly anyway — ignore that line.

**2. Use EEVEE, not Cycles.** This scene is nothing but stacked transparent
planes, which is the worst case for a path tracer: every ray pays for every
transparent surface it crosses. Measured on the same 102-object act at
1080x1920: **Cycles ~100 s/frame, EEVEE ~6 s/frame.** Samples and
`transparent_max_bounces` barely move the Cycles number, because sampling
is not the cost. A rasteriser is the right tool for flat planes.

**3. Set `material.blend_method = 'BLEND'`.** Cycles ignores it, so a
material that works there can be completely broken in EEVEE: left at the
default `OPAQUE`, EEVEE draws the whole quad and the transparent part comes
out as a **black rectangle**. Also set `shadow_method = 'NONE'` and
`show_transparent_back = False`.

**4. `view_transform = 'Standard'`.** The default Filmic desaturates and
lifts the artwork before you have had any say in it. Render flat, grade in
the look pass.

Flat emission shading — a Texture into an Emission, mixed against a
Transparent by the texture's alpha — needs no lights, no bounces and few
samples, and keeps the artwork's own colour exactly.

## Framing: check the numbers, do not eyeball them

The most common staging bug is an element placed outside the frame, and the
only symptom is an unexplained shape at the edge. At lens `L` on a sensor
of 36 mm, for a render `W x H` with `H > W`:

```
half_height(d) = d * 18 / L
half_width(d)  = half_height(d) * W / H
```

At 40 mm on 1080x1920 that is `half_h = 0.45 d` and **`half_w = 0.253 d`**.
An object 6 units in front of the camera has only ±1.5 units of horizontal
room. `build_example.py` carries an `onscreen()` guard that prints every
placement that falls outside — keep it and read its output.

## The look pass

`look.py` is the whole finish, every amount a flag:

| flag | what it does |
|---|---|
| `--weave` | the frame drifts in the gate, two detuned sines |
| `--barrel` | a trace of lens distortion |
| `--ca` | chromatic aberration in pixels |
| `--halation` | warm bloom bleeding out of the highlights |
| `--paper` | mottled paper screened under the blacks |
| `--halftone` | print screen at the right pitch for the width |
| `--dust` | the moving dust and scratch loop |
| `--grain` | temporal grain |
| `--vignette` | smaller number is a heavier vignette |

Preview a few seconds before committing to the whole film:

```bash
python3 scripts/look.py in.mp4 test.mp4 --ov ov/ --ss 8 --preview 4
```

Dust must be a **loop of frames**, not one plate — a static dust layer
reads as a dirty lens rather than as film. `overlays.py` writes sixteen.

### Two traps in the chain

**Bound the output duration.** The paper, halftone and dust plates come in
as `-loop 1` image inputs, so they never end. `overlay` and `blend` hold
their last frame and keep emitting, which means the output has no natural
end: ffmpeg encodes until the disk fills. On this film it quietly wrote
417 MB of a 32-second piece before anyone looked. `look.py` now probes the
source and always passes `-t`. If you build a chain like this yourself,
pass `-t` or `-shortest` every time, and sanity-check the finished
duration against the source rather than trusting the encoder to stop.

**Do not use `-tune grain`.** It is the obvious choice for a grainy picture
and it is wrong here. It disables the deblocker, and on top of halftone,
dust and grain — three layers of per-pixel noise — it sent this chain to
25 Mbit/s. Plain `-crf 21 -x264-params aq-mode=3` gives the same picture at
6.9 Mbit/s: 28 MB instead of several hundred.

**Blur at quarter resolution.** Halation is a soft glow, so there is no
reason to run `gblur=sigma=26` at 1080x1920. Scale down 4x, blur with
`sigma=6.5`, scale back up: identical on screen, and the whole look pass
drops from 28 minutes to 90 seconds for a 32-second film.

## References

- `references/staging.md` — act structures, camera moves, density
- `references/blender-notes.md` — the scene code, keyframing and helpers
- `scripts/build_example.py` — a complete six-act film to copy from
