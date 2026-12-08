# Blender scene code

Working notes for `build_example.py`. Everything here is verified on
Blender 4.0.2, headless, CPU only, software GL.

## Scene conventions

The camera is rotated `(pi/2, 0, 0)` and sits at negative Y, so:

- **+X** is right, **+Z** is up, **+Y** is away from the camera
- an object's `location[1]` is its **depth**
- planes are created flat and rotated `pi/2` about X to stand up facing the
  camera, which is why every helper adds `pi/2` to the X rotation it is given

Keeping depth on one axis is what makes parallax easy to reason about:
distance from camera is `location[1] - camera.location[1]`, and nothing else.

## The flat emission material

```
Image Texture ──Color──▶ Emission ──┐
      └────────Alpha──▶ Multiply ──Fac──▶ Mix Shader ──▶ Output
                     Transparent ──────────┘
```

The Multiply node between the texture's alpha and the Mix factor is the
object's overall opacity, and it is the thing to keyframe for fades. Fading
`Emission.Strength` alone dims the colour but leaves the alpha at full, so
the shape goes grey instead of disappearing.

```python
nt.nodes[ob["_mul"]].inputs[1].default_value = v
nt.nodes[ob["_mul"]].inputs[1].keyframe_insert("default_value", frame=f)
```

Store the node *names* on the object (`ob["_mul"]`), not the node objects —
custom properties only hold simple types.

## Required EEVEE material settings

```python
m.blend_method = 'BLEND'          # without this the quad renders black
m.shadow_method = 'NONE'
m.use_backface_culling = False
m.show_transparent_back = False   # stops a plane blending with its own back
```

EEVEE sorts blended objects back to front **by object origin**, not per
pixel. For flat planes at distinct depths that is exactly right. It goes
wrong when two blended planes are at the same depth or intersect — so keep
depths distinct, even by 0.05.

## Scale and aspect

Planes are created with `size=1` and scaled `(height * aspect, height, 1)`
where `aspect = image.size[0] / image.size[1]`. Specify art by the height
you want it in world units and the width follows from the file. Scaling
both axes from one number is what keeps `key(..., scale=s)` from stretching
anything.

## Keyframing

- `keyframe_insert` records whatever the property is *at the moment of the
  call*, so set the value first, then insert. The helpers do this.
- Default interpolation is Bezier with `AUTO_CLAMPED` easing, which is
  usually fine for camera moves and too soft for an element that should
  arrive. Set `EASE_OUT` on anything entering, `EASE_IN_OUT` on cameras.
- Easing is set per keyframe point, so it has to be applied after all the
  keys on that object exist — that is why `ease(ob)` is called last.

## Rendering

```python
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
```

RGBA out, composited later. Rendering each act over transparency rather
than over its own background means the base colour, the paper and the grade
are all decisions that can still be changed after an hour of rendering.

Motion blur in 4.0 is unified on the render settings:

```python
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.55
sc.eevee.motion_blur_steps = 6        # engine-specific quality
```

Use it on travel and tumble acts, not on still ones, where it only softens.

## Recovering a dropped frame

A render killed by a timeout leaves a gap, and `ffmpeg`'s image2 reader
stops dead at the first missing number. Keep a single-frame escape hatch:

```python
only = os.environ.get("BL_FRAME")
if only:
    sc.frame_start = sc.frame_end = int(only)
```

```bash
BL_FRAME=144 blender -b ... -P build.py -- face assets/ render/face 1.0
```

Check for gaps before assembling, not after:

```python
nums = sorted(int(f[1:5]) for f in os.listdir(d))
missing = [n for n in range(1, nums[-1] + 1) if n not in nums]
```

## Cost

Per-frame cost tracks the number of **blended objects**, not polygons —
every one is a sorted draw with a shader evaluation. On a 4-core container
at 1080x1920: roughly 3s/frame at 20 objects, 4.6s at 50, 6s at 100.

The first ten or so frames of every act are far slower than the rest:
software GL compiles one shader per material before the first draw. With a
hundred materials that is a real wait, and it is not a hang. Measure the
steady-state rate between two samples a minute apart, never from the first
minute.

If an act needs hundreds of copies of one image, give them a shared
material and drive per-object variation from an **Object Info** node rather
than one material each. The scene builds and renders markedly faster.

## Development loop

1. Render the act at `0.25` scale — sixteen times fewer pixels.
2. Composite the frames over the base colour and build a contact sheet.
3. **Read the sheet.** Every staging mistake is visible there and none of
   them are visible in the code.
4. Fix, repeat. Only go to full size when the sheet looks like the film.
