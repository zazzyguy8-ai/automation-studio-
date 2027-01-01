# anim3d — 3D cartoon animation, rendered from code

Real 3D: modelled geometry, a camera that moves, characters with joints.
Nothing here calls a paid generation service, and nothing needs a GPU.

```bash
./setup.sh                                   # once, ~5 min, ~1.1 GB
~/.blenderenv/bin/python demo.py /tmp/a3d still
~/.blenderenv/bin/python demo.py /tmp/a3d anim    # 4s clip + mp4
```

## Why Blender, and why it is free

Blender publishes itself to PyPI as the `bpy` module — the whole renderer,
driven from Python. No desktop app, no display, no licence. The version
matters: `bpy` builds one wheel per Python minor release and **5.3.1 is
cp313 only** — python3.12 has no wheel at all.

`download.blender.org` is blocked by this environment's proxy. PyPI is not.
So the PyPI route is not a convenience here, it is the only route.

## Engine choice, measured on this container (4 CPU cores, no GPU)

| setup | per frame at 1080×1920 |
|---|---|
| Cycles, 1 sample, 0 bounces, flat shaders | **0.36 s** |
| Cycles, same, with outline hulls and two characters | **0.68 s** |
| Cycles, 16 samples, 2 bounces, real lighting | 4.03 s |
| EEVEE through software Mesa (llvmpipe) | 59.9 s |

EEVEE is the fast engine on a real GPU and the slowest thing available here,
because without a GPU it rasterises in software. **Do not reach for EEVEE.**
It also needs `libEGL.so.1` and a Vulkan ICD before it will start at all.

At 576×1024 — the resolution of the reference video we are copying — the
flat path costs 0.10 s a frame.

## Why one sample is enough

`lib/cel.py` removes every stochastic term from the shaders. Surface colour
is computed from the dot product of the normal with a fixed key direction and
pushed through a narrow smoothstep, then emitted. There is no lamp, no
bounce, no sampling of anything, so one sample is not an approximation — it
is the exact answer. A Toon BSDF or a real sun lamp turns every frame back
into a noise problem and costs 10–40× for a flatter-looking result.

Consequences to respect:
- `max_bounces = 0`, but `transparent_max_bounces` must stay high, because the
  outline hull is made of transparent front faces.
- `view_transform = 'Standard'`. AgX and Filmic desaturate exactly the
  saturated flats this style is built from.

## Outlines

Inverted hull: a Solidify modifier with flipped normals and a material that
is black on the faces pointing at the camera and transparent on the rest.
The near-side shell is dropped, the far-side shell peeks out at the
silhouette by the hull thickness, and that is the line. Resolution
independent and camera independent.

The sign is easy to get backwards — with flipped normals the shell faces
**nearest** the camera are the ones Blender reports as backfacing. Getting it
the wrong way round renders every object as a black blob.

## Two bugs that cost a render each

1. `primitive_cube_add(size=1)` makes a cube of edge 1, so `object.scale`
   **is** the size in metres, not half of it. Halving it put every body part
   at half scale, which looked like a broken rig — limbs floating apart —
   rather than like a scale bug.
2. Setting `matrix_parent_inverse` from `parent.matrix_world` right after
   creating the parent reads a matrix the depsgraph has not updated, and
   scatters the limbs. `lib/rig.py` places children by subtracting the
   parent's world origin in plain arithmetic instead.

## Layout

- `lib/cel.py` — cel material, outline material, inverted hull
- `lib/rig.py` — blocky character on Minecraft proportions (head 8, body
  8×4×12, limbs 4×4×12 on a 16-per-metre grid), jointed at shoulders, hips
  and neck; `walk()` keys a cycle
- `lib/stage.py` — gradient sky, ground, trees, clouds, tracked camera
- `lib/engine.py` — the measured render settings, frame rendering, ffmpeg mux
- `demo.py` — one shot, as a still or a 4-second clip

## Not built yet

Facial expression beyond a fixed mouth, lip sync, hands and fingers, cloth,
any 2D (Grease Pencil) path, scene description from JSON rather than Python,
and any tie-in to the narration, captions and music that already exist in
`tools/videogen`.
