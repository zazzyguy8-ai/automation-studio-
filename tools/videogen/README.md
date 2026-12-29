# videogen

Turns a JSON script into a finished, narrated video. Nothing in the loop costs
money and nothing is uploaded to a generation service.

```bash
node build.mjs scripts/freight-class-2025-change.json
```

| stage | what does it | cost |
|---|---|---|
| narration | Piper, a neural TTS model running locally | free |
| visuals | HTML + CSS, scrubbed frame by frame with the bundled Chromium | free |
| assembly | ffmpeg | free |
| thumbnail | the same renderer, one frozen frame | free |

The only network call is a one-off ~116 MB voice download, cached in
`~/.cache/videogen-voices` and never committed.

## Why it is a machine and not a template

Two decisions do the work.

**The voice sets the timing, not the other way round.** Every line is spoken
first, and each scene's real duration is measured from its own audio. The
visuals are then cut to those measurements. Nobody times a scene by hand, and
narration is never clipped mid-word or left hanging over a dead screen. A scene
can ask to be longer than its line (`minDuration`) but never shorter.

**Rendering is deterministic.** There is no CSS transition and no
`requestAnimationFrame` anywhere. `renderFrame(t)` paints exactly the same
pixels whether it is called first or thousandth, which is what lets a
screenshot loop stand in for a video encoder — and what makes a frame
reproducible when something looks wrong.

## Writing a script

```jsonc
{
  "slug": "my-video",
  "style": "ledger-dark",
  "resolution": [1920, 1080],
  "fps": 30,
  "scenes": [
    {
      "narration": "What the voice says.",
      "minDuration": 9,              // optional floor, in seconds
      "visual": { "type": "title", "kicker": "Topic", "text": "...", "sub": "..." }
    }
  ],
  "thumbnail": { "type": "compare", "...": "..." }   // optional
}
```

Scene types: `title`, `bullets`, `stat` (counts up), `table`, `compare`,
`quote`, `end`. Each reveals its parts in sequence, paced by the style.

## Styles

A style is one file in `lib/styles/`: a token set, a stylesheet, and a motion
grammar. The pipeline never knows what a video looks like, so a second look is
a second file — not a second pipeline. `ledger-dark` is built for freight,
trades and money: dark ground, one amber accent, tabular numerals, motion that
settles rather than bounces.

To copy a reference video's look, write its tokens and motion into a new style
module and leave everything else alone.

## Checking the result

Every build writes `out/<slug>-contact.jpg`, a 6×4 contact sheet of the whole
film. Look at it. A CSS specificity slip once left an end card painted over
every frame of a finished video and the sheet is what showed it — faster and
more reliable than scrubbing the mp4.

## Performance note

Piper is driven through `lib/synth.py`, which loads the voice once and speaks
every line in that one process. Spawning `python3 -m piper` per line instead
reloads the 116 MB model each time: measured at about 2.5 minutes **a line**,
against 19 seconds for nine lines batched. Roughly a 70× difference, so the
batching is not an optimisation to skip.

A 90-second 1080p film takes about two minutes end to end, almost all of it
frame capture (~30 fps).

## What this does not do

No music bed, no stock footage, no captions file, and no upload. Captions and
an SRT would be straightforward — the timeline already holds exact per-scene
start and end times.
