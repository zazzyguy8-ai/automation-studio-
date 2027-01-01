"""A blocky character, built from boxes, jointed at shoulders and hips.

Proportions are Minecraft's (head 8 units, body 8x4x12, limbs 4x4x12 on a
16-units-to-the-metre grid), because that silhouette is what reads as
"Minecraft" or "Roblox" to a viewer - not the textures.  Every limb hangs off
an Empty placed at the real joint, so animating is rotating six empties.
"""
import math
import bpy
from .cel import cel_material, flat_material, add_outline

U = 1.0 / 16.0  # one Minecraft pixel, in metres


def _box(name, size, centre, parent=None, origin=(0, 0, 0)):
    """`centre` and `origin` are both in world space; the object is placed in
    the parent's local space by subtracting the parent's world origin.  Doing
    the arithmetic here instead of through matrix_parent_inverse avoids
    depending on a depsgraph update that has not run yet - which silently
    scattered the limbs the first time this was built."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    o = bpy.context.object
    o.name = name
    o.scale = (size[0], size[1], size[2])  # base cube has edge 1
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if parent:
        o.parent = parent
    o.location = (centre[0] - origin[0], centre[1] - origin[1],
                  centre[2] - origin[2])
    return o


def _empty(name, loc, parent=None, origin=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.08
    bpy.context.collection.objects.link(e)
    if parent:
        e.parent = parent
    e.location = (loc[0] - origin[0], loc[1] - origin[1], loc[2] - origin[2])
    return e


PALETTES = {
    "steve":  dict(skin=(0.78, 0.56, 0.40), shirt=(0.18, 0.65, 0.62),
                   trousers=(0.25, 0.28, 0.58), hair=(0.22, 0.14, 0.09)),
    "alex":   dict(skin=(0.93, 0.74, 0.58), shirt=(0.45, 0.72, 0.38),
                   trousers=(0.48, 0.34, 0.24), hair=(0.85, 0.48, 0.18)),
    "noir":   dict(skin=(0.90, 0.72, 0.60), shirt=(0.14, 0.15, 0.20),
                   trousers=(0.10, 0.11, 0.14), hair=(0.09, 0.09, 0.11)),
    "candy":  dict(skin=(0.99, 0.82, 0.72), shirt=(0.95, 0.33, 0.55),
                   trousers=(0.30, 0.22, 0.45), hair=(0.99, 0.85, 0.35)),
}


class Character:
    """Root is at the feet. `root.location` moves the whole figure."""

    def __init__(self, name="char", palette="steve", outline=0.014):
        p = PALETTES[palette] if isinstance(palette, str) else palette
        self.name = name
        self.root = _empty(f"{name}.root", (0, 0, 0))

        m_skin = cel_material(f"{name}.skin", p["skin"])
        m_shirt = cel_material(f"{name}.shirt", p["shirt"])
        m_trou = cel_material(f"{name}.trousers", p["trousers"])
        m_hair = cel_material(f"{name}.hair", p["hair"])

        # torso: 8 wide, 4 deep, 12 tall, sitting on top of 12-unit legs.
        # World z of each joint, kept as plain numbers so every child can be
        # placed relative to its own parent without guessing.
        Z_HIP, Z_NECK = 12 * U, 24 * U
        self.hips = _empty(f"{name}.hips", (0, 0, Z_HIP), self.root)
        self.torso = _box(f"{name}.torso", (8 * U, 4 * U, 12 * U),
                          (0, 0, 18 * U), self.hips, (0, 0, Z_HIP))
        self.torso.data.materials.append(m_shirt)

        self.neck = _empty(f"{name}.neck", (0, 0, Z_NECK), self.hips,
                           (0, 0, Z_HIP))
        self.head = _box(f"{name}.head", (8 * U, 8 * U, 8 * U),
                         (0, 0, 28 * U), self.neck, (0, 0, Z_NECK))
        self.head.data.materials.append(m_skin)
        self.hairpiece = _box(f"{name}.hair", (8.4 * U, 8.4 * U, 3.2 * U),
                              (0, 0, 30.8 * U), self.neck, (0, 0, Z_NECK))
        self.hairpiece.data.materials.append(m_hair)

        self.limbs = {}
        for side, x in (("L", 1), ("R", -1)):
            z_sh = 23 * U
            sh = _empty(f"{name}.shoulder{side}", (x * 6 * U, 0, z_sh),
                        self.hips, (0, 0, Z_HIP))
            arm = _box(f"{name}.arm{side}", (4 * U, 4 * U, 12 * U),
                       (x * 6 * U, 0, 17 * U), sh, (x * 6 * U, 0, z_sh))
            arm.data.materials.append(m_skin)
            hip = _empty(f"{name}.hip{side}", (x * 2 * U, 0, Z_HIP), self.root)
            leg = _box(f"{name}.leg{side}", (4 * U, 4 * U, 12 * U),
                       (x * 2 * U, 0, 6 * U), hip, (x * 2 * U, 0, Z_HIP))
            leg.data.materials.append(m_trou)
            self.limbs[f"shoulder{side}"] = sh
            self.limbs[f"hip{side}"] = hip
            self.limbs[f"arm{side}"] = arm
            self.limbs[f"leg{side}"] = leg

        self._face(m_skin)

        self.meshes = [self.torso, self.head, self.hairpiece] + [
            v for k, v in self.limbs.items() if k.startswith(("arm", "leg"))
        ]
        if outline:
            for m in self.meshes:
                add_outline(m, outline)

    def _face(self, skin):
        """Eyes and mouth as thin plates just proud of the front face, so they
        never z-fight and they inherit the head's motion for free."""
        Z_NECK = 24 * U
        org = (0, 0, Z_NECK)
        y = -4.05 * U
        white = flat_material(f"{self.name}.eyewhite", (0.97, 0.97, 0.98))
        pupil = flat_material(f"{self.name}.pupil", (0.07, 0.08, 0.12))
        mouth = flat_material(f"{self.name}.mouth", (0.42, 0.20, 0.22))
        for x in (-2 * U, 2 * U):
            e = _box(f"{self.name}.eye", (2 * U, 0.2 * U, 2 * U),
                     (x, y, 29 * U), self.neck, org)
            e.data.materials.append(white)
            pu = _box(f"{self.name}.pupil", (1 * U, 0.25 * U, 1.4 * U),
                      (x + (0.35 * U if x > 0 else -0.35 * U), y - 0.06 * U,
                       29 * U), self.neck, org)
            pu.data.materials.append(pupil)
        mo = _box(f"{self.name}.mouth", (3 * U, 0.2 * U, 0.9 * U),
                  (0, y, 26.2 * U), self.neck, org)
        mo.data.materials.append(mouth)

    # ---- posing -------------------------------------------------------
    def place(self, x=0.0, y=0.0, z=0.0, facing=0.0):
        self.root.location = (x, y, z)
        self.root.rotation_euler = (0, 0, math.radians(facing))

    def pose(self, **deg):
        """pose(shoulderL=-35, hipR=20, neck=8, lean=4) - degrees, X axis."""
        for k, v in deg.items():
            if k == "neck":
                self.neck.rotation_euler.x = math.radians(v)
            elif k == "lean":
                self.hips.rotation_euler.x = math.radians(v)
            elif k == "turn":
                self.neck.rotation_euler.z = math.radians(v)
            else:
                self.limbs[k].rotation_euler.x = math.radians(v)

    def key(self, frame):
        self.root.keyframe_insert("location", frame=frame)
        self.root.keyframe_insert("rotation_euler", frame=frame)
        self.hips.keyframe_insert("rotation_euler", frame=frame)
        self.neck.keyframe_insert("rotation_euler", frame=frame)
        for k in ("shoulderL", "shoulderR", "hipL", "hipR"):
            self.limbs[k].keyframe_insert("rotation_euler", frame=frame)

    def walk(self, f0, f1, fps, steps_per_second=1.7, swing=38.0, bob=0.03):
        """Keys a walk cycle across a frame range. Arms counter the legs."""
        for f in range(f0, f1 + 1):
            t = (f - f0) / fps
            ph = 2 * math.pi * steps_per_second * t
            self.pose(hipL=swing * math.sin(ph), hipR=-swing * math.sin(ph),
                      shoulderL=-swing * 0.75 * math.sin(ph),
                      shoulderR=swing * 0.75 * math.sin(ph),
                      lean=3.0)
            base = self.root.location
            self.root.location = (base[0], base[1],
                                  abs(math.sin(ph)) * bob)
            self.key(f)
