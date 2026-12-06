# HUMAN × MACHINE — 15 s vertical film

An ad about AI and human craft working together. Everything in frame is generated
by the code in `src/` — the ink gesture, the 493 variations, the flow-field braid,
the paper texture and the entire soundtrack. No stock, no footage, no AE.

**Output:** `out/human-x-machine_9x16.mp4` — 1080×1920, 30 fps, 15.0 s, −13.8 LUFS.

## Script
| time | act | line |
|---|---|---|
| 0.0–2.3 | the gesture is drawn in real ink | A HAND MAKES A MARK. |
| 2.3–4.6 | a scan head turns it into points, chords, a bounding box | A MACHINE READS IT. |
| 4.6–7.1 | it multiplies into a field of variants, camera pulling back | A MACHINE MAKES A THOUSAND. |
| 7.1–9.3 | the field greys out, one is selected and pushed into | A HAND CHOOSES ONE. |
| 9.3–11.6 | warm and cool strands braid, then weave into the mark | NOT A REPLACEMENT |
| 11.6–13.3 | the statement | NEITHER REPLACES THE OTHER. |
| 13.3–15.0 | lockup | HUMAN × MACHINE · MADE TOGETHER |

## How it is made
- **Ink** — a Catmull-Rom gesture sampled into a variable-width outline driven by a
  pressure curve and Perlin noise, with a blurred bleed pass and dry-brush holes
  punched out in `destination-out`. Scales to any zoom because it stays vector.
- **The thousand** — 23 mark variants pre-rendered to offscreen tiles in three inks,
  stamped across a 17 × 29 field in a spiral spawn order.
- **The braid** — 640 particles advected through an fbm flow field with opposite curl
  per colour, drawn in `multiply` so crossings make a third colour, then each fibre is
  lerped onto a parameter range of the mark so the weave resolves into the gesture.
- **Paper** — per-pixel fbm + white noise baked once at startup.
- **Sound** — a different instrument per act: paper friction, bit-crushed data chirps,
  a granular cloud, a Karplus-Strong string and bells, two detuned pads, and only three
  low hits in the whole film. Convolution reverb, two-pass loudnorm.

## Palette
`#F3F0E8` paper · `#16140F` ink · `#E2491C` human · `#1E3BD8` machine · `#6B2C8F` overlap

## Render
```bash
cd src && mkdir -p frames
node render.js                 # 450 PNG frames, ~100 s
python3 sound.py               # audio.wav  (numpy + scipy)
```

```bash
ffmpeg -y -i audio.wav -af loudnorm=I=-14:TP=-1.0:LRA=11 -c:a pcm_s16le audio_n.wav
```

```bash
ffmpeg -y -framerate 30 -i frames/%04d.png -i audio_n.wav -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest out.mp4
```

Copy lives in `part2.js` / `part3.js` (`S1`…`S7`), palette and the gesture's anchor
points at the top of `part1.js`. `render()` asserts the canvas save/restore stack is
balanced every frame, so a dropped `restore()` fails loudly instead of silently
throwing captions off-screen.
