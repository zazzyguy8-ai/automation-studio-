#!/usr/bin/env python3
"""
render.py - assemble one edit spec into finished deliverables.

Reads a JSON edit spec, renders every shot to a normalised intermediate,
chains the transitions, burns the motion graphics (built by mg.py), lays the
audio, and writes one master per aspect ratio plus the still frames.

    python3 render.py spec.json -o out/            # everything in the spec
    python3 render.py spec.json -o out/ --ratio 9:16 --draft

--draft halves the resolution and uses a fast preset: use it while iterating,
then re-run without it for delivery.
"""
import argparse
import json
import os
import re
import shlex
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mg  # noqa: E402

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp"}

RATIOS = {
    "9:16": (1080, 1920),
    "4:5":  (1080, 1350),
    "1:1":  (1080, 1080),
    "16:9": (1920, 1080),
    "2.39": (1920, 804),
}

# ------------------------------------------------------------------- grading
# Each preset is a filter fragment applied per shot, before the graphics.
GRADES = {
    "none": "",
    # neutral but with a film-ish toe; safe default for product
    "clean": "eq=contrast=1.06:saturation=1.02,unsharp=3:3:0.35:3:3:0.0",
    # washed highlights, lifted blacks, slightly desaturated - editorial print
    "editorial": (
        "curves=r='0/0.045 0.25/0.26 0.75/0.77 1/0.97':"
        "g='0/0.042 0.25/0.255 0.75/0.765 1/0.965':"
        "b='0/0.055 0.25/0.26 0.75/0.75 1/0.94',"
        "eq=saturation=0.92:contrast=1.03,"
        "unsharp=3:3:0.3:3:3:0.0"
    ),
    # warm, soft, grainy - lifestyle / apparel
    "warm_film": (
        "colortemperature=temperature=5200,"
        "curves=r='0/0.05 0.5/0.54 1/0.98':g='0/0.04 0.5/0.5 1/0.96':"
        "b='0/0.06 0.5/0.47 1/0.93',"
        "eq=saturation=0.97:contrast=1.05"
    ),
    # cool, contrasty, crushed - streetwear / night
    "night": (
        "curves=r='0/0.02 0.5/0.46 1/0.95':g='0/0.025 0.5/0.48 1/0.96':"
        "b='0/0.06 0.5/0.55 1/1.0',"
        "eq=saturation=0.88:contrast=1.14"
    ),
    # high-key, bright, airy - beauty / skincare
    "highkey": (
        "curves=all='0/0.06 0.3/0.38 0.7/0.8 1/1.0',"
        "eq=saturation=0.95:contrast=0.98,"
        "unsharp=5:5:0.4:5:5:0.0"
    ),
    # strong contrast + saturation - jewellery, metal, leather
    "lux": (
        "curves=all='0/0.0 0.25/0.2 0.75/0.82 1/1.0',"
        "eq=saturation=1.08:contrast=1.1,"
        "unsharp=5:5:0.6:5:5:0.0"
    ),
}

LOOKS = {
    # optional extras, stacked after the grade
    "grain_light": "noise=alls=5:allf=t+u",
    "grain":       "noise=alls=11:allf=t+u",
    "vignette":    "vignette=angle=PI/5",
    "vignette_soft": "vignette=angle=PI/7",
    "bloom": ("split[bl_a][bl_b];[bl_b]gblur=sigma=22[bl_c];"
              "[bl_a][bl_c]blend=all_mode=screen:all_opacity=0.22"),
    "halation": ("split[hl_a][hl_b];[hl_b]lutrgb=g=val*0.4:b=val*0.2,"
                 "gblur=sigma=30[hl_c];"
                 "[hl_a][hl_c]blend=all_mode=screen:all_opacity=0.18"),
    "soft": "gblur=sigma=0.6",
}

XFADE = {
    "dissolve": "fade",
    "fade": "fade",
    "fadeblack": "fadeblack",
    "fadewhite": "fadewhite",
    "whip_left": "slideleft",
    "whip_right": "slideright",
    "whip_up": "slideup",
    "whip_down": "slidedown",
    "wipe_left": "wipeleft",
    "wipe_right": "wiperight",
    "wipe_up": "wipeup",
    "smooth_left": "smoothleft",
    "smooth_right": "smoothright",
    "smooth_up": "smoothup",
    "circle": "circleopen",
    "blur": "hblur",
    "pixel": "pixelize",
    "radial": "radial",
    "squeeze": "squeezev",
    "zoom": "zoomin",
}


def run(cmd, label=""):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        tail = "\n".join(p.stderr.strip().splitlines()[-25:])
        raise SystemExit(
            f"\nffmpeg failed{(' during ' + label) if label else ''}:\n"
            f"  {' '.join(shlex.quote(c) for c in cmd)}\n\n{tail}\n"
        )
    return p


def probe(path):
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json",
         "-show_format", "-show_streams", path],
        capture_output=True, text=True,
    )
    if p.returncode != 0:
        raise SystemExit(f"cannot probe {path}:\n{p.stderr.strip()}")
    d = json.loads(p.stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    dur = float(d["format"].get("duration") or (v or {}).get("duration") or 0)
    return {
        "w": int(v["width"]) if v else 0,
        "h": int(v["height"]) if v else 0,
        "dur": dur,
        "has_audio": a is not None,
        "fps": eval_fps((v or {}).get("avg_frame_rate", "0/0")),
    }


def eval_fps(frac):
    try:
        n, d = frac.split("/")
        return float(n) / float(d) if float(d) else 0.0
    except Exception:
        return 0.0


def is_image(path):
    return os.path.splitext(path)[1].lower() in IMAGE_EXT


# ------------------------------------------------------------ camera moves

def move_chain(move, W, H, dur, fps, amount=None):
    """Filter fragment that frames the source to WxH and gives it motion."""
    cover = (f"scale=w={W}:h={H}:force_original_aspect_ratio=increase:"
             f"flags=lanczos,crop={W}:{H}")
    if move in (None, "", "still", "lock"):
        return cover

    a = float(amount) if amount is not None else None
    frames = max(2, int(round(dur * fps)))

    if move in ("push", "push_in", "zoom_in"):
        z = a if a else 1.09
        big = (f"scale=w={W*2}:h={H*2}:force_original_aspect_ratio=increase:"
               f"flags=lanczos,crop={W*2}:{H*2}")
        return (f"{big},zoompan=z='1+({z}-1)*on/{frames}':d=1:"
                f"x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':s={W}x{H}:fps={fps}")

    if move in ("pull", "pull_out", "zoom_out"):
        z = a if a else 1.09
        big = (f"scale=w={W*2}:h={H*2}:force_original_aspect_ratio=increase:"
               f"flags=lanczos,crop={W*2}:{H*2}")
        return (f"{big},zoompan=z='{z}-({z}-1)*on/{frames}':d=1:"
                f"x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':s={W}x{H}:fps={fps}")

    # lateral / vertical drift: oversize, then slide the crop window
    over = a if a else 1.14
    SW, SH = int(W * over), int(H * over)
    base = (f"scale=w={SW}:h={SH}:force_original_aspect_ratio=increase:"
            f"flags=lanczos,crop={SW}:{SH}")
    prog = f"(t/{dur:.4f})"
    if move in ("drift_left", "pan_left"):
        x, y = f"(in_w-{W})*{prog}", f"(in_h-{H})/2"
    elif move in ("drift_right", "pan_right"):
        x, y = f"(in_w-{W})*(1-{prog})", f"(in_h-{H})/2"
    elif move in ("drift_up", "tilt_up"):
        x, y = f"(in_w-{W})/2", f"(in_h-{H})*(1-{prog})"
    elif move in ("drift_down", "tilt_down"):
        x, y = f"(in_w-{W})/2", f"(in_h-{H})*{prog}"
    else:
        return cover
    return f"{base},crop={W}:{H}:x='{x}':y='{y}'"


def looks_chain(names):
    out = []
    for n in names or []:
        f = LOOKS.get(n)
        if not f:
            raise SystemExit(f"render.py: unknown look {n!r}")
        out.append(f)
    return out


# ------------------------------------------------------------ shot rendering

def render_shot(i, shot, spec, W, H, fps, workdir, draft):
    src = shot["src"]
    if not os.path.exists(src):
        raise SystemExit(f"shot {i}: source not found: {src}")
    img = is_image(src)
    info = probe(src)
    dur = float(shot.get("dur", 2.0))
    tin = float(shot.get("in", 0.0))
    speed = float(shot.get("speed", 1.0))

    if not img:
        avail = info["dur"] - tin
        need = dur * speed
        if avail < need - 0.05:
            print(f"  ! shot {i} ({os.path.basename(src)}): asked for "
                  f"{need:.2f}s from {tin:.2f}s but only {max(avail,0):.2f}s "
                  f"left - trimming")
            dur = max(0.2, avail / speed)

    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    if img:
        cmd += ["-loop", "1", "-t", f"{dur:.4f}", "-i", src]
    else:
        cmd += ["-ss", f"{tin:.4f}", "-t", f"{dur*speed:.4f}", "-i", src]

    chain = []
    if not img and speed != 1.0:
        chain.append(f"setpts=PTS/{speed}")
    chain.append(f"fps={fps}")
    chain.append(move_chain(shot.get("move"), W, H, dur, fps,
                            shot.get("move_amount")))
    grade = shot.get("grade", spec.get("grade", "clean"))
    if grade not in GRADES:
        raise SystemExit(f"shot {i}: unknown grade {grade!r}")
    if GRADES[grade]:
        chain.append(GRADES[grade])
    chain += looks_chain(shot.get("looks", spec.get("looks")))
    if shot.get("mirror"):
        chain.append("hflip")
    if shot.get("rotate"):
        chain.append(f"rotate={shot['rotate']}*PI/180:c=black@0")
    # per-shot opening/closing dip, handy to start a film from black
    if shot.get("fade_from_black"):
        chain.append(f"fade=t=in:st=0:d={float(shot['fade_from_black']):.3f}")
    if shot.get("fade_to_black"):
        d = float(shot["fade_to_black"])
        chain.append(f"fade=t=out:st={max(0, dur-d):.3f}:d={d:.3f}")
    chain.append("setsar=1")
    chain.append("format=yuv420p")

    vf = ",".join(c for c in chain if c)
    out = os.path.join(workdir, f"shot_{i:03d}.mp4")
    cmd += [
        "-an", "-filter_complex", f"[0:v]{vf}[v]", "-map", "[v]",
        "-t", f"{dur:.4f}",
        "-c:v", "libx264", "-preset", "veryfast" if draft else "slow",
        "-crf", "20" if draft else "16",
        "-pix_fmt", "yuv420p", "-r", str(fps), out,
    ]
    run(cmd, f"shot {i} ({os.path.basename(src)})")
    return out, dur


# ------------------------------------------------------------------ timeline

def transition_of(shot, fps):
    t = shot.get("trans", "cut")
    if isinstance(t, str):
        t = {"type": t}
    kind = t.get("type", "cut")
    if kind == "cut":
        return "fade", 1.0 / fps          # one frame: reads as a hard cut
    if kind not in XFADE:
        raise SystemExit(f"render.py: unknown transition {kind!r}")
    return XFADE[kind], float(t.get("dur", 0.4))


def timeline_map(durs, trans):
    """Where each shot starts on the finished timeline, and the total length.

    Transitions overlap their two shots, so every shot after a dissolve sits
    earlier than the raw sum of durations. Graphics are timed against this
    map, never against the raw sum - otherwise changing one transition
    silently slides every title out of sync.
    """
    starts, t = [0.0], 0.0
    for i in range(1, len(durs)):
        _, tdur = trans[i - 1]
        tdur = min(tdur, durs[i - 1] * 0.9, durs[i] * 0.9)
        t = t + durs[i - 1] - tdur
        starts.append(t)
    total = starts[-1] + durs[-1] if durs else 0.0
    return starts, total


def resolve_graphic_times(spec, starts, durs):
    """Turn shot-relative graphic timing into absolute seconds.

        {"shot": 2, "offset": 0.3, "dur": 1.5}   -> t = start(shot 2) + 0.3
        {"shot": 2}                              -> spans the whole of shot 2
        {"shot": 2, "hold": 1}                   -> spans shots 2..3

    Specs that already use absolute "t" are left alone.
    """
    out = []
    for g in spec.get("graphics", []):
        g = dict(g)
        if "shot" in g:
            i = int(g["shot"])
            if not 0 <= i < len(starts):
                raise SystemExit(
                    f"graphic {g.get('kind')!r}: shot {i} does not exist "
                    f"(the edit has {len(starts)} shots, 0-{len(starts)-1})"
                )
            off = float(g.get("offset", 0.0))
            g["t"] = starts[i] + off
            if "dur" not in g:
                last = min(i + int(g.get("hold", 0)), len(starts) - 1)
                end = starts[last] + durs[last]
                g["dur"] = max(0.3, end - g["t"] - float(g.get("tail", 0.0)))
            g.pop("shot", None)
            g.pop("offset", None)
            g.pop("hold", None)
            g.pop("tail", None)
        elif "t" not in g:
            raise SystemExit(
                f"graphic {g.get('kind')!r}: needs either \"t\" (absolute "
                f"seconds) or \"shot\" (index into shots)"
            )
        out.append(g)
    return out


def build_video(segs, durs, trans, fps, W, H, workdir, draft, name):
    """xfade-chain the intermediates. Returns (path, total_duration)."""
    out = os.path.join(workdir, f"{name}_cut.mp4")
    if len(segs) == 1:
        shutil.copyfile(segs[0], out)
        return out, durs[0]

    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    for s in segs:
        cmd += ["-i", s]

    starts, total = timeline_map(durs, trans)
    parts, prev = [], "[0:v]"
    for i in range(1, len(segs)):
        kind, tdur = trans[i - 1]
        tdur = min(tdur, durs[i - 1] * 0.9, durs[i] * 0.9)
        # the incoming shot starts its overlap here
        offset = starts[i]
        label = f"[x{i}]"
        parts.append(
            f"{prev}[{i}:v]xfade=transition={kind}:duration={tdur:.4f}:"
            f"offset={offset:.4f}{label}"
        )
        prev = label
    fg = ";".join(parts)
    cmd += [
        "-filter_complex", fg, "-map", prev,
        "-c:v", "libx264", "-preset", "veryfast" if draft else "slow",
        "-crf", "20" if draft else "16",
        "-pix_fmt", "yuv420p", "-r", str(fps), out,
    ]
    run(cmd, "transition chain")
    return out, total


def build_audio(spec, total, workdir, fps):
    """Music bed (+ optional one-shots). Returns path or None."""
    audio = spec.get("audio")
    if not audio:
        return None
    if isinstance(audio, str):
        audio = {"src": audio}
    music = audio.get("src")
    sfx = audio.get("sfx", [])
    if not music and not sfx:
        return None

    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    inputs, chains, labels = [], [], []

    if music:
        if not os.path.exists(music):
            raise SystemExit(f"audio: not found: {music}")
        ms = float(audio.get("in", 0.0))
        cmd += ["-ss", f"{ms:.3f}", "-i", music]
        inputs.append(music)
        gain = float(audio.get("gain", 1.0))
        fin = float(audio.get("fade_in", 0.4))
        fout = float(audio.get("fade_out", 0.8))
        chains.append(
            f"[0:a]atrim=0:{total:.3f},asetpts=N/SR/TB,"
            f"volume={gain:.3f},"
            f"afade=t=in:st=0:d={fin:.3f},"
            f"afade=t=out:st={max(0, total-fout):.3f}:d={fout:.3f}[a0]"
        )
        labels.append("[a0]")

    for j, s in enumerate(sfx):
        path = s["src"] if isinstance(s, dict) else s
        if not os.path.exists(path):
            raise SystemExit(f"audio sfx: not found: {path}")
        idx = len(inputs)
        cmd += ["-i", path]
        inputs.append(path)
        at = float(s.get("t", 0.0)) if isinstance(s, dict) else 0.0
        g = float(s.get("gain", 0.8)) if isinstance(s, dict) else 0.8
        lab = f"[s{j}]"
        chains.append(
            f"[{idx}:a]volume={g:.3f},adelay={int(at*1000)}|{int(at*1000)}{lab}"
        )
        labels.append(lab)

    if len(labels) == 1:
        chains.append(f"{labels[0]}anull[aout]")
    else:
        chains.append(
            f"{''.join(labels)}amix=inputs={len(labels)}:duration=longest:"
            f"dropout_transition=0,alimiter=limit=0.95[aout]"
        )
    out = os.path.join(workdir, "audio.m4a")
    cmd += ["-filter_complex", ";".join(chains), "-map", "[aout]",
            "-t", f"{total:.3f}", "-c:a", "aac", "-b:a", "192k",
            "-ar", "48000", "-ac", "2", out]
    run(cmd, "audio")
    return out


def burn(video, ass, audio, out, fps, draft, total):
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", video]
    if audio:
        cmd += ["-i", audio]
    vf = f"ass={shlex.quote(ass).strip(chr(39))}" if ass else None
    # ass filter path needs escaping of : and \ inside filtergraphs
    if ass:
        safe = ass.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
        vf = f"ass='{safe}'"
    cmd += ["-filter_complex", f"[0:v]{vf}[v]" if vf else "[0:v]null[v]",
            "-map", "[v]"]
    if audio:
        cmd += ["-map", "1:a", "-c:a", "aac", "-b:a", "192k"]
    else:
        cmd += ["-an"]
    cmd += [
        "-c:v", "libx264", "-preset", "veryfast" if draft else "slow",
        "-crf", "21" if draft else "17",
        "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
        "-movflags", "+faststart", "-r", str(fps),
        "-t", f"{total:.3f}", out,
    ]
    run(cmd, "burn-in")


def make_stills(master, times, outdir, basename, count_from=1):
    os.makedirs(outdir, exist_ok=True)
    made = []
    for n, t in enumerate(times, start=count_from):
        out = os.path.join(outdir, f"{basename}_{n:02d}.jpg")
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
             "-ss", f"{t:.3f}", "-i", master, "-frames:v", "1",
             "-q:v", "2", out], f"still at {t:.2f}s")
        made.append(out)
    return made


# ----------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    ap.add_argument("-o", "--out", default="out")
    ap.add_argument("--ratio", action="append",
                    help="override the spec's ratios; repeatable")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--keep", action="store_true", help="keep intermediates")
    ap.add_argument("--no-stills", action="store_true")
    args = ap.parse_args()

    with open(args.spec) as fh:
        spec = json.load(fh)

    # resolve relative source paths against the spec's own folder
    root = spec.get("root") or os.path.dirname(os.path.abspath(args.spec))
    for s in spec.get("shots", []):
        if not os.path.isabs(s["src"]):
            s["src"] = os.path.normpath(os.path.join(root, s["src"]))
    a = spec.get("audio")
    if isinstance(a, str):
        a = {"src": a}
        spec["audio"] = a
    if a and a.get("src") and not os.path.isabs(a["src"]):
        a["src"] = os.path.normpath(os.path.join(root, a["src"]))
    for s in (a or {}).get("sfx", []) if a else []:
        if isinstance(s, dict) and not os.path.isabs(s["src"]):
            s["src"] = os.path.normpath(os.path.join(root, s["src"]))

    name = spec.get("name", os.path.splitext(os.path.basename(args.spec))[0])
    fps = int(spec.get("fps", 25))
    ratios = args.ratio or spec.get("ratios", ["9:16"])
    os.makedirs(args.out, exist_ok=True)

    results = []
    for ratio in ratios:
        if ratio not in RATIOS:
            raise SystemExit(f"unknown ratio {ratio!r}; "
                             f"known: {', '.join(RATIOS)}")
        W, H = RATIOS[ratio]
        if args.draft:
            W, H = W // 2 // 2 * 2, H // 2 // 2 * 2
        tag = ratio.replace(":", "x").replace(".", "_")
        work = os.path.join(args.out, f".work_{tag}")
        os.makedirs(work, exist_ok=True)
        print(f"\n[{ratio}] {W}x{H} @ {fps}fps"
              f"{'  (draft)' if args.draft else ''}")

        segs, durs, trans = [], [], []
        for i, shot in enumerate(spec["shots"]):
            p, d = render_shot(i, shot, spec, W, H, fps, work, args.draft)
            segs.append(p)
            durs.append(d)
            if i < len(spec["shots"]) - 1:
                trans.append(transition_of(shot, fps))
            print(f"  shot {i:>2}  {d:5.2f}s  {shot.get('move','still'):<12}"
                  f"{os.path.basename(shot['src'])}")

        cut, total = build_video(segs, durs, trans, fps, W, H, work,
                                 args.draft, name)
        starts, _ = timeline_map(durs, trans)
        print(f"  timeline {total:.2f}s")
        for i, (st, d) in enumerate(zip(starts, durs)):
            print(f"    shot {i:>2} starts {st:6.2f}s  ends {st + d:6.2f}s")

        resolved = dict(spec)
        resolved["graphics"] = resolve_graphic_times(spec, starts, durs)
        over = [g for g in resolved["graphics"] if g["t"] >= total - 0.05]
        for g in over:
            print(f"  ! graphic {g.get('kind')!r} starts at {g['t']:.2f}s but "
                  f"the film is {total:.2f}s long - it will never be seen")
        ass_path = os.path.join(work, f"{name}.ass")
        with open(ass_path, "w") as fh:
            fh.write(mg.build(resolved, W, H))
        ngfx = len(resolved["graphics"])

        audio = build_audio(spec, total, work, fps)
        master = os.path.join(args.out, f"{name}_{tag}.mp4")
        burn(cut, ass_path if ngfx else None, audio, master, fps,
             args.draft, total)
        size = os.path.getsize(master) / 1e6
        print(f"  -> {master}  ({size:.1f} MB, {ngfx} graphics"
              f"{', audio' if audio else ', silent'})")
        results.append((ratio, master, total))

        if not args.no_stills and spec.get("stills"):
            times = [total * float(t[1:]) / 100.0 if isinstance(t, str)
                     and t.startswith("%") else float(t)
                     for t in spec["stills"]]
            times = [min(t, max(0.0, total - 0.08)) for t in times]
            st = make_stills(master, times,
                             os.path.join(args.out, "stills"),
                             f"{name}_{tag}")
            print(f"  -> {len(st)} stills in {os.path.join(args.out,'stills')}")

        if not args.keep:
            shutil.rmtree(work, ignore_errors=True)

    print("\ndone:")
    for ratio, path, total in results:
        print(f"  {ratio:<6} {total:5.2f}s  {path}")


if __name__ == "__main__":
    main()
