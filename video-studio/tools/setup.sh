#!/usr/bin/env bash
# One-time install of everything a fresh container needs.
set -euo pipefail
cd "$(dirname "$0")/.."
apt-get update -qq && apt-get install -y -qq fonts-montserrat >/dev/null
pip install -q piper-tts
npm install --silent --no-audit --no-fund
mkdir -p voices
if [ ! -f voices/en-us-ryan-high.onnx ]; then
  curl -sL -o /tmp/voice.tar.gz \
    "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-us-ryan-high.tar.gz"
  tar xzf /tmp/voice.tar.gz -C voices && rm -f /tmp/voice.tar.gz
fi
echo "setup ok: $(ls voices/*.onnx)"
