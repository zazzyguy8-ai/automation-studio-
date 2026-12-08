#!/usr/bin/env python3
"""
palette.py - read a reference video's colour and contrast, so a grade can be
matched to it instead of guessed at.

    python3 palette.py reference.mp4
    python3 palette.py reference.mp4 --colors 8 --samples 12

Prints the dominant colours as hex, plus average luma and saturation, and
where the blacks and whites actually sit. Use it on reference clips before
writing a style preset.
"""
import argparse
import subprocess
import sys
from collections import Counter


def frames_rgb(path, samples, size=64):
    """Evenly spaced frames, downscaled, as raw RGB bytes."""
    dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.strip() or 0)
    if dur <= 0:
        raise SystemExit(f"cannot read duration of {path}")
    out = []
    for i in range(samples):
        t = dur * (i + 0.5) / samples
        p = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path,
             "-frames:v", "1", "-vf", f"scale={size}:{size}",
             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True)
        if p.returncode == 0 and p.stdout:
            out.append(p.stdout)
    if not out:
        raise SystemExit(f"could not sample frames from {path}")
    return out


def quantise(px, step=24):
    return tuple((c // step) * step + step // 2 for c in px)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--colors", type=int, default=6)
    ap.add_argument("--samples", type=int, default=10)
    args = ap.parse_args()

    buffers = frames_rgb(args.video, args.samples)
    counts = Counter()
    lum, sat, n = 0.0, 0.0, 0
    lows, highs = [], []
    for buf in buffers:
        fl = []
        for i in range(0, len(buf) - 2, 3):
            r, g, b = buf[i], buf[i + 1], buf[i + 2]
            counts[quantise((r, g, b))] += 1
            y = 0.2126 * r + 0.7152 * g + 0.0722 * b
            mx, mn = max(r, g, b), min(r, g, b)
            s = (mx - mn) / mx if mx else 0.0
            lum += y
            sat += s
            n += 1
            fl.append(y)
        fl.sort()
        lows.append(fl[int(len(fl) * 0.02)])
        highs.append(fl[int(len(fl) * 0.98)])

    print(f"\n{args.video}")
    print(f"  sampled {len(buffers)} frames\n")
    print("  dominant colours")
    for (r, g, b), c in counts.most_common(args.colors):
        pct = 100.0 * c / n
        print(f"    #{r:02X}{g:02X}{b:02X}   {pct:5.1f}%")
    print()
    print(f"  average luma        {lum / n:6.1f} / 255"
          f"   ({'dark' if lum / n < 85 else 'bright' if lum / n > 150 else 'mid'})")
    print(f"  average saturation  {100 * sat / n:6.1f}%"
          f"   ({'muted' if sat / n < 0.25 else 'saturated' if sat / n > 0.45 else 'natural'})")
    print(f"  black point         {sum(lows) / len(lows):6.1f}"
          f"   ({'lifted - film look' if sum(lows) / len(lows) > 18 else 'crushed'})")
    print(f"  white point         {sum(highs) / len(highs):6.1f}"
          f"   ({'rolled off' if sum(highs) / len(highs) < 235 else 'clipping'})")
    print("\n  A lifted black point with muted saturation is the editorial /")
    print("  warm_film family. A crushed black point with high contrast is")
    print("  night or lux. Match the grade to these numbers, then compare.\n")


if __name__ == "__main__":
    main()
