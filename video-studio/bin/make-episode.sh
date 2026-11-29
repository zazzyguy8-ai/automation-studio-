#!/usr/bin/env bash
# usage: bin/make-episode.sh stories/<slug>.json   ->  out/<slug>/<slug>.mp4
set -euo pipefail
cd "$(dirname "$0")/.."
STORY="$1"; SLUG="$(basename "$STORY" .json)"; EP="out/$SLUG"
mkdir -p "$EP"
echo "── $SLUG"
node tools/plan.js "$STORY" "$EP/plan.json"
node tools/frames.js "$EP/plan.json" "$EP/frames" 30
python3 -I tools/make_vo.py "$EP"
TOTAL=$(python3 -I -c "import json;print(json.load(open('$EP/plan.json'))['total'])")
python3 -I tools/make_music.py "$TOTAL" "$EP/music.wav" >/dev/null
python3 -I tools/make_subs.py "$EP"
ffmpeg -v error -y \
  -framerate 30 -i "$EP/frames/f_%05d.png" -i "$EP/music.wav" -i "$EP/vo/vo.wav" \
  -filter_complex "\
[0:v]subtitles=$EP/captions.ass,format=yuv420p[v];\
[2:a]volume=1.25,acompressor=threshold=0.09:ratio=3:attack=6:release=160,asplit=2[v1][v2];\
[1:a]volume=0.42[m];\
[m][v2]sidechaincompress=threshold=0.05:ratio=8:attack=8:release=320[md];\
[md][v1]amix=inputs=2:normalize=0:dropout_transition=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart "$EP/$SLUG.mp4"
rm -rf "$EP/frames" "$EP/vo"/r*.wav "$EP/vo"/f*.wav
python3 -I tools/make_post.py "$EP" > "$EP/post.txt"
echo "✓ $EP/$SLUG.mp4  ($(du -h "$EP/$SLUG.mp4" | cut -f1))"
