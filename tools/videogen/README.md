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
a second file — not a second pipeline.

| style | for | shape |
|---|---|---|
| `ledger-dark` | freight, trades, money explainers | 1920×1080 |
| `story-noir` | vertical second-person stories for TikTok and Reels | 1080×1920 |

To copy a reference video's look, write its tokens and motion into a new style
module and leave everything else alone. `story-noir` is what that looks like in
practice: it was written from a frame-by-frame teardown of a short that did
117.7K likes, and the three things it copies are named at the top of that file
— no hard cuts, a number as the hook, and tension carried by graphic props
(counters, clocks, receipts, news banners, radar maps) rather than by
illustration. That last one is why the look is reachable with no image model in
the loop.

### Vertical scene types

`counter` (counts between two arbitrary values, not up from zero), `clock`
(HH:MM:SS countdown), `doc` (receipt or record, with an alert row), `news`
(breaking-news banner), `chat` (messages landing one by one), `map` (radar with
pins), `headline`, `endcard`. `*Asterisks*` mark accent-coloured words in
`headline` and `endcard` text.

## Burned-in captions

Vertical social video wants a caption on nearly every frame, two to four words
at a time. Set `captions` in the script to switch them on:

```jsonc
"captions": { "maxWords": 4, "maxChars": 22, "emphasis": ["global", "words"] }
```

and per scene, `"emphasis": ["word"]` to paint a word in the accent colour.
Emphasis is data rather than markup inside `narration`, because the narration
string goes to the TTS verbatim and any markup would be read aloud.

Sentence boundaries are measured from audio. Chunk boundaries inside a sentence
are apportioned by character count, because Piper's alignment API returns an
empty list for this voice — see the header of `lib/captions.mjs`. The `.srt`
written for the platform keeps the measured sentence cues, not the chunks.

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

## Music bed

`lib/music.py` synthesises one from nothing — no sample library, no model, no
licence. Switch it on per script:

```jsonc
"music": { "seed": 7, "gain": 0.60 }
```

It is a dark ambient bed in A minor: a detuned sub drone, a filtered triad
pad, a 52 BPM pulse near a resting heart rate, a little air above 5 kHz, and a
filter-opening riser over the last eight seconds. Seeded, so a film always
gets the same bed.

The design constraint is that it must not fight the narration. Speech lives at
roughly 300–3400 Hz; this bed keeps **97.4% of its energy below 300 Hz** and
only 2.3% in the speech band. On top of that, ffmpeg's `sidechaincompress`
ducks it whenever the voice is present.

Why it is there at all: the film measured 4 dB quieter on average than the
social reference it copies, while both peaked at full scale. That looked like
a mastering slip and was not — neither track has silent gaps and `loudnorm`
moved ours by 0.3 dB. The gap was the missing music. With the bed in, the mean
goes from −16.6 to −15.2 dB **while the speech band moves 0.1 dB**, which is
the number that says the bed is filling the gaps between words rather than
climbing onto the voice. `gain: 0.75` reaches −14.3 dB if a listener wants it;
0.60 is the default because nobody in this pipeline can hear the result.

## What this does not do

No stock footage and no upload.

## Lyric videos

A different pipeline, `buildlyric.mjs`, for the format that actually travels
on TikTok: two consistent cartoon characters acting out a song, with the words
landing on the beat.

```bash
node buildlyric.mjs scripts/feelz.json
```

Pieces: `lib/avatar.mjs` (a rigged flat-vector character), `lib/scenery.mjs`
(backgrounds, drawn wider than the frame so the camera can move inside one)
and `lib/lyricfilm.mjs` (shot list, camera, captions, transitions, particles).

**Getting the timings.** Do not type them by hand and do not guess them from
the lyrics. Transcribe the track with word timestamps and use those:

```bash
pip install faster-whisper
export HF_HUB_DISABLE_XET=1   # the xet CDN host is not on the allowlist
```

Then pass the audio to `WhisperModel.transcribe` as a numpy float array, not a
path — the container's `av` build rejects a keyword faster-whisper sends it.
Cross-check anything that does not scan against a larger model before it goes
on screen: `small` heard "it's not the winner", `medium` heard "winter".

Tempo and the beat grid come from an onset envelope and its autocorrelation;
half and double tempo are genuinely ambiguous, so both get reported and a
human picks. For animation the half-time feel is usually the one to bounce to.

**Audio is not baked in.** `"audio"` in a script points at a local file and
produces a PREVIEW, for checking sync. The real post gets its sound added in
the TikTok or Reels editor: that is the licensed route and the one that picks
up a trending sound's distribution. No track is committed to this repository.

### Props are the idea, not decoration

The first cut of the lyric pipeline was ten shots of two characters standing
side by side facing front, and it was dull for exactly that reason. The format
it copies does not work because of its characters - it works because a giant
heart fills the frame on the word "heart" and a door closes on the word
behind. The prop IS the visual idea; the characters react to it.

`lib/props.mjs` holds them (heart, frozen heart, sun, cup, knife, box, clock,
crown, eyes, house, sparkle). A shot asks for one by name:

```jsonc
"props": [{ "type": "knife", "x": -40, "y": 700, "size": 380,
            "at": 1.80, "front": true, "spin": 9 }]
```

`at` is seconds into the shot - put it on the word, not at the start. `front`
puts it over the characters. Props pop in with an overshoot rather than a
fade, because something that fades in has no weight.

A hero word also kicks the camera (a 0.34s overshoot with a decaying shake)
and blips a colour flash in its own colour. A shot whose camera only ever
eases one way reads as a slideshow however good the drawings are.
