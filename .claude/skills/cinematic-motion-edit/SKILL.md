---
name: cinematic-motion-edit
description: Cut AI-generated footage (Higgsfield and similar) together with motion graphics into finished cinematic spots for fashion and e-shop brands. Use when asked to build a spot, reel, lookbook video, product video or campaign cut-down from source clips, to add titles, prices, badges or an endcard over footage, or to deliver one edit in 9:16, 1:1 and 16:9 with still frames pulled from it. Covers the edit spec format, the motion graphics primitives, the story structures, and the render pipeline.
---

# Cinematic motion edit

Turns a folder of generated clips into a finished spot: cut, graded, with
motion graphics, in every delivery format, plus the stills.

This is production work for Friedmann Media — a one-person AI content studio
making ad spots, product visuals, lookbooks and b-roll for fashion and e-shop
brands in Slovakia and Czechia. The footage usually comes out of Higgsfield.
The job here is everything after that: the edit and the graphics.

**Never invent or state a price for the studio's services.** Prices are not set.
Prices *inside* a spot (a product's `49 €`) are the client's and come from the
brief.

## The pipeline

```
footage/  ──inventory.py──▶  look at it  ──▶  spec.json  ──render.py──▶  deliverables
```

Three scripts, in `scripts/`:

| script | what it does |
|---|---|
| `inventory.py` | probes a folder, prints every clip, writes contact sheets |
| `mg.py` | builds the motion graphics track (ASS) from the spec |
| `render.py` | renders shots, chains transitions, burns graphics, lays audio, cuts stills |

`render.py` calls `mg.py` itself. Only `inventory.py` and `render.py` are run
directly.

## Workflow

Follow this order. Skipping step 2 is the usual cause of a bad edit.

**1. Inventory the footage.**

```bash
python3 scripts/inventory.py footage/ -o review/
```

**2. Actually look at the contact sheets.** Read them with the Read tool. For
each clip decide: which single second is the strongest, and where the frame is
quiet enough to hold type without covering the product. Write these down. The
edit is planned from the footage, not from an idea of the footage.

**3. Choose a story structure** from `references/edit-grammar.md` and map the
clips onto its beats. If a beat has no clip that can carry it, say so rather
than forcing a weak clip into it.

**4. Write the spec** — one JSON file, see below.

**5. Render a draft and look at it.**

```bash
python3 scripts/render.py spec.json -o out/ --draft --ratio 9:16
```

`--draft` is half resolution and fast. Pull frames at the moments graphics
appear and read them. Check: does type sit over a busy part of the frame, does
anything collide, does a graphic outlive its shot.

**6. Fix, then deliver.**

```bash
python3 scripts/render.py spec.json -o out/
```

No `--draft`, all ratios from the spec, stills included.

## The spec

One JSON file. Paths are relative to the spec's own folder.

```json
{
  "name": "brand-dec-drop",
  "fps": 25,
  "ratios": ["9:16", "1:1", "16:9"],
  "grade": "editorial",
  "looks": ["grain_light", "vignette_soft"],
  "theme": {"ink": "#0D0D0D", "paper": "#F6F3EE", "accent": "#C8553D"},
  "audio": {"src": "music.mp3", "gain": 0.8, "fade_in": 0.4, "fade_out": 1.0},
  "stills": ["%12", "%34", "%55", "%78", "%95"],

  "shots": [
    {"src": "01.mp4", "in": 0.4, "dur": 1.6, "move": "push",
     "fade_from_black": 0.5, "trans": "cut"},
    {"src": "02.mp4", "in": 0.0, "dur": 2.2, "move": "drift_left",
     "trans": {"type": "dissolve", "dur": 0.35}},
    {"src": "key.jpg", "dur": 2.0, "move": "push", "move_amount": 1.12,
     "grade": "lux", "fade_to_black": 0.6}
  ],

  "graphics": [
    {"kind": "kicker", "shot": 0, "text": "Brand", "pos": "top-left"},
    {"kind": "hero", "shot": 1, "offset": 0.15, "lines": ["NOVÁ", "KOLEKCIA"]},
    {"kind": "price", "shot": 2, "offset": 0.3, "now": "49 €", "was": "69 €"}
  ]
}
```

### Shots

| key | meaning |
|---|---|
| `src` | clip or still. Stills are held for `dur`. |
| `in` | seconds into the source to start. Ignored for stills. |
| `dur` | length on the timeline, after any `speed` change. |
| `speed` | `1.0` default. `0.5` is slow motion, `2.0` double. |
| `move` | `still` `push` `pull` `drift_left` `drift_right` `drift_up` `drift_down` |
| `move_amount` | zoom factor for push/pull (default `1.09`), oversize for drifts (default `1.14`) |
| `grade` | overrides the spec's grade for this shot only |
| `looks` | overrides the spec's looks for this shot only |
| `mirror` | `true` flips horizontally — use to make a repeated clip read as new |
| `fade_from_black` / `fade_to_black` | seconds |
| `trans` | transition **out of** this shot into the next |

If a shot asks for more footage than the source has left, `render.py` trims it
and prints a warning. Read the warnings.

### Transitions

`"trans": "cut"` or `{"type": "dissolve", "dur": 0.35}`.

`cut` `dissolve` `fadeblack` `fadewhite` `whip_left` `whip_right` `whip_up`
`whip_down` `wipe_left` `wipe_right` `wipe_up` `smooth_left` `smooth_right`
`smooth_up` `circle` `blur` `pixel` `radial` `squeeze` `zoom`

Default to `cut`. A dissolve says time passed; a whip says energy. Anything
beyond those three is a decoration and usually makes the spot look cheaper, not
richer. One non-cut transition per 15 seconds is plenty.

### Grades and looks

Grades (one per shot): `clean` `editorial` `warm_film` `night` `highkey` `lux`
`none`. Looks (stacked on top): `grain_light` `grain` `vignette`
`vignette_soft` `bloom` `halation` `soft`.

Pick one grade for the film and let shots deviate only with intent — a `night`
shot inside an `editorial` film reads as a deliberate beat. Three different
grades in a 15-second spot reads as a mistake.

### Graphics

Timing is **shot-relative**, always:

```json
{"kind": "hero", "shot": 1, "offset": 0.15, "tail": 0.25, "lines": ["NOVÁ"]}
```

- `shot` — index into `shots`, counting from 0
- `offset` — seconds after that shot starts (default 0)
- `dur` — explicit length; omit it and the graphic runs to the end of the shot
- `hold` — extend across this many further shots
- `tail` — trim this much off the end, so the graphic clears before the cut

Absolute `"t": 4.2` also works, but transitions shorten the timeline, so any
change to a transition silently moves every absolute title out of sync. Use
`shot` unless there is a reason not to.

Every graphic also takes `pos` (`top-left` `top-center` `top-right` `left`
`center` `right` `bottom-left` `bottom-center` `bottom-right` `lower-center`
`upper-center`, or `[0.5, 0.33]` as fractions of the frame), `dx`/`dy` nudges
in fractions, `on_light: true` to switch type to dark for light footage, and
`override` for per-ratio changes:

```json
{"kind": "hero", "shot": 1, "lines": ["NOVÁ", "KOLEKCIA"],
 "override": {"1920x1080": {"size": 108}}}
```

The thirteen graphic kinds and every option are in
`references/motion-graphics.md`. Read it before writing graphics.

### Stills

`"stills": ["%12", "%34", "%55", "%78", "%95"]` — percentages of the finished
length, or plain seconds. They are cut from the finished master, so they carry
the grade and the graphics. For a still *without* graphics over it, pick a
percentage that lands in a clean moment.

## Rules that hold regardless of style

These come from the craft, not from any one brand. Style-specific rules go in
`references/style-presets.md`.

**One idea per shot.** If a shot has to carry a headline and a price, it needs
to be two shots.

**Type never covers the product.** This is the whole reason step 2 exists.

**Motion graphics move with the footage, not against it.** A push-in shot wants
type that settles; a static shot can carry type that moves. Two strong motions
at once read as noise.

**Nothing animates for longer than it is read.** A 0.45s reveal on a two-word
headline is right. The same reveal on a price is too slow — a price should be
there in 0.3s.

**Hold the last frame.** A spot that ends the instant the endcard lands feels
cut off. Give the endcard at least 1.2s of still frame.

**Safe areas.** Keep type inside the middle 85% horizontally. In 9:16 keep the
bottom 18% clear — that is where Instagram and TikTok put their UI. The
`bottom-*` anchors already sit at 0.905; do not push them lower.

**Deliver the formats the client actually posts.** 9:16 is the default. 1:1
and 16:9 are the extras. Reframing is per-ratio, so check the 16:9 crop
separately — a 9:16 composition loses its top and bottom in 16:9.

## Style

`references/style-presets.md` holds named looks — a grade, a type treatment, a
cut rhythm and a graphics vocabulary under one name, so a spot can be asked for
as "the quiet editorial one" and come out consistent.

That file currently holds **craft defaults, not Friedmann Media's house style.**
It is filled in from reference videos. When reference clips arrive, run
`inventory.py` on them, watch them, and write what is actually there: cut
lengths, where type sits, how it enters, the grade, the palette, how the
endcard works. Then add it as a named preset. Measure, do not guess — pull the
cut points with `ffprobe` and count them.

## References

- `references/motion-graphics.md` — the graphic kinds, their options, and how
  the ASS animation layer works
- `references/edit-grammar.md` — story structures, cut rhythm, how long a shot
  should be
- `references/style-presets.md` — named house styles (awaiting reference clips)
- `presets/` — starter specs to copy
