#!/usr/bin/env python3
"""
inventory.py - first look at a folder of source clips.

Prints what every clip is (length, size, fps, audio), then writes a contact
sheet per clip so the footage can actually be looked at before any edit is
planned. Run this before writing a spec, every time.

    python3 inventory.py footage/ -o review/
    python3 inventory.py footage/ -o review/ --grid 6
"""
import argparse
import json
import os
import subprocess
import sys

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}


def probe(path):
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json",
         "-show_format", "-show_streams", path],
        capture_output=True, text=True)
    if p.returncode != 0:
        return None
    d = json.loads(p.stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    if not v:
        return None
    try:
        n, den = v.get("avg_frame_rate", "0/1").split("/")
        fps = float(n) / float(den) if float(den) else 0.0
    except Exception:
        fps = 0.0
    return {
        "w": int(v["width"]), "h": int(v["height"]),
        "dur": float(d["format"].get("duration") or 0),
        "fps": fps, "codec": v.get("codec_name", "?"),
        "audio": a is not None,
    }


def ratio_name(w, h):
    r = w / h if h else 0
    for name, val in (("9:16", 0.5625), ("4:5", 0.8), ("1:1", 1.0),
                      ("16:9", 1.7778), ("2.39", 2.39)):
        if abs(r - val) < 0.04:
            return name
    return f"{r:.2f}:1"


def sheet(path, info, out, grid):
    """A row of evenly spaced frames, so the clip's content is visible."""
    n = grid
    dur = info["dur"]
    if dur <= 0:
        return None
    times = [dur * (i + 0.5) / n for i in range(n)]
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    for t in times:
        cmd += ["-ss", f"{t:.3f}", "-i", path]
    parts = [f"[{i}:v]scale=360:-2,setsar=1[t{i}]" for i in range(n)]
    parts.append("".join(f"[t{i}]" for i in range(n)) + f"hstack={n}[o]")
    cmd += ["-filter_complex", ";".join(parts), "-map", "[o]",
            "-frames:v", "1", out]
    p = subprocess.run(cmd, capture_output=True, text=True)
    return out if p.returncode == 0 else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("-o", "--out", default="review")
    ap.add_argument("--grid", type=int, default=5,
                    help="frames per contact sheet")
    args = ap.parse_args()

    files = []
    for root, _, names in os.walk(args.folder):
        for nm in sorted(names):
            ext = os.path.splitext(nm)[1].lower()
            if ext in VIDEO_EXT or ext in IMAGE_EXT:
                files.append(os.path.join(root, nm))
    if not files:
        raise SystemExit(f"no video or image files under {args.folder}")

    os.makedirs(args.out, exist_ok=True)
    total = 0.0
    rows = []
    print(f"{'file':<34}{'size':<12}{'ratio':<8}{'len':>7}  {'fps':>5}  audio")
    print("-" * 78)
    for f in files:
        info = probe(f)
        if not info:
            print(f"{os.path.basename(f):<34}unreadable")
            continue
        total += info["dur"]
        name = os.path.basename(f)
        print(f"{name:<34}{info['w']}x{info['h']:<6}"
              f"{ratio_name(info['w'], info['h']):<8}"
              f"{info['dur']:>6.2f}s  {info['fps']:>5.1f}  "
              f"{'yes' if info['audio'] else 'no'}")
        rows.append((f, info))
        if info["dur"] > 0.2:
            out = os.path.join(
                args.out, os.path.splitext(name)[0] + "_sheet.jpg")
            sheet(f, info, out, args.grid)

    print("-" * 78)
    print(f"{len(rows)} clips, {total:.1f}s of footage total")
    print(f"contact sheets in {os.path.abspath(args.out)}")
    print("\nLook at the sheets before planning the edit. For each clip note:\n"
          "  the one second that is strongest, and whether the frame has a\n"
          "  quiet area where type can live without covering the product.")


if __name__ == "__main__":
    main()
