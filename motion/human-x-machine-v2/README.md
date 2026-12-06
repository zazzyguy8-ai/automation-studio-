# HUMAN × MACHINE — v2, 15 s vertical

An ad about AI and human craft working together, in the studio palette.
Everything on screen is drawn by the code in `src/` — the portrait, the 280
generated variants, the flow-field weave, the paper and the whole soundtrack.
No stock, no footage, no After Effects.

**Output:** `out/human-x-machine-v2_9x16.mp4` — 1080 × 1920, 30 fps, 15.0 s, −13.8 LUFS.

## What changed from v1
- **A real drawing, not a squiggle.** The hero is an ink profile portrait built
  from 17 authored strokes on classic profile canon (crown, eye-line at half the
  head, nose base at three quarters, ear spanning eye-line to nose base). It is
  vector, so it stays crisp from a 60 px thumbnail to a full-frame push.
- **Studio palette.** Cream paper, deep olive ink, mid green and lime — the site's
  colours inverted to a light ground. Human reads as olive ink, machine as lime,
  and `multiply` overlaps make the darker third tone on their own.
- **New ending.** The old one was a big × struck through the words, which read as
  a cancel mark — the opposite of the point. Now the portrait is printed twice,
  slightly out of register, olive over lime, and the line sets on one baseline as
  `HUMAN × MACHINE` with only the × in lime.

## Script
| time | act | line |
|---|---|---|
| 0.0–2.3 | 17 ink strokes sketch the portrait, a lime nib riding each one | A HAND DRAWS A FACE. |
| 2.3–4.6 | a scan head crosses it; above the line it becomes a point cloud and 68 landmarks in a detection box | A MACHINE READS IT. |
| 4.6–7.1 | it multiplies into a field of variants, camera pulling back | A MACHINE MAKES A THOUSAND. |
| 7.1–9.3 | the field drains to grey, one is marqueed and pushed into | A HAND CHOOSES ONE. |
| 9.3–11.6 | olive and lime strands weave, then resolve into the portrait | NOT A REPLACEMENT |
| 11.6–13.3 | the statement | NEITHER REPLACES THE OTHER. |
| 13.3–15.0 | lockup | HUMAN × MACHINE · MADE TOGETHER |

## How it is made
- **Ink** — every stroke is a Catmull-Rom spline turned into a variable-width
  outline from a pressure curve plus Perlin wobble, with a blurred bleed pass and
  dry-brush holes punched out in `destination-out`.
- **Variants** — the portrait's anchors are warped by a noise field and the brush
  weight is re-rolled per seed, so each of the 23 variants is the same person drawn
  differently rather than a distortion. Rendered once to offscreen tiles in three
  inks and stamped across a 14 × 20 field in spiral spawn order.
- **The weave** — 780 particles through an fbm flow field with opposite curl per
  side, drawn in `multiply`; each fibre is then lerped onto a window of the
  portrait's point cloud so the weave becomes the drawing.
- **Sound** — a different instrument per act: paper friction, bit-crushed data
  chirps, a granular cloud, a Karplus-Strong string and bells, two detuned pads.
  Three low hits in the whole film. Convolution reverb, two-pass loudnorm.

## Palette
`#F4F3E9` paper · `#2A331E` ink · `#4E6330` mid · `#8CB22E` machine · `#A8CC38` lime

## Render
```bash
cd src && mkdir -p frames
node render.js
```

```bash
python3 sound.py
```

```bash
ffmpeg -y -i audio.wav -af loudnorm=I=-14:TP=-1.0:LRA=11 -c:a pcm_s16le audio_n.wav
```

```bash
ffmpeg -y -framerate 30 -i frames/%04d.png -i audio_n.wav -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest out.mp4
```

The drawing lives in `FACE_STROKES` at the top of `part1.js` as plain coordinates in
a 1000 × 1200 box — edit those to redraw the portrait, or drop in a different subject
entirely. `STROKE_TIME` next to it controls the order and speed each stroke is drawn.
Copy and layout are in `S1`…`S7`. `render()` asserts the canvas save/restore stack is
balanced every frame.
