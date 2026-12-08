#!/usr/bin/env python3
"""Prepare collage assets: knock out white backgrounds, tear paper edges."""
import numpy as np
from PIL import Image
from collections import deque
import os, sys

SRC = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)


def smooth1d(x, k):
    """Box-blur a 1-D array k times, for low-frequency wobble."""
    for _ in range(k):
        x = np.convolve(np.pad(x, 8, mode="edge"), np.ones(17) / 17.0,
                        mode="same")[8:-8]
    return x


def knockout(img, thresh=246, sat_max=26, feather=1.2):
    """Remove the background that is connected to the border and near-white.

    Flood-filling from the border (rather than keying every light pixel)
    keeps white *inside* the subject - the paper of a playing card, the
    white of an eye - which a plain colour key would eat.
    """
    a = np.asarray(img.convert("RGB")).astype(np.int16)
    h, w = a.shape[:2]
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    light = (mx >= thresh) & ((mx - mn) <= sat_max)

    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(seen, 0, 255).astype(np.uint8)
    am = Image.fromarray(alpha)
    if feather:
        from PIL import ImageFilter
        am = am.filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(am)
    return out


def torn(img, depth=0.035, amp=0.6, seed=0):
    """Ragged paper edge on all four sides, so a rectangle reads as a scrap."""
    rng = np.random.default_rng(seed)
    im = img.convert("RGBA")
    a = np.asarray(im).copy()
    h, w = a.shape[:2]
    alpha = a[:, :, 3].astype(np.float32)

    def edge(n, span):
        walk = np.cumsum(rng.normal(0, 1, n))
        walk = smooth1d(walk, 3)
        walk -= walk.min()
        if walk.max() > 0:
            walk /= walk.max()
        return (span * (0.35 + amp * walk)).astype(int)

    dt = edge(w, int(h * depth)); db = edge(w, int(h * depth))
    dl = edge(h, int(w * depth)); dr = edge(h, int(w * depth))
    yy = np.arange(h)[:, None]
    xx = np.arange(w)[None, :]
    alpha[yy < dt[None, :]] = 0
    alpha[yy >= (h - db)[None, :]] = 0
    alpha[xx < dl[:, None]] = 0
    alpha[xx >= (w - dr)[:, None]] = 0
    a[:, :, 3] = alpha.astype(np.uint8)
    out = Image.fromarray(a)
    from PIL import ImageFilter
    am = Image.fromarray(a[:, :, 3]).filter(ImageFilter.GaussianBlur(0.8))
    out.putalpha(am)
    return out


# per-image handling: knockout threshold, or torn-paper rectangle
PLAN = {
    "1":  ("torn",     {"seed": 11}),
    "2":  ("torn",     {"seed": 22}),
    "3":  ("torn",     {"seed": 33, "depth": 0.025}),
    "4":  ("torn",     {"seed": 44}),
    "5":  ("torn",     {"seed": 55}),
    "6":  ("torn",     {"seed": 66}),
    "7":  ("knockout", {"thresh": 250, "sat_max": 12}),
    "8":  ("knockout", {"thresh": 238, "sat_max": 30}),
    "9":  ("torn",     {"seed": 99}),
    "10": ("knockout", {"thresh": 232, "sat_max": 36}),
    "11": ("knockout", {"thresh": 243, "sat_max": 22}),
    "12": ("knockout", {"thresh": 234, "sat_max": 34}),
    "13": ("knockout", {"thresh": 240, "sat_max": 40}),
    "14": ("knockout", {"thresh": 240, "sat_max": 40}),
}

for key, (mode, kw) in PLAN.items():
    p = os.path.join(SRC, f"{key}.jpg")
    im = Image.open(p)
    # keep assets a sane size for texture memory
    if max(im.size) > 1400:
        s = 1400 / max(im.size)
        im = im.resize((int(im.size[0] * s), int(im.size[1] * s)), Image.LANCZOS)
    out = knockout(im, **kw) if mode == "knockout" else torn(im, **kw)
    dst = os.path.join(OUT, f"{key}.png")
    out.save(dst)
    al = np.asarray(out)[:, :, 3]
    print(f"{key:>3}.png  {out.size[0]}x{out.size[1]}  {mode:<8} "
          f"opaque {100.0*(al>128).mean():5.1f}%")
