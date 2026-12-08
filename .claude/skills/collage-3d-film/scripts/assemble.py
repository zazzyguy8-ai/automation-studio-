#!/usr/bin/env python3
"""
assemble.py - acts -> one film.

Flattens each act's RGBA sequence onto the base black, writes the edit spec,
hands it to the cinematic-motion-edit renderer for the cuts and the type,
then puts the whole thing through the look pass.

    python3 assemble.py --root <art dir> --out <dir>
"""
import argparse, json, os, subprocess, sys, shlex

SKILL = "/home/user/automation-studio-/.claude/skills/cinematic-motion-edit"
BASE = "0x07070a"
FPS = 24

ACTS = [
    # name, transition out of it
    ("eyes",  "cut"),
    ("fall",  "cut"),
    ("face",  {"type": "dissolve", "dur": 0.5}),
    ("stars", "cut"),
    ("cards", "cut"),
    ("end",   "cut"),
]


def run(cmd, label):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode:
        print(" ".join(shlex.quote(c) for c in cmd))
        print("\n".join(p.stderr.strip().splitlines()[-18:]))
        sys.exit(f"failed: {label}")
    return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--out", default="out")
    ap.add_argument("--skip-flatten", action="store_true")
    ap.add_argument("--skip-look", action="store_true")
    a = ap.parse_args()

    root = os.path.abspath(a.root)
    out = os.path.abspath(a.out)
    mid = os.path.join(out, "acts")
    os.makedirs(mid, exist_ok=True)

    # 1. each act: RGBA frames -> an opaque intermediate
    for name, _ in ACTS:
        src = os.path.join(root, "render", name)
        n = len([f for f in os.listdir(src) if f.endswith(".png")])
        dst = os.path.join(mid, f"{name}.mp4")
        if a.skip_flatten and os.path.exists(dst):
            print(f"  {name:<6} kept  ({n} frames)")
            continue
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
             "-framerate", str(FPS), "-i", os.path.join(src, "f%04d.png"),
             "-f", "lavfi", "-i", f"color=c={BASE}:s=1080x1920:r={FPS}",
             "-filter_complex",
             "[1:v][0:v]overlay=shortest=1,format=yuv420p[v]",
             "-map", "[v]", "-frames:v", str(n),
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
             "-pix_fmt", "yuv420p", dst], f"flatten {name}")
        print(f"  {name:<6} {n:>3} frames -> {os.path.basename(dst)}")

    # 2. the edit spec. Type is deliberately sparse: the artwork already
    #    carries typography of its own, and piling more on top cheapens it.
    spec = {
        "name": "star-shopping",
        "fps": FPS,
        "ratios": ["9:16"],
        "grade": "none",
        "theme": {
            "display": "JetBrains Mono",
            "body": "JetBrains Mono",
            "mono": "JetBrains Mono",
            "ink": "#0D0D0D",
            "paper": "#EDE6D8",
            "accent": "#B3271E",
        },
        "stills": ["%6", "%22", "%38", "%52", "%68", "%83", "%96"],
        "shots": [
            {"src": os.path.join(mid, f"{n}.mp4"), "dur": None,
             "move": "still", "trans": t}
            for n, t in ACTS
        ],
        "graphics": [
            {"kind": "hero", "shot": 1, "offset": 1.15, "tail": 1.0,
             "lines": ["STAR", "SHOPPING"], "size": 118, "track": 14,
             "blur_in": True, "reveal": 0.5, "stagger": 0.14,
             "fade_out": 0.5},
            {"kind": "rule", "shot": 1, "offset": 1.6, "tail": 1.1,
             "width": 0.30, "pos": "center", "dy": 0.125, "accent": True,
             "thickness": 4},
            {"kind": "kicker", "shot": 3, "offset": 4.6, "tail": 0.4,
             "text": "LIL PEEP / STAR SHOPPING", "pos": "bottom-center",
             "size": 22, "track_from": 9, "track_to": 4, "fade_in": 0.6,
             "fade_out": 0.6},
            {"kind": "kicker", "shot": 5, "offset": 1.7, "tail": 0.7,
             "text": "FRIEDMANN MEDIA", "pos": "bottom-center",
             "size": 24, "track_from": 14, "track_to": 7, "fade_in": 0.5,
             "fade_out": 0.8},
        ],
    }
    # real durations from the flattened acts
    for s in spec["shots"]:
        d = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", s["src"]], capture_output=True, text=True)
        s["dur"] = round(float(d.stdout.strip()), 4)

    spec_path = os.path.join(out, "star-shopping.json")
    with open(spec_path, "w") as fh:
        json.dump(spec, fh, indent=2)
    print(f"\n  spec -> {spec_path}")

    # 3. cut it together and burn the type
    run(["python3", os.path.join(SKILL, "scripts", "render.py"),
         spec_path, "-o", out, "--no-stills"], "assembly")
    cut = os.path.join(out, "star-shopping_9x16.mp4")

    # 4. the look
    final = os.path.join(out, "STAR-SHOPPING.mp4")
    if a.skip_look:
        print("  (look pass skipped)")
        return
    run(["python3", os.path.join(root, "tools", "look.py"), cut, final,
         "--ov", os.path.join(root, "ov"), "--fps", str(FPS)], "look pass")
    dur = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", final], capture_output=True, text=True).stdout.strip()
    print(f"\n  FINAL {final}  {float(dur):.2f}s  "
          f"{os.path.getsize(final)/1e6:.1f} MB")


if __name__ == "__main__":
    main()
