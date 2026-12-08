#!/usr/bin/env python3
"""Split composite cutouts into individually animatable parts."""
import numpy as np
from PIL import Image
import os, sys

CUT = sys.argv[1]; OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)


def bands(alpha, axis=1, gap=6):
    """Find runs of rows (or cols) that contain content, split on gaps."""
    prof = (alpha > 40).sum(axis=axis)
    on = prof > (prof.max() * 0.02)
    runs, start = [], None
    blank = 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            blank = 0
        else:
            if start is not None:
                blank += 1
                if blank >= gap:
                    runs.append((start, i - blank))
                    start = None
    if start is not None:
        runs.append((start, len(on) - 1))
    return [r for r in runs if r[1] - r[0] > 8]


def crop_alpha(im, box, pad=6):
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad)
    x1 = min(im.size[0], x1 + pad); y1 = min(im.size[1], y1 + pad)
    return im.crop((x0, y0, x1, y1))


def tight(im):
    a = np.asarray(im)[:, :, 3]
    ys, xs = np.where(a > 20)
    if len(ys) == 0:
        return im
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


# --- the three eyes: split into three separate symbols ------------------
eyes = Image.open(os.path.join(CUT, "14.png")).convert("RGBA")
a = np.asarray(eyes)[:, :, 3]
rows = bands(a, axis=1)
print(f"14.png -> {len(rows)} horizontal bands: {rows}")
for n, (y0, y1) in enumerate(rows[:3], 1):
    part = tight(crop_alpha(eyes, (0, y0, eyes.size[0], y1)))
    part.save(os.path.join(OUT, f"eye{n}.png"))
    print(f"  eye{n}.png {part.size}")

# --- the joint: separate the smoke from the roll ------------------------
j = Image.open(os.path.join(CUT, "11.png")).convert("RGBA")
w, h = j.size
smoke = tight(j.crop((0, 0, w, int(h * 0.60))))
roll = tight(j.crop((0, int(h * 0.56), w, h)))
smoke.save(os.path.join(OUT, "smoke.png"))
roll.save(os.path.join(OUT, "joint.png"))
print(f"11.png -> smoke{smoke.size} joint{roll.size}")

# --- the reaching hands: split left from right --------------------------
hands = Image.open(os.path.join(CUT, "10.png")).convert("RGBA")
a = np.asarray(hands)[:, :, 3]
cols = bands(a, axis=0)
print(f"10.png -> {len(cols)} vertical bands: {cols}")
for n, (x0, x1) in enumerate(cols[:2], 1):
    part = tight(crop_alpha(hands, (x0, 0, x1, hands.size[1])))
    part.save(os.path.join(OUT, f"hand{n}.png"))
    print(f"  hand{n}.png {part.size}")

# --- a soft round glow, for stars and dust ------------------------------
g = 256
yy, xx = np.mgrid[0:g, 0:g]
r = np.sqrt((xx - g / 2) ** 2 + (yy - g / 2) ** 2) / (g / 2)
glow = np.clip(1 - r, 0, 1) ** 2.4
rgba = np.zeros((g, g, 4), np.uint8)
rgba[:, :, 0:3] = 255
rgba[:, :, 3] = (glow * 255).astype(np.uint8)
Image.fromarray(rgba).save(os.path.join(OUT, "glow.png"))
print("glow.png 256x256")
