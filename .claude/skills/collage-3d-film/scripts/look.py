#!/usr/bin/env python3
"""
look.py - the film look pass.

Takes a clean render and puts it on film: gate weave, a trace of lens
distortion and chromatic aberration, warm halation in the highlights,
paper texture under the blacks, a halftone screen, moving dust, grain,
a print curve and a vignette.

Every amount is a flag so it can be dialled without editing the graph.

    python3 look.py in.mp4 out.mp4 --ov ov/
    python3 look.py in.mp4 out.mp4 --ov ov/ --preview 6
"""
import argparse, os, shlex, subprocess, sys

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--ov", default="ov")
ap.add_argument("--preview", type=float, default=0, help="seconds, from --ss")
ap.add_argument("--ss", type=float, default=0)
ap.add_argument("--weave", type=float, default=3.2, help="gate weave, px")
ap.add_argument("--ca", type=float, default=2.0, help="chromatic aberration, px")
ap.add_argument("--halation", type=float, default=0.30)
ap.add_argument("--paper", type=float, default=0.15)
ap.add_argument("--halftone", type=float, default=0.75)
ap.add_argument("--dust", type=float, default=0.42)
ap.add_argument("--grain", type=float, default=6)
ap.add_argument("--vignette", type=float, default=4.6)
ap.add_argument("--barrel", type=float, default=-0.012)
ap.add_argument("--crf", type=int, default=21)
ap.add_argument("--fps", type=int, default=24)
a = ap.parse_args()

PAD = 24
w = a.weave
ca = int(round(a.ca))

chain = [
    # 1. gate weave - the frame never sits perfectly still in the gate
    f"pad=iw+{PAD}:ih+{PAD}:{PAD//2}:{PAD//2}:color=black",
    (f"crop=in_w-{PAD}:in_h-{PAD}:"
     f"x='{PAD//2}+{w:.2f}*sin(t*2.1)+{w*0.6:.2f}*sin(t*5.9)':"
     f"y='{PAD//2}+{w*0.9:.2f}*sin(t*1.63)+{w*0.55:.2f}*sin(t*4.41)'"),
    # 2. a lens, not a plugin
    f"lenscorrection=k1={a.barrel}:k2={-a.barrel/3:.4f}",
    f"rgbashift=rh={ca}:rv={max(1,ca//2)}:bh={-ca}:bv={-max(1,ca//2)}",
]
pre = ",".join(chain)

fg = [f"[0:v]fps={a.fps},format=gbrp,{pre},split=2[main][hl]"]
# 3. warm halation bleeding out of the highlights
fg.append(
    "[hl]lutyuv=y='if(gt(val,168),val,16)',"
    "scale=iw/4:ih/4:flags=bilinear,gblur=sigma=6.5,"
    "scale=iw*4:ih*4:flags=bilinear,"
    "colorchannelmixer=rr=1:gg=0.46:bb=0.32[glow]")
fg.append(f"[main][glow]blend=all_mode=screen:all_opacity={a.halation}[v1]")
# 4. paper under the blacks, so nothing is ever dead black
fg.append("[1:v]format=gbrp[pap]")
fg.append(f"[v1][pap]blend=all_mode=screen:all_opacity={a.paper}[v2]")
# 5. a halftone screen and moving dust
fg.append(f"[2:v]format=rgba,colorchannelmixer=aa={a.halftone}[ht]")
fg.append("[v2][ht]overlay=0:0[v3]")
fg.append(f"[3:v]format=rgba,colorchannelmixer=aa={a.dust}[dst]")
fg.append("[v3][dst]overlay=0:0[v4]")
# 6. grain, print curve, vignette
fg.append(
    f"[v4]noise=alls={int(a.grain)}:allf=t+u,"
    "curves=all='0/0.035 0.22/0.20 0.78/0.82 1/0.97',"
    "eq=saturation=0.94:contrast=1.07,"
    f"vignette=angle=PI/{a.vignette},"
    "format=yuv420p[out]")

def probe_duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        sys.exit(f"cannot read duration of {path}")

# The paper, halftone and dust inputs are -loop 1, so they never end. The
# overlay and blend filters hold their last frame and keep emitting, which
# means the output has no natural end and ffmpeg encodes until the disk is
# full. Always bound it: -t on the output, measured from the source.
src_dur = probe_duration(a.src) - a.ss
out_dur = min(src_dur, a.preview) if a.preview else src_dur

cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
if a.ss:
    cmd += ["-ss", str(a.ss)]
cmd += ["-i", a.src,
        "-loop", "1", "-i", os.path.join(a.ov, "paper_ov.png"),
        "-loop", "1", "-i", os.path.join(a.ov, "halftone_ov.png"),
        "-framerate", str(a.fps), "-loop", "1",
        "-i", os.path.join(a.ov, "dust%02d.png")]
cmd += ["-filter_complex", ";".join(fg), "-map", "[out]"]
cmd += ["-t", f"{out_dur:.5f}"]
# Halftone, dust and grain are per-pixel noise, which is the worst case
# for x264. Do NOT add -tune grain here: it disables the deblocker and sent
# this chain to 25 Mbit/s. aq-mode=3 spends the bits where the picture is
# dark, which is most of this film.
cmd += ["-c:v", "libx264", "-preset", "medium",
        "-crf", str(a.crf), "-x264-params", "aq-mode=3",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", a.dst]

p = subprocess.run(cmd, capture_output=True, text=True)
if p.returncode:
    print(" ".join(shlex.quote(c) for c in cmd))
    print("\n".join(p.stderr.strip().splitlines()[-20:]))
    sys.exit(1)
print(f"-> {a.dst}  ({os.path.getsize(a.dst)/1e6:.1f} MB)")
