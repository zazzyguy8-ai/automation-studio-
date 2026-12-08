# Edit grammar

How long a shot runs, what order the shots go in, and where the graphics land.
This is the part that makes a spot feel directed rather than assembled.

## Shot length

A generated clip is usually 4–8 seconds. Almost none of it belongs in the spot.
Find the second that works and cut to it.

| shot does | length |
|---|---|
| hook, first shot of a 15s spot | 0.8 – 1.4s |
| a detail — fabric, stitching, a clasp | 0.6 – 1.0s |
| a full look or product in context | 1.6 – 2.4s |
| a shot carrying a headline | 1.8 – 2.6s |
| a shot carrying a price | 1.6 – 2.2s |
| endcard | 1.4 – 2.0s |

Under 0.6s a shot does not register as an image, only as rhythm. Over 2.6s it
needs camera movement or something happening in frame, or it stalls.

**Vary the lengths.** Six shots all at 2.0s is a slideshow. The pattern that
works is long–short–short–long: a shot to settle into, two quick ones, then
somewhere to land.

## Structures

### 15-second spot — the default

The one that sells. This is what `01 Test` delivers and what the monthly
content is mostly made of.

| beat | length | what it is | graphics |
|---|---|---|---|
| Hook | 0–1.4s | the single most arresting frame. Motion already underway. | `kicker` only, or nothing |
| Reveal | 1.4–5s | what the product actually is, in context | `hero` lands here |
| Proof | 5–10s | two or three details. Texture, fit, the thing a photo misses. | `lower_third` |
| Offer | 10–13s | the reason to act now: price, drop date, discount | `price` or `badge` |
| Endcard | 13–15s | logo, handle | `endcard` |

The hook has no title. A title on the first frame is an advert; an image on the
first frame is a film. The title lands when the viewer has already decided to
keep watching.

### 6-second cut-down

Hook 0–1s · Product 1–3.5s · Offer 3.5–5s · Endcard 5–6s. One graphic in the
middle, one at the end. Nothing else fits.

### 30-second lookbook

Three 8-second movements, each its own location or look, each with one
`lower_third`. No price. Endcard at 27s. The grade carries this, not the
graphics — a lookbook with busy motion graphics is a catalogue.

### Campaign key spot

Opens on the key visual held still for 1.5s with the headline already resolved,
then breaks into the cut. The reverse of the 15-second structure, and it only
works when the key visual is genuinely strong.

## Cut rhythm

**Cut on movement.** If a shot has a push, cut while it is still pushing. A
cut that lands after the motion settles feels like the clip ran out — because
it did.

**Match or oppose, do not drift.** Two consecutive shots should either continue
a direction (both drifting left) or clearly oppose it (left then right). Two
shots drifting *almost* the same way looks like a mistake.

**Scale changes between cuts.** Wide to detail, detail to wide. Two similar
framings back to back read as the same shot stuttering, which is the most
common failure with generated footage — clips from one prompt look alike.
`mirror: true` on a reused clip buys one more cut out of it.

**Cut to the music if there is music.** Find the beat:

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 music.mp3
```

Then count bars: at 120 BPM a bar is 2.0s, at 100 BPM 2.4s, at 90 BPM 2.67s.
Put the hero on a bar line and the price on the next one. If the music has an
obvious drop, the hook ends there.

## Where graphics land in the shot

A graphic set to a shot's start appears with the cut, which is loud. Offsetting
it by 0.15–0.25s lets the image register first, then the type arrives. That
small delay is most of the difference between graphics that feel designed and
graphics that feel stamped on.

Use `tail` so a graphic clears before the cut rather than being chopped by it:

```json
{"kind": "hero", "shot": 1, "offset": 0.18, "tail": 0.25, "lines": ["NOVÁ"]}
```

Leave at least 0.4s of footage with no graphic on it between two graphics.
Without that gap the spot reads as a slide deck.

## Audio

Music does most of the emotional work and costs nothing to change. Lay it
first if the edit is being cut to it; lay it last if the cut is already locked.

`fade_out` should be at least 0.8s — music that stops dead at the end of a
spot is the single most common amateur tell.

One sound effect, at most, and only on a real moment: the flash, the price
landing, the endcard. `audio.sfx` takes a list with `t` and `gain`.

## Checking the result

Pull frames at the moments graphics appear and read them:

```bash
ffmpeg -ss 4.2 -i out/name_9x16.mp4 -frames:v 1 check.png
```

Ask of each: is the type legible against what is behind it, is anything
colliding, does the frame look composed or does it look like a title landed on
a random frame.

Then check the 16:9 separately. A composition built in 9:16 loses its top and
bottom there, and a `lower-center` graphic that sits perfectly in vertical can
end up crowding the bottom edge in wide.
