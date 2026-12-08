# Motion graphics

Every graphic is an entry in the spec's `graphics` list with a `kind` and a
timing. `mg.py` turns them into an ASS track that libass renders over the cut.

## Why ASS and not drawtext

`drawtext` can put text on a frame; it cannot animate it. ASS gives real
keyframed animation inside one subtitle line:

| tag | what it does |
|---|---|
| `\t(t1,t2,accel,...)` | tween any animatable tag between two times |
| `\move(x1,y1,x2,y2,t1,t2)` | move the line |
| `\clip(x1,y1,x2,y2)` | rectangular mask — animate it and the text wipes on |
| `\fad(in,out)` | fade in and out, milliseconds |
| `\fsp` | letter spacing — animate it and the word tracks in |
| `\blur` | gaussian blur — animate to 0 and type resolves out of softness |
| `\fscx` `\fscy` | scale — a settle from 108% reads as weight landing |
| `\p1 ... \p0` | vector drawing, for rules, blocks, pills |

The `accel` argument is the only easing available: `<1` starts fast and
decelerates (right for anything entering), `>1` starts slow (right for anything
leaving). `0.5`–`0.7` is the useful range for entrances.

Two things to know when editing `mg.py`:

- **Colours are `&HAABBGGRR`** — blue and red are swapped relative to hex, and
  alpha is inverted (`00` is opaque). `ass_color()` handles it.
- **Drawings use absolute screen coordinates** with `\an7\pos(0,0)`. This is
  verified behaviour, not an assumption — the shape primitives all rely on it.

Sizes in `mg.py` are authored against a **1080px short edge** and scaled by
`min(W,H)/1080`. That is what keeps a headline the same optical size in 9:16
and 16:9. Scaling off width would make the 16:9 headline 1.8× too big.

## The kinds

### `kicker`
Small uppercase label that tracks in. The brand name, a category, a date.

`text` `pos` `track_from` (24) `track_to` (10) `fade_in` `fade_out`

Sits top-left by default. Use it to sign the opening without competing with
anything. Never more than three words.

### `hero`
The headline. Lines stagger in with a clip reveal from below plus a small rise.

`lines` (array, one per line) or `text` · `size` (132) · `leading` (1.06) ·
`stagger` (0.10) · `rise` (26) · `reveal` (0.45) · `blur_in` (bool) ·
`track` (0) · `upper` (true)

Two lines is the sweet spot. Four words total. `blur_in` is strong — use it
once in a film, on the one headline that matters.

### `sub`
A body line under the hero, or alone. Fades with a small rise.

`text` `size` (44) `rise` (14) `pos` (defaults `lower-center`)

### `words`
A line that builds word by word on one baseline. Reads as a spoken thought.

`text` `size` (92) `per_word` (0.16) `upper`

Good for a short claim. Bad for anything over five words — it turns into a
teleprompter.

### `rule`
A hairline that draws itself out. Punctuation between two type elements.

`width` (0.42, fraction of frame) · `thickness` (3) · `from` (`center` or
`left`) · `grow` (0.5) · `accent` (bool) · `color`

`from: "left"` starts the line at the anchor and grows right. With `pos:
"center"` that means from the middle of the frame to the right edge — set
`pos` to where the line should *start*.

### `block`
A filled rectangle that wipes in. A plate to put type on when the footage is
too busy to hold it directly.

`rect` (`[x1,y1,x2,y2]` as fractions) · `opacity` (1.0) · `color` ·
`wipe` (`up` `down` `left` `right`) · `grow` (0.45)

At `opacity` 0.8–0.9 over dark footage this is invisible as a device and makes
small type readable. That is its job. A fully opaque block is a design element
and needs to be intended.

### `badge`
A pill with two or three characters. `-30%`, `NEW`, `SK`.

`text` · `pos` · `color` (defaults to the theme accent) · `size` (30) ·
`padx` (26) · `pady` (16) · `text_color`

The text colour is chosen automatically from the pill's luminance, so a dark
pill gets light text. Override with `text_color` only when the automatic pick
is wrong.

### `price`
The price, with an optional old price struck through. The strike draws itself
after the old price lands, which is the whole point — it reads as the
discount happening.

`now` · `was` · `size` (116) · `was_size` (52) · `pop` (0.32) · `accent`

### `counter`
A number counting up, easing into its final value. Stock left, hours
remaining, a percentage.

`from` `to` `steps` (24) `ramp` (0.9) `prefix` `suffix` `decimals` `size`

One per film. Two counters is a late-night infomercial.

### `lower_third`
Product name over a detail line, with a short accent rule above. The
workhorse: it names what is on screen without shouting.

`title` · `detail` · `size` (54) · `detail_size` (32) · `rule` (64) · `pos`

### `ticker`
Repeating text sliding across. A fashion band — `LIMITED DROP • LIMITED DROP •`.

`text` · `y` (0.5, fraction) · `size` (34) · `speed` (0.55 screen widths per
second) · `dir` (`left` or `right`) · `repeat` (8) · `opacity`

**Check for collisions.** A ticker crosses the whole frame, so it will run
through anything at the same height. Keep it on its own band.

### `endcard`
Logotype settling out of wide letter spacing, handle fading in under it.

`logo_text` · `sub` · `size` (104) · `sub_size` (34) · `pos`

Give it at least 1.2 seconds, on a shot that is nearly still.

### `bars`
Letterbox bars that slide in. Use as a story beat — bars arriving on the hero
shot and leaving after it makes that shot feel like the film's centre.

`height` (0.08, fraction) · `color` · `grow` (0.5) · `fade_out`

### `flash`
A one-beat white or black frame. Punctuates a hard cut on a music hit.

`t` · `dur` (0.10) · `color`

Once per film, on a beat. Twice is a strobe.

## Layers

Graphics stack by `layer`, higher on top. The defaults are set so the kinds
compose correctly without thinking about it:

```
10 block      18 ticker     19 rule / lower-third rule   20 kicker
21 sub / lower-third text   22 hero / words    23 price / counter
24 endcard / strike   25 badge pill   26 badge text   30 bars   40 flash
```

Override `layer` only to solve a specific stacking problem.

## Per-ratio control

```json
{"kind": "hero", "shot": 1, "lines": ["NOVÁ", "KOLEKCIA"],
 "override": {"1920x1080": {"size": 104, "pos": "left"}},
 "only": ["1080x1920"]}
```

`override` changes options for one render size. `only` restricts the graphic to
the listed sizes — use it when a graphic genuinely does not work in a format,
rather than compromising it in all three.

Keys are `WIDTHxHEIGHT`: `1080x1920`, `1080x1080`, `1920x1080`, `1080x1350`,
`1920x804`. In `--draft` these are halved, so overrides do not apply to drafts.
Check overrides at full resolution.
