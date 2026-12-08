#!/usr/bin/env python3
"""Full-resolution overlay plates for the look pass: paper, halftone, dust.

Dust is generated as a short loop of separate frames. A single static dust
plate reads as a dirty lens; real film dust changes every frame.
"""
import numpy as np
from PIL import Image, ImageFilter
import os, sys

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
W, H = 1080, 1920
rng = np.random.default_rng(23)


def fbm(h, w, octaves=7, persistence=0.56):
    acc = np.zeros((h, w), np.float32); amp = tot = 0.0; amp = 1.0
    for o in range(octaves):
        g = max(2, int(2 ** (o + 2)))
        lo = rng.random((g, max(2, int(g * w / h)))).astype(np.float32)
        up = np.asarray(Image.fromarray((lo * 255).astype(np.uint8))
                        .resize((w, h), Image.BICUBIC), np.float32) / 255.0
        acc += up * amp; tot += amp; amp *= persistence
    return acc / tot


# --- paper plate: screen-blended to keep the blacks from going dead ----
n = fbm(H, W)
n = (n - n.min()) / (n.max() - n.min())
v = 0.10 + 0.52 * n ** 1.7
pap = np.zeros((H, W, 3), np.float32)
pap[:, :, 0] = v * 1.00
pap[:, :, 1] = v * 0.90
pap[:, :, 2] = v * 0.84
fib = rng.normal(0, 0.05, (H, W)).astype(np.float32)
pap += fib[:, :, None]
Image.fromarray((np.clip(pap, 0, 1) * 255).astype(np.uint8)).save(
    os.path.join(OUT, "paper_ov.png"))

# --- halftone screen at the right pitch for a 1080 wide frame ----------
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
P = 3.6
dot = np.sin(xx * np.pi / P) * np.sin(yy * np.pi / P)
ht = np.zeros((H, W, 4), np.uint8)
ht[:, :, 0:3] = 20
ht[:, :, 3] = (np.clip((dot + 1) / 2, 0, 1) ** 1.4 * 40).astype(np.uint8)
Image.fromarray(ht).save(os.path.join(OUT, "halftone_ov.png"))

# --- a short loop of dust and scratch frames ---------------------------
NDUST = 16
for k in range(NDUST):
    a = np.zeros((H, W), np.float32)
    for _ in range(rng.integers(90, 220)):
        y, x = rng.integers(0, H), rng.integers(0, W)
        r = int(rng.integers(1, 4))
        a[max(0, y - r):y + r, max(0, x - r):x + r] = rng.uniform(0.25, 1.0)
    for _ in range(int(rng.integers(0, 4))):
        x = int(rng.integers(0, W))
        y0 = int(rng.integers(0, H // 2)); y1 = y0 + int(rng.integers(H // 5, H))
        w = int(rng.integers(1, 3))
        a[y0:min(H, y1), x:x + w] = rng.uniform(0.2, 0.7)
    for _ in range(int(rng.integers(0, 3))):     # hairs
        x0, y0 = int(rng.integers(0, W)), int(rng.integers(0, H))
        px, py = x0, y0
        for _ in range(int(rng.integers(40, 200))):
            px += int(rng.integers(-2, 3)); py += int(rng.integers(-1, 4))
            if 0 <= px < W and 0 <= py < H:
                a[py, px] = 0.8
    am = Image.fromarray((a * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(0.4))
    d = np.zeros((H, W, 4), np.uint8)
    d[:, :, 0:3] = 250
    d[:, :, 3] = np.asarray(am)
    Image.fromarray(d).save(os.path.join(OUT, f"dust{k:02d}.png"))

print(f"paper_ov.png halftone_ov.png + {NDUST} dust frames at {W}x{H}")
