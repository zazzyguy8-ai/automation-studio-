"""Ground, sky and blocky set dressing."""
import math, random
import bpy
from .cel import cel_material, flat_material, add_outline

U = 1.0 / 16.0


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")


def sky(top=(0.38, 0.66, 0.95), bottom=(0.82, 0.90, 0.99)):
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_WORLD":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_WORLD"][0]
    tex = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value = -0.35
    rng.inputs["From Max"].default_value = 0.55
    rng.clamp = True
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = tuple(bottom) + (1,)
    ramp.color_ramp.elements[1].color = tuple(top) + (1,)
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(tex.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], rng.inputs["Value"])
    nt.links.new(rng.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def ground(colour=(0.34, 0.63, 0.28), size=120):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    g = bpy.context.object
    g.name = "ground"
    g.data.materials.append(cel_material("ground", colour, shade=0.88))
    return g


def block(name, size, centre, colour, outline=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0], size[1], size[2])  # base cube has edge 1
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(cel_material(name, colour))
    if outline:
        add_outline(o, outline)
    return o


def tree(x, y, seed=0, scale=1.0):
    r = random.Random(seed)
    h = (3.0 + r.random() * 1.6) * scale
    block(f"trunk{seed}", (0.34 * scale, 0.34 * scale, h), (x, y, h / 2),
          (0.34, 0.22, 0.13))
    for i, (dz, s) in enumerate(((0.0, 2.0), (0.75, 1.45), (1.35, 0.85))):
        block(f"leaf{seed}_{i}",
              (s * scale, s * scale, 0.75 * scale),
              (x, y, h + dz * scale),
              (0.18 + 0.05 * r.random(), 0.52 + 0.08 * r.random(), 0.22))


def cloud(x, y, z, seed=0, scale=1.0):
    r = random.Random(seed + 991)
    for i in range(r.randint(3, 5)):
        block(f"cloud{seed}_{i}",
              (2.2 * scale * (0.6 + r.random()), 1.6 * scale, 0.9 * scale),
              (x + r.uniform(-1.6, 1.6) * scale, y + r.uniform(-0.8, 0.8) * scale,
               z + r.uniform(-0.25, 0.25) * scale),
              (0.99, 0.99, 1.0), outline=0.03)


def camera(loc, look_at=(0, 0, 1.4), lens=42.0):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    cam.data.lens = lens
    tgt = bpy.data.objects.new("cam.target", None)
    tgt.location = look_at
    bpy.context.collection.objects.link(tgt)
    c = cam.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    bpy.context.scene.camera = cam
    return cam, tgt
