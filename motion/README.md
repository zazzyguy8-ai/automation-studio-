# Friedmann Media — Motion Reel (15 s)

Generovaný motion-graphics spot. Všetko je kód: žiadny After Effects.
Farby sú invertovaná paleta webu friedmann-media.com (krémové pozadie, olivová + limetková zelená).

## Výstupy (`out/`)
| súbor | použitie |
|---|---|
| `friedmann-motion_16x9_1080p.mp4` | showreel, YouTube, prezentácia |
| `friedmann-motion_9x16_1080x1920.mp4` | TikTok / Reels / Stories |
| `friedmann-motion_web-hero_720p-silent.mp4` | hero loop na webe (bez zvuku, 1.3 MB) |

## Scenár
| čas | scéna |
|---|---|
| 0.0–2.1 | logo ignition — monogram, ring, wordmark, typewriter |
| 2.1–4.2 | kinetická typografia: SPOTY / LOOKBOOKY / B-ROLL / ZNAČKA |
| 4.2–6.4 | card collage + push do jednej karty |
| 6.4–8.5 | radial speed burst + payoff "RÝCHLO. ČISTO. NA MIERU." |
| 8.5–11.0 | grid "ČO VIEM DODAŤ" (8 služieb) + zoom do dlaždice |
| 11.0–12.8 | kruhový reveal s počítadlami |
| 12.8–15.0 | end lockup + CTA "NAPÍŠTE MI" s kurzorom |

## Paleta
`#F4F3E9` krém · `#2C3620` atrament · `#4E6330` stredná · `#A8CC38` limetka · `#C6E25A` svetlá

## Render
```bash
cd src
npm i playwright            # Chromium musí byť k dispozícii
mkdir -p frames framesv
node render.js              # 16:9  -> frames/
FMT=v node render.js        # 9:16  -> framesv/
python3 sound.py            # -> audio.wav (numpy + scipy)
ffmpeg -framerate 30 -i frames/%04d.png -i audio.wav \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest reel.mp4
```

Texty, časovanie a farby sú na vrchu `part1.js` a v jednotlivých `S1..S7` funkciách
v `part2.js` / `part3.js`. Zvuk je celý syntetizovaný v `sound.py` (sub-basy, whooshe,
clicky, riser, reverb), zmixovaný na −14 LUFS.
