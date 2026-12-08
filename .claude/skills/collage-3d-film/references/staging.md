# Staging a collage film

## Acts, not shots

A collage film is built as a handful of self-contained 3D scenes, each with
one camera move and one idea, rendered separately and cut together. Acts,
not shots: a shot is a framing, an act is a place the film visits.

Separate scenes matter practically as well as creatively. Each renders on
its own, so a bad act is re-rendered alone; each has its own object budget,
so the heavy one does not slow the light ones; and the cut between them is
decided in the edit rather than baked into a camera path.

Four to seven acts fills thirty seconds. Fewer and it is a loop; more and
nothing gets time to land.

## A structure that works

The six-act shape used in `build_example.py`, with the job each act does:

| act | length | what happens | why it is there |
|---|---|---|---|
| **open** | 4–5s | one or two elements arrive in near-dark | establishes the world as a place, not a feed |
| **fall** | 6s | camera travels hard through scattered artwork | the parallax statement; shows everything at once |
| **centre** | 6s | one artwork fills the frame, things move across it | the emotional beat; the only act that is still |
| **lift** | 7–8s | camera turns away and finds something above | the release; where the one bright idea goes |
| **impact** | 4–5s | objects tumble past, a mark lands | the hook that gets rewatched |
| **close** | 4–5s | the opening element returns and goes out | makes it a film rather than a sequence |

The symmetry between **open** and **close** does most of the work. Whatever
arrives first should be the last thing to leave.

## Camera

One move per act, and commit to it. A camera that pushes *and* drifts *and*
rolls reads as handheld noise.

| move | how | reads as |
|---|---|---|
| push | translate toward the subject | attention narrowing |
| travel | translate along an axis past objects | journey, scale |
| tilt | rotate up or down | discovery — the only move that can reveal |
| drift | small lateral translate | unease, breathing |
| settle | ease-out into a hold | arrival |

Ease matters more than distance. Linear motion is the second clearest tell
of a 3D render after pure black. Ease in and out of every camera move;
ease-out alone on anything that enters.

Keep the camera's own movement small and let depth do the work. Moving
1.5 units toward a plane 5 units away is a large push; it only looks small
in a top view.

## Density

Judge density from a contact sheet, never from a single frame.

- **Too empty** is the usual first draft: large black areas with one small
  element adrift. Fix by scaling elements up, not by adding more.
- **Too dense** is the usual overcorrection: every frame full edge to edge,
  nothing legible. Fix by removing objects, not by shrinking them.
- The useful middle is roughly **one element that owns the frame, two or
  three that support it, and the rest as depth cues.**

In a travel act, spacing along the axis of travel matters more than count.
Objects evenly spaced read as a corridor; clustered with gaps read as
places passed through.

### Sample the middle of an act, not just its ends

Density is not one number per act, it is a curve, and the hole is always
in the middle. The stars act of this film was staged as "the camera lifts
off the collage wall into a sky of constellations". Both ends were right:
frame 1 was the wall, frame 180 was a full sky. Between them the tilt
cleared the wall out of the bottom of the frame by about frame 40, and the
stars did not finish fading in until about frame 90 — two and a half
seconds of near-black in the middle of a thirty-second film, which on a
feed is exactly where a viewer leaves.

Nothing in the code looks wrong. It is only visible in a contact sheet
sampled **every half second through the act**, not at the start and end.
Pull that sheet for every act before you commit to a full render.

### Overlap every hand-off

When one group of elements leaves the frame and another arrives, the two
must overlap. The fix in that act was three changes, none of them clever:

- hold the departing wall longer by adding a middle camera key, so the
  tilt starts slow and accelerates rather than clearing the frame at once
- start the arriving elements far earlier (`t0` from frames 26-118 down to
  2-80) so the first of them are up while the wall is still there
- let a third of them sit **below** the camera's starting angle, so they
  are in frame from the first second instead of waiting for the tilt

The rule: at no point should the only thing in the frame be the thing that
is leaving. Something must already be arriving.

## Letting an element be a character

The difference between collage animation and a slideshow with effects is
that some elements behave like they want something.

- **arrive one at a time** rather than together — stagger by 0.3–0.8s
- **overshoot and settle** — scale to 1.08, then back to 1.0 over ~0.25s
- **react to the camera** — an element that drifts toward the lens as the
  camera approaches reads as aware of it
- **repeat with meaning** — the element that opens the film and closes it
  is a character; the same element used four times at random is wallpaper

Give exactly one element the overshoot. If everything pops, nothing does.

## Using a symbol as a field

Taking one small element and instancing it many times at different depths —
a symbol as stars, a hand as a crowd, a letter as rain — is the cheapest
way to make a frame feel designed. Three rules:

1. **Big enough to read.** If the viewer cannot tell what the symbol is, it
   is a white dot and any dot would do. Scale with distance so distant ones
   stay legible: `size = base * (distance / reference)`.
2. **Vary brightness more than size.** Varied emission reads as depth;
   varied size alone reads as random.
3. **Keep the glow smaller than the symbol.** A glow sprite larger than
   what it surrounds swallows it. Roughly 1.2x the symbol, low strength.

## Timing to music

Work on a bar grid from the start. At 24 fps:

| tempo | beat | bar |
|---|---|---|
| 80 BPM | 18 frames (0.75s) | 72 frames (3.0s) |
| 90 BPM | 16 frames (0.67s) | 64 frames (2.67s) |
| 100 BPM | 14.4 frames (0.6s) | 58 frames (2.4s) |
| 120 BPM | 12 frames (0.5s) | 48 frames (2.0s) |

Give each act a whole number of bars and the cuts land musically even
before anyone has heard the track against it. State the assumed tempo when
delivering: if it is wrong, only the act lengths change, and those are one
number each.

Transitions shorten the timeline. A 0.5s dissolve means every later cut
moves half a second earlier — so when a film is cut to music, prefer hard
cuts and spend the one dissolve where a half-second drift does not matter.

## Delivering without the music

A track that cannot be licensed is normal for this kind of edit, and it is
not a blocker: TikTok and Reels attach the official sound in the app, over
silent video. Deliver silent, at the right length, with a cue sheet of
where each act starts, so the sync can be checked in one pass.
