#!/usr/bin/env bash
# 1) snímky  2) MP4 pre Instagram Reels
set -e
node render.js
ffmpeg -y -framerate 60 -i frames/f_%05d.jpg -i audio.m4a \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -c:a aac -b:a 192k -ar 44100 -movflags +faststart -shortest \
  friedmann-reel.mp4
echo "hotovo -> friedmann-reel.mp4"
