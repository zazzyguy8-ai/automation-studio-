"""
Speak every line of a script in one process.

The obvious way to drive Piper is one `python3 -m piper` per line, and it
works, but it reloads a 116 MB model each time: measured at about 2.5 minutes
a line, which makes a nine-scene script a twenty-minute wait before a single
frame is drawn. Loading the voice once and reusing it turns that into one load
plus a short synthesis per line.

Reads a JSON job on stdin, writes one wav per line, prints a JSON manifest with
each line's real duration - which is what the renderer cuts the visuals to.

  synth.py job.json      (or the same JSON on stdin)

  {"model": "...", "config": "...", "length_scale": 1.05,
   "out_dir": "...", "lines": [{"id": "line-000", "text": "..."}]}

The job arrives as a file rather than on a pipe because the asynchronous
execFile in Node ignores its `input` option - that belongs to execFileSync -
so a child told to read stdin waits for an EOF that never comes.
"""

import json
import sys
import wave
from pathlib import Path

from piper_tts import PiperVoice

try:
    from piper_tts import SynthesisConfig
except ImportError:  # older layouts kept it elsewhere
    SynthesisConfig = None


def main() -> int:
    if len(sys.argv) > 1:
        with open(sys.argv[1], encoding="utf-8") as fh:
            job = json.load(fh)
    else:
        job = json.load(sys.stdin)
    out_dir = Path(job["out_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    voice = PiperVoice.load(job["model"], config_path=job.get("config"))

    syn = None
    if SynthesisConfig is not None and job.get("length_scale"):
        try:
            syn = SynthesisConfig(length_scale=float(job["length_scale"]))
        except TypeError:
            # A build whose SynthesisConfig does not take length_scale: the
            # default pace is fine, and silently ignoring it beats crashing.
            syn = None

    results = []
    for line in job["lines"]:
        path = out_dir / f'{line["id"]}.wav'
        with wave.open(str(path), "wb") as wf:
            voice.synthesize_wav(line["text"], wf, syn_config=syn)
        with wave.open(str(path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
        results.append(
            {
                "id": line["id"],
                "path": str(path),
                "duration": frames / float(rate) if rate else 0.0,
            }
        )

    json.dump({"lines": results}, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
