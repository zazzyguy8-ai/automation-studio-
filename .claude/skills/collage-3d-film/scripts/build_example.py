"""
Build one act of the collage film in Blender and render it as an RGBA
sequence. Flat emission shading only - no lights, no bounces - so Cycles
renders a frame in well under a second and the artwork keeps its own colour.
Depth, parallax and motion blur come from real 3D camera moves.

  blender -b --factory-startup -noaudio -P build.py -- <act> <assets> <out> [scale]
"""
import bpy, sys, os, math, random
from mathutils import Euler

argv = sys.argv[sys.argv.index("--") + 1:]
ACT, ASSETS, OUTDIR = argv[0], argv[1], argv[2]
SCALE = float(argv[3]) if len(argv) > 3 else 1.0

FPS = 24
BAR = 72          # frames per bar at 80 BPM, 24 fps
BEAT = 18
W, H = int(1080 * SCALE), int(1920 * SCALE)
LENS = 40.0

ACTS = {            # name: (frames, motion_blur)
    "eyes":   (108, False),
    "fall":   (144, True),
    "face":   (144, False),
    "stars":  (180, False),
    "cards":  (108, True),
    "end":    (108, False),
}
NFRAMES, MBLUR = ACTS[ACT]
rng = random.Random({"eyes": 1, "fall": 2, "face": 3,
                     "stars": 4, "cards": 5, "end": 6}[ACT])

# ------------------------------------------------------------------ scene

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
ENGINE = os.environ.get("BL_ENGINE", "CYCLES")
sc.render.engine = 'BLENDER_EEVEE' if ENGINE == "EEVEE" else 'CYCLES'
if ENGINE == "EEVEE":
    # A rasteriser is the right tool for flat textured planes: Cycles spends
    # all its time pushing rays through stacked transparent surfaces, which
    # is exactly what this scene is made of.
    sc.eevee.taa_render_samples = 32
    sc.eevee.use_soft_shadows = False
    sc.eevee.use_bloom = False      # halation is done in the look pass
    sc.eevee.use_gtao = False
else:
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 10
    sc.cycles.max_bounces = 0
    sc.cycles.transparent_max_bounces = 32
    sc.cycles.use_denoising = False
    sc.cycles.film_exposure = 1.0
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.resolution_percentage = 100
sc.render.fps = FPS
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.compression = 15
sc.view_settings.view_transform = 'Standard'   # keep the artwork's own colour
sc.frame_start, sc.frame_end = 1, NFRAMES
if MBLUR:
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.55
    if ENGINE == "EEVEE":
        sc.eevee.motion_blur_steps = 6
    else:
        sc.cycles.samples = 24      # blur streaks step badly at low samples
        sc.cycles.motion_blur_position = 'CENTER'

cam_data = bpy.data.cameras.new("cam")
cam_data.lens = LENS
cam = bpy.data.objects.new("cam", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
cam.rotation_mode = 'XYZ'

VFOV = 2 * math.atan(18.0 / LENS)


def frame_h(dist):
    """World height visible at a given distance from the camera."""
    return 2 * dist * math.tan(VFOV / 2)


def half_h(dist):
    return frame_h(dist) / 2


def half_w(dist):
    return frame_h(dist) * (W / H) / 2


def onscreen(loc, cam_y, margin=1.0, label=""):
    """Warn when a placement sits outside the frame.

    At 40mm on a 9:16 frame the visible half-width is only 0.253 x distance.
    Objects drift off the sides long before they look far away in a top
    view, and the only symptom is a shape that reads as an unexplained
    blob at the edge. Checking the numbers is cheaper than re-rendering.
    """
    d = loc[1] - cam_y
    hw, hh = half_w(d) * margin, half_h(d) * margin
    if abs(loc[0]) > hw or abs(loc[2]) > hh:
        print(f"  OFFSCREEN {label}: x={loc[0]:+.2f} (limit +-{hw:.2f}) "
              f"z={loc[2]:+.2f} (limit +-{hh:.2f}) at depth {d:.1f}")
        return False
    return True


_imgs = {}


def img(name):
    if name not in _imgs:
        _imgs[name] = bpy.data.images.load(os.path.join(ASSETS, name))
    return _imgs[name]


def plane(name, height, loc, rot=(0, 0, 0), strength=1.0, opacity=1.0,
          tint=None):
    """A textured alpha plane standing up to face the camera (-Y)."""
    im = img(name)
    ar = im.size[0] / im.size[1]
    bpy.ops.mesh.primitive_plane_add(size=1)
    ob = bpy.context.active_object
    ob.name = f"{name}_{len(bpy.data.objects)}"
    ob.rotation_mode = 'XYZ'
    ob.scale = (height * ar, height, 1)
    ob.location = loc
    ob.rotation_euler = Euler((math.pi / 2 + rot[0], rot[1], rot[2]), 'XYZ')

    m = bpy.data.materials.new(ob.name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    tex.interpolation = 'Cubic'
    tex.extension = 'CLIP'
    emi = nt.nodes.new("ShaderNodeEmission")
    emi.inputs['Strength'].default_value = strength
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = opacity
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    if tint:
        mixc = nt.nodes.new("ShaderNodeMixRGB")
        mixc.blend_type = 'MULTIPLY'
        mixc.inputs['Fac'].default_value = tint[3]
        mixc.inputs['Color2'].default_value = (tint[0], tint[1], tint[2], 1)
        nt.links.new(tex.outputs['Color'], mixc.inputs['Color1'])
        nt.links.new(mixc.outputs['Color'], emi.inputs['Color'])
    else:
        nt.links.new(tex.outputs['Color'], emi.inputs['Color'])
    nt.links.new(tex.outputs['Alpha'], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(emi.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    # EEVEE ignores the shader's alpha unless the material is told to blend;
    # left opaque it draws the whole quad, and the transparent part comes
    # out as a black rectangle. Cycles does not care either way.
    m.blend_method = 'BLEND'
    m.shadow_method = 'NONE'
    m.use_backface_culling = False
    m.show_transparent_back = False
    ob.data.materials.append(m)
    ob["_mul"] = mul.name
    ob["_emi"] = emi.name
    return ob


def opa(ob, frame, value):
    """Keyframe an object's overall opacity."""
    nt = ob.data.materials[0].node_tree
    n = nt.nodes[ob["_mul"]]
    n.inputs[1].default_value = value
    n.inputs[1].keyframe_insert("default_value", frame=frame)


def glow_at(loc, size, strength, color=(1, 1, 1)):
    ob = plane("glow.png", size, loc, strength=strength)
    nt = ob.data.materials[0].node_tree
    nt.nodes[ob["_emi"]].inputs['Color'].default_value = (*color, 1)
    return ob


def key(ob, frame, loc=None, rot=None, scale=None):
    if loc is not None:
        ob.location = loc
        ob.keyframe_insert("location", frame=frame)
    if rot is not None:
        ob.rotation_euler = Euler(
            (math.pi / 2 + rot[0], rot[1], rot[2]), 'XYZ')
        ob.keyframe_insert("rotation_euler", frame=frame)
    if scale is not None:
        base = ob.scale.x / ob.scale.y
        ob.scale = (scale * base, scale, 1)
        ob.keyframe_insert("scale", frame=frame)


def camkey(frame, loc=None, rot=None, lens=None):
    if loc is not None:
        cam.location = loc
        cam.keyframe_insert("location", frame=frame)
    if rot is not None:
        cam.rotation_euler = Euler(
            (math.pi / 2 + rot[0], rot[1], rot[2]), 'XYZ')
        cam.keyframe_insert("rotation_euler", frame=frame)
    if lens is not None:
        cam_data.lens = lens
        cam_data.keyframe_insert("lens", frame=frame)


def ease(obj, kind='BEZIER', ex='EASE_OUT'):
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    for fc in ad.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = kind
            kp.easing = ex


PORTRAITS = ["1.png", "2.png", "4.png", "5.png", "6.png", "9.png"]


def backdrop(dist=26.0, strength=0.45, leak=0.06, follow=None):
    """The mottled paper everything sits on, plus a trace of warm leak.

    Nothing in this film is ever pure black - a collage is a physical
    object and physical things have a surface. Kept very dark on purpose:
    the fine paper grain is added at full resolution in the look pass,
    where it stays sharp. Sized 3.2x the frame so its edge can never swing
    into shot when the camera tilts.
    """
    bg = plane("paper.png", frame_h(dist) * 3.2, (0, dist, 0),
               strength=strength)
    lk = plane("leak.png", frame_h(dist * 0.9) * 3.2,
               (0.5, dist * 0.9, 0.8), strength=leak)
    if follow:
        z0, z1, f1 = follow
        for ob in (bg, lk):
            key(ob, 1, loc=(ob.location.x, ob.location.y, z0))
            key(ob, f1, loc=(ob.location.x, ob.location.y, z1))
    return bg, lk


# =================================================================== ACTS

if ACT == "eyes":
    # Three eyes open one after another in the dark. Something is watching.
    backdrop(26.0, 0.50, 0.07)
    camkey(1, loc=(0, -6.6, 0), rot=(0, 0, math.radians(-2.5)))
    camkey(NFRAMES, loc=(0, -5.2, 0), rot=(0, 0, math.radians(1.8)))
    ease(cam, ex='EASE_IN_OUT')

    for i, nm in enumerate(PORTRAITS):      # density, barely there
        x = rng.uniform(-3.0, 3.0)
        z = rng.uniform(-4.5, 4.5)
        ob = plane(nm, rng.uniform(2.0, 3.4), (x, rng.uniform(9, 15), z),
                   rot=(0, 0, math.radians(rng.uniform(-10, 10))),
                   strength=0.34)
        opa(ob, 1, 0.0); opa(ob, 30 + i * 6, 0.30); opa(ob, NFRAMES, 0.42)

    comp = plane("13.png", 5.6, (0.1, 7.0, 0.1), strength=0.5, opacity=0.0)
    opa(comp, 1, 0.0); opa(comp, 44, 0.30); opa(comp, NFRAMES, 0.42)
    key(comp, 1, rot=(0, 0, 0))
    key(comp, NFRAMES, rot=(0, 0, math.radians(24)))

    spots = [((-0.95, 1.4, 1.35), 1.55, 8),
             ((0.85, 2.6, -0.15), 1.80, 32),
             ((-0.35, 0.7, -1.65), 1.30, 56)]
    for n, (loc, size, t0) in enumerate(spots, 1):
        e = plane(f"eye{n}.png", size, loc, strength=1.7, opacity=0.0)
        opa(e, t0, 0.0); opa(e, t0 + 5, 1.0)
        opa(e, NFRAMES - 12, 1.0); opa(e, NFRAMES, 0.6)
        key(e, t0, scale=size * 0.5)
        key(e, t0 + 7, scale=size * 1.09)
        key(e, t0 + 14, scale=size)
        ease(e)
        g = glow_at((loc[0], loc[1] + 0.7, loc[2]), size * 2.6, 0.16,
                    (0.95, 0.18, 0.14))
        opa(g, t0, 0.0); opa(g, t0 + 8, 0.6); opa(g, NFRAMES, 0.3)

    for _ in range(34):
        p = (rng.uniform(-2.8, 2.8), rng.uniform(1.2, 5.0),
             rng.uniform(-4.5, 4.5))
        d = glow_at(p, rng.uniform(0.035, 0.1), 0.8)
        opa(d, 1, 0.0); opa(d, rng.randint(8, 70), rng.uniform(0.25, 0.8))
        opa(d, NFRAMES, 0.12)

elif ACT == "fall":
    # Falling down a shaft of collage. Heavy parallax, motion blur.
    top, bot = 17.0, -15.0
    backdrop(30.0, 0.46, 0.06, follow=(top, bot, NFRAMES))
    camkey(1, loc=(0.6, -5.4, top), rot=(0, 0, math.radians(3.5)))
    camkey(NFRAMES, loc=(-0.5, -5.0, bot), rot=(0, 0, math.radians(-4.5)))
    ease(cam, ex='EASE_IN_OUT')

    n = 18
    for i in range(n):
        name = PORTRAITS[i % len(PORTRAITS)]
        z = top - 0.5 - (i + rng.uniform(-0.35, 0.35)) * (top - bot) / n
        depth = rng.choice([0.5, 1.2, 2.2, 3.6, 5.4])
        side = -1 if i % 2 else 1
        x = side * rng.uniform(0.5, 2.4) * (1 + depth * 0.2)
        hgt = frame_h(depth + 5.2) * rng.uniform(0.34, 0.68)
        ob = plane(name, hgt, (x, depth, z),
                   rot=(0, 0, math.radians(rng.uniform(-16, 16))),
                   strength=1.0 if depth < 4 else 0.78)
        key(ob, 1, loc=(x, depth, z))
        key(ob, NFRAMES, loc=(x + side * rng.uniform(0.15, 0.7), depth,
                              z - rng.uniform(0.4, 1.8)))

    for i, hname in enumerate(["hand1.png", "hand2.png"] * 3):
        z = top - 3 - i * (top - bot) / 6.2
        x = (-3.0 if "1" in hname else 3.0) * rng.uniform(0.8, 1.0)
        ob = plane(hname, 3.4, (x, 0.9, z),
                   rot=(0, 0, math.radians(rng.uniform(-22, 22))))
        key(ob, 1, loc=(x, 0.9, z))
        key(ob, NFRAMES, loc=(x * 0.5, 0.9, z - 1.0))

    for _ in range(55):
        p = (rng.uniform(-3.5, 3.5), rng.uniform(0.4, 6),
             rng.uniform(bot, top))
        glow_at(p, rng.uniform(0.04, 0.14), rng.uniform(0.5, 1.2))

elif ACT == "face":
    # The emotional centre: the red face, hands below it, smoke rising.
    backdrop(24.0, 0.44, 0.07)
    camkey(1, loc=(0, -6.3, 0.1), rot=(0, 0, math.radians(1.4)))
    camkey(NFRAMES, loc=(0.1, -5.0, -0.05), rot=(0, 0, math.radians(-1.2)))
    ease(cam, ex='EASE_IN_OUT')

    face = plane("2.png", frame_h(5.2 + 3.0) * 1.02, (0, 3.0, 0.25))
    key(face, 1, loc=(0, 3.0, 0.25))
    key(face, NFRAMES, loc=(0, 3.0, 0.55))

    # hands sit low and reach IN from the bottom corners - they must frame
    # the face, never cross it
    # The hands reach in across the lower third, where the artwork is light
    # enough to silhouette them. Further out they fall off the frame edge
    # and read as unexplained black shapes.
    for nm, x, rot in (("hand1.png", -1.18, 30), ("hand2.png", 1.18, -30)):
        hd = plane(nm, 2.45, (x, 1.0, -1.95), rot=(0, 0, math.radians(rot)))
        key(hd, 1, loc=(x * 2.3, 1.0, -2.75))
        key(hd, 46, loc=(x * 1.06, 1.0, -2.0))
        key(hd, NFRAMES, loc=(x, 1.0, -1.9))
        onscreen((x, 1.0, -1.9), -5.5, 1.0, f"face hand {nm}")
        ease(hd)

    jt = plane("joint.png", 1.6, (-0.05, 0.85, -2.25),
               rot=(0, 0, math.radians(-7)), opacity=0.0)
    opa(jt, 18, 0.0); opa(jt, 32, 1.0)

    for i in range(8):
        t0 = 24 + i * 12
        x0 = 0.1 + rng.uniform(-0.3, 0.3)
        s = plane("smoke.png", rng.uniform(1.7, 3.0),
                  (x0, 0.72, -1.7), opacity=0.0,
                  rot=(0, 0, math.radians(rng.uniform(-14, 14))))
        opa(s, t0, 0.0); opa(s, t0 + 16, rng.uniform(0.28, 0.50))
        opa(s, t0 + 62, 0.0)
        key(s, t0, loc=(x0, 0.72, -1.8))
        key(s, t0 + 62, loc=(x0 + rng.uniform(-0.7, 0.7), 0.72, 2.2))
        ease(s, ex='EASE_OUT')

    for n, (x, z, sz) in enumerate([(-0.95, 1.90, 1.15), (0.92, 0.45, 1.00),
                                    (-0.70, -1.30, 0.88)], 1):
        onscreen((x, 0.5, z), -5.5, 1.0, f"face eye{n}")
        e = plane(f"eye{n}.png", sz, (x, 0.5, z), strength=1.8, opacity=0.0)
        t0 = 54 + n * 12
        opa(e, t0, 0.0); opa(e, t0 + 6, 1.0)
        opa(e, NFRAMES - 18, 1.0); opa(e, NFRAMES, 0.0)
        key(e, t0, scale=sz * 0.55); key(e, t0 + 9, scale=sz); ease(e)

elif ACT == "stars":
    # The camera lifts out of the collage and goes star shopping.
    backdrop(34.0, 0.42, 0.05)
    # The tilt used to clear the collage wall out of frame by ~f40 and not
    # reach the constellations until ~f90, leaving 2.5s of empty black in
    # the middle of the film. Hold on the wall longer, then lift.
    camkey(1, loc=(0, -5.6, -1.4), rot=(math.radians(-18), 0, 0))
    camkey(58, loc=(0, -5.6, -0.7), rot=(math.radians(-11), 0, 0))
    camkey(104, loc=(0, -5.6, 0.7), rot=(math.radians(4), 0, 0))
    camkey(NFRAMES, loc=(0, -5.6, 2.8),
           rot=(math.radians(22), 0, math.radians(2.5)))
    ease(cam, ex='EASE_IN_OUT')

    for i, nm in enumerate(PORTRAITS):      # the collage we are leaving
        x = (i - 2.5) * 1.6
        ob = plane(nm, 2.8, (x, 3.2 + (i % 3) * 1.2, -4.6),
                   rot=(math.radians(-60), 0, math.radians(rng.uniform(-9, 9))),
                   strength=0.7)
        opa(ob, 1, 1.0); opa(ob, 128, 0.45); opa(ob, NFRAMES, 0.0)

    for i in range(34):                     # his own symbol, as the stars
        ang = rng.uniform(-1.1, 1.1)
        rad = rng.uniform(7, 20)
        x = math.sin(ang) * rad * 0.6
        y = rad
        # z used to start at 0, which put every star above the down-tilted
        # camera. Let a third of them sit low enough to be in frame from
        # the first second, so the sky is never empty.
        z = rng.uniform(-6.0, 13.0) + rad * 0.3
        sz = rng.uniform(1.4, 3.2) * (rad / 14)
        st = plane("13.png", sz, (x, y, z),
                   rot=(0, 0, math.radians(rng.uniform(0, 360))),
                   strength=rng.uniform(1.6, 3.0), opacity=0.0)
        t0 = rng.randint(2, 80)
        opa(st, t0, 0.0); opa(st, t0 + rng.randint(8, 24),
                              rng.uniform(0.6, 1.0))
        key(st, 1, rot=(0, 0, 0))
        key(st, NFRAMES, rot=(0, 0, math.radians(rng.uniform(-45, 45))))
        g = glow_at((x, y + 0.5, z), sz * 1.25, rng.uniform(0.04, 0.09),
                    (1.0, 0.42, 0.34))
        opa(g, t0, 0.0); opa(g, t0 + 16, 0.8)

    hp = plane("8.png", 2.9, (0.35, 6.0, -7.0), opacity=0.0)
    opa(hp, 24, 0.0); opa(hp, 44, 1.0)
    opa(hp, NFRAMES - 26, 1.0); opa(hp, NFRAMES, 0.35)
    key(hp, 24, loc=(0.35, 6.0, -7.0), rot=(0, 0, math.radians(-18)))
    key(hp, NFRAMES, loc=(-0.15, 6.0, 6.0), rot=(0, 0, math.radians(15)))
    ease(hp, ex='EASE_IN_OUT')

elif ACT == "cards":
    # Cards tumble past. ART lands.
    backdrop(24.0, 0.46, 0.07)
    camkey(1, loc=(0, -5.7, 0), rot=(0, 0, 0))
    camkey(NFRAMES, loc=(0, -5.0, 0), rot=(0, 0, math.radians(-1.8)))

    for i in range(9):
        y = rng.uniform(0.5, 4.2)
        x0 = rng.uniform(-3.4, 3.4)
        z0 = 3.6 + i * 1.15
        ob = plane("7.png", rng.uniform(1.6, 3.2), (x0, y, z0),
                   rot=(0, 0, 0), strength=0.98)
        r0 = rng.uniform(-1, 1) * 3
        key(ob, 1, loc=(x0, y, z0), rot=(0, 0, r0))
        key(ob, NFRAMES, loc=(x0 + rng.uniform(-1.4, 1.4), y, z0 - 16),
            rot=(rng.uniform(-2, 2), rng.uniform(-3, 3),
                 r0 + rng.uniform(-4, 4)))

    art = plane("3.png", 3.3, (0, 2.2, 0.2), opacity=0.0)
    opa(art, 42, 0.0); opa(art, 48, 1.0)
    key(art, 42, loc=(0, 9.5, 1.8), scale=3.3 * 2.3)
    key(art, 60, loc=(0, 2.0, 0.12), scale=3.3 * 0.95)
    key(art, 70, loc=(0, 2.2, 0.2), scale=3.3)
    key(art, NFRAMES, loc=(0, 2.4, 0.2), scale=3.3)
    ease(art)

    pt = plane("12.png", 2.0, (-1.42, 1.1, -1.55), opacity=0.0)
    opa(pt, 68, 0.0); opa(pt, 76, 1.0)
    key(pt, 68, loc=(-2.9, 1.1, -1.65))
    key(pt, 88, loc=(-1.52, 1.1, -1.58))
    key(pt, NFRAMES, loc=(-1.42, 1.1, -1.55))
    onscreen((-1.42, 1.1, -1.55), -5.4, 1.0, "cards pointer")
    ease(pt)

elif ACT == "end":
    # It closes the way it opened.
    bg, lk = backdrop(24.0, 0.46, 0.07)
    opa(bg, 1, 1.0); opa(bg, 74, 1.0); opa(bg, NFRAMES, 0.0)
    opa(lk, 1, 1.0); opa(lk, 74, 1.0); opa(lk, NFRAMES, 0.0)
    camkey(1, loc=(0, -5.0, 0), rot=(0, 0, math.radians(-1.8)))
    camkey(NFRAMES, loc=(0, -6.8, 0), rot=(0, 0, math.radians(1.2)))
    ease(cam, ex='EASE_IN_OUT')

    art = plane("3.png", 3.3, (0, 2.4, 0.2))
    opa(art, 1, 1.0); opa(art, 66, 1.0); opa(art, NFRAMES - 2, 0.0)

    pt = plane("12.png", 2.0, (-1.42, 1.1, -1.55))
    opa(pt, 1, 1.0); opa(pt, 24, 1.0); opa(pt, 44, 0.0)

    for n, (x, z, sz) in enumerate([(-1.22, 2.25, 1.05), (1.25, 0.45, 0.92),
                                    (-0.3, -2.05, 0.80)], 1):
        onscreen((x, 1.3, z), -5.9, 1.0, f"end eye{n}")
        e = plane(f"eye{n}.png", sz, (x, 1.3, z), strength=1.8, opacity=0.0)
        t0 = 8 + n * 9
        opa(e, t0, 0.0); opa(e, t0 + 6, 1.0)
        opa(e, 68 + n * 6, 1.0); opa(e, 82 + n * 6, 0.0)
        key(e, t0, scale=sz * 0.55); key(e, t0 + 9, scale=sz); ease(e)

    comp = plane("13.png", 5.0, (0, 6.5, 0), strength=0.45, opacity=0.0)
    opa(comp, 1, 0.35); opa(comp, 70, 0.25); opa(comp, NFRAMES, 0.0)
    key(comp, 1, rot=(0, 0, 0)); key(comp, NFRAMES, rot=(0, 0, math.radians(18)))

else:
    raise SystemExit(f"unknown act {ACT}")

# ------------------------------------------------------------------ render
os.makedirs(OUTDIR, exist_ok=True)
sc.render.filepath = os.path.join(OUTDIR, "f")
print(f"ACT={ACT} frames={NFRAMES} res={W}x{H} objects={len(bpy.data.objects)}")
only = os.environ.get("BL_FRAME")          # re-render a single dropped frame
if only:
    sc.frame_start = sc.frame_end = int(only)
bpy.ops.render.render(animation=True)
print(f"DONE {ACT}")
