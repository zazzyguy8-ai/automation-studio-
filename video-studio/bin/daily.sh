#!/usr/bin/env bash
# Build the next N unbuilt stories. usage: bin/daily.sh [count]
set -euo pipefail
cd "$(dirname "$0")/.."
N="${1:-2}"; built=0
for f in stories/*.json; do
  slug="$(basename "$f" .json)"
  [ -f "out/$slug/$slug.mp4" ] && continue
  bash bin/make-episode.sh "$f"
  built=$((built+1))
  [ "$built" -ge "$N" ] && break
done
if [ "$built" -eq 0 ]; then
  echo "nothing new to build — every story in stories/ already has a video in out/"
  exit 3
fi
echo "built $built episode(s)"
