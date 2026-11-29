# Video studio — the reselling channel factory

Everything in this folder turns a short JSON story into a finished vertical
video: 3D animation, English voiceover, music and burned-in captions. No
external render service, no stock footage, no licensed music — it is all
generated here, so every clip is ours to post.

```bash
bash tools/setup.sh                                  # once per machine
bash bin/make-episode.sh stories/price-shock-hoodie.json
bash bin/daily.sh 2                                  # build the next 2 unbuilt stories
```

Output per episode, in `out/<slug>/`:

| file | what it is |
|---|---|
| `<slug>.mp4` | 720×1280, 30 fps, H.264 + AAC, loudness-normalised to −14 LUFS |
| `post.txt` | the caption, the affiliate link from `channel.json` (or `$KAKOBUY_LINK`), hashtags |
| `plan.json` | the resolved timeline — beat windows, line timings |

## How it fits together

```
stories/<slug>.json
      │  tools/plan.js          beats + lines  ->  absolute timeline
      ▼
out/<slug>/plan.json
      │
      ├─ tools/frames.js        three.js in headless Chromium -> PNG frames
      ├─ tools/make_vo.py       Piper neural TTS, each line fitted to its slot
      ├─ tools/make_music.py    the backing track, synthesised from scratch
      ├─ tools/make_subs.py     word-by-word .ass captions
      └─ tools/make_post.py     the upload caption
      ▼
   ffmpeg  ->  out/<slug>/<slug>.mp4
```

## The cast and the sets

`src/character.js` builds the mascot: colours, headgear and seven faces
(`neutral happy shocked smug angry money tired`), with a pose API for arms,
legs, head and lean. `src/sets.js` holds the shop, the street, the
warehouse, the front door and the outro, plus the two supporting characters.
`src/beats.js` is the shot library — each beat is a camera move plus
animation, parameterised so the same shot serves many stories.

To write a new episode, see [AUTHORING.md](AUTHORING.md). To change how the
mascot looks, edit `HERO` at the top of `src/sets.js` — every episode follows.

## Publishing

`bin/daily.sh` only builds. Uploading runs from a Claude session with the
Composio connectors, because that is where the Instagram and TikTok
credentials live:

- **Instagram** — Graph API, needs a Business or Creator account. Posts as a Reel.
- **TikTok** — Content Posting API. Until a TikTok developer app passes
  review it can only post privately, so episodes go out for manual approval
  instead of being published automatically.

## Requirements

ffmpeg, Node 18+, Python 3, and the Chromium that ships with Playwright.
`tools/setup.sh` installs the rest: the Montserrat fonts, Piper, and the
voice model (not committed — 60 MB).
