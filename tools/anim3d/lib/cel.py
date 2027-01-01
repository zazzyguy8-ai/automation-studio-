"""Cel shading that costs one sample.

The trick worth not re-deriving: a toon look does NOT need light transport.
The shadow terminator is computed in the shader from the surface normal and a
fixed light direction, so the image is deterministic and converges at
samples=1 with max_bounces=0.  A Toon BSDF or a real lamp would make every
frame a sampling problem and cost 10-40x for a flatter-looking result.

Outlines are inverted hulls: a solidified copy of the mesh whose front faces
are transparent, so only the backfaces - pushed out along the normal - are
visible.  Free in Cycles, resolution independent, and it does not care about
the camera.
"""
import bpy
from mathutils import Vector

# Direction the key light "comes from". Normalised in _dot_setup.
KEY = Vector((0.55, -0.45, 0.70))


def _clear(nt):
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    return [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]


def cel_material(name, base, shade=0.74, rim=None, terminator=0.08):
    """Flat two-tone material. `base` is the lit colour, `shade` multiplies it
    for the dark side, `rim` adds a third brighter band at grazing angles."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    out = _clear(nt)

    geo = nt.nodes.new("ShaderNodeNewGeometry")
    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    k = KEY.normalized()
    dot.inputs[1].default_value = (k.x, k.y, k.z)
    nt.links.new(geo.outputs["Normal"], dot.inputs[0])

    # A narrow smoothstep instead of a hard step: a 1px-hard terminator
    # aliases badly on curved geometry and reads as a rendering bug.
    band = nt.nodes.new("ShaderNodeMapRange")
    band.inputs["From Min"].default_value = 0.0
    band.inputs["From Max"].default_value = max(terminator, 1e-4)
    band.clamp = True
    nt.links.new(dot.outputs["Value"], band.inputs["Value"])

    lit = tuple(base) + (1,)
    dark = tuple(c * shade for c in base) + (1,)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[6].default_value = dark
    mix.inputs[7].default_value = lit
    nt.links.new(band.outputs["Result"], mix.inputs[0])

    col = mix.outputs[2]
    if rim is not None:
        fres = nt.nodes.new("ShaderNodeFresnel")
        fres.inputs["IOR"].default_value = 1.35
        step = nt.nodes.new("ShaderNodeMath")
        step.operation = "GREATER_THAN"
        step.inputs[1].default_value = 0.62
        nt.links.new(fres.outputs["Fac"], step.inputs[0])
        rmix = nt.nodes.new("ShaderNodeMix")
        rmix.data_type = "RGBA"
        nt.links.new(col, rmix.inputs[6])
        rmix.inputs[7].default_value = tuple(rim) + (1,)
        nt.links.new(step.outputs["Value"], rmix.inputs[0])
        col = rmix.outputs[2]

    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(col, emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return m


def flat_material(name, colour):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    out = _clear(nt)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = tuple(colour) + (1,)
    nt.links.new(e.outputs["Emission"], out.inputs["Surface"])
    return m


_OUTLINE_MAT = {}


def outline_material():
    key = "outline"
    if key not in _OUTLINE_MAT:
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        nt = m.node_tree
        out = _clear(nt)
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        black = nt.nodes.new("ShaderNodeEmission")
        black.inputs["Color"].default_value = (0.02, 0.02, 0.03, 1)
        clear = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        # The hull's normals are flipped, so the shell faces on the NEAR side
        # of the object report Backfacing=1.  Those are the ones to drop; the
        # far-side faces are what peek out at the silhouette and draw the line.
        nt.links.new(geo.outputs["Backfacing"], mix.inputs[0])
        nt.links.new(black.outputs[0], mix.inputs[1])   # facing us: the line
        nt.links.new(clear.outputs[0], mix.inputs[2])   # near side: invisible
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
        _OUTLINE_MAT[key] = m
    return _OUTLINE_MAT[key]


def add_outline(obj, width=0.012):
    """Inverted hull. Must run after the object's own material is assigned,
    because the outline material has to be slot 1."""
    obj.data.materials.append(outline_material())
    mod = obj.modifiers.new("outline", "SOLIDIFY")
    mod.thickness = width
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.material_offset = len(obj.data.materials) - 1
    return mod
