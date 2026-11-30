"""The hero crow: CC0 raven by Teh_Bucket (OpenGameArt, "raven 0"), cleaned up.

blender --background --python-exit-code 1 --python tools/blender/build_crow.py -- [--preview]

- mirror applied, edge-split dropped, one level of subdivision baked in so the
  silhouette is smooth at close range (weights follow the subdivision)
- the painted texture is desaturated and darkened: real ravens are black,
  including legs and beak; the look comes from a blue-violet sheen instead
- scaled from the source's 4 m wingspan to a raven's ~1.15 m
- exports public/models/crow.glb with two clips: "stand" and "fly" (34 frames @ 24 fps)
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SRC = kd.SOURCE / "external" / "raven" / "raven.blend"
OUT = kd.ROOT / "public" / "models" / "crow.glb"
SCALE = 1.15 / 4.07

bpy.ops.wm.open_mainfile(filepath=str(SRC))
kd.use_gpu()
arm = bpy.data.objects["raven_armature"]
mesh = bpy.data.objects["raven_mesh"]
for o in list(bpy.data.objects):
    if o not in (arm, mesh):
        bpy.data.objects.remove(o, do_unlink=True)

# ------------------------------------------------------------------ geometry
for o in (arm, mesh):
    o.hide_viewport = False
    o.hide_set(False)
    o.hide_select = False
    if o.name not in bpy.context.view_layer.objects:
        bpy.context.scene.collection.objects.link(o)
if bpy.context.object and bpy.context.object.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.objects.active = mesh
mesh.select_set(True)
for md in list(mesh.modifiers):
    if md.type == "EDGE_SPLIT":
        mesh.modifiers.remove(md)
bpy.ops.object.modifier_apply(modifier="Mirror")
sub = mesh.modifiers.new("Subdivision", "SUBSURF")
sub.levels = sub.render_levels = 1
# Subsurf must come before the armature to be applied.
while mesh.modifiers[0].name != "Subdivision":
    bpy.ops.object.modifier_move_up(modifier="Subdivision")
bpy.ops.object.modifier_apply(modifier="Subdivision")
for p in mesh.data.polygons:
    p.use_smooth = True

# Real-world size: scale the armature (mesh is parented), then apply.
arm.scale = (SCALE,) * 3
arm.location = (0, 0, 0)
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
mesh.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
# Applying scale to an armature leaves action translations in old units; fix them.
for action in bpy.data.actions:
    for fc in getattr(action, "fcurves", []) or []:
        if fc.data_path.endswith("location"):
            for kp in fc.keyframe_points:
                kp.co.y *= SCALE
                kp.handle_left.y *= SCALE
                kp.handle_right.y *= SCALE
    # Blender 5 layered actions keep curves in channelbags.
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    if fc.data_path.endswith("location"):
                        for kp in fc.keyframe_points:
                            kp.co.y *= SCALE
                            kp.handle_left.y *= SCALE
                            kp.handle_right.y *= SCALE

# ------------------------------------------------------------------ material
img = bpy.data.images["raven"]
w, h = img.size
px = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(px)
px = px.reshape(-1, 4)
lum = px[:, :3] @ np.array([.2126, .7152, .0722], dtype=np.float32)
# Keep the painted feather striations as value variation only, pushed near black.
val = .018 + .07 * np.clip(lum / max(lum.max(), 1e-3), 0, 1) ** 1.4
out = np.stack([val * .92, val * .95, val * 1.08, np.ones_like(val)], axis=1)
dark = bpy.data.images.new("crow_albedo", w, h, alpha=False)
dark.pixels.foreach_set(out.ravel())
dark.filepath_raw = str(kd.BUILD / "tex" / "crow_albedo.png")
dark.file_format = "PNG"
dark.save()

# Feather striations as a tangent-space normal map from the painted luminance.
L = lum.reshape(h, w)
L = (L - L.min()) / max(np.ptp(L), 1e-3)
gx = (np.roll(L, -1, 1) - np.roll(L, 1, 1)) * 2.2
gy = (np.roll(L, -1, 0) - np.roll(L, 1, 0)) * 2.2
n = np.stack([-gx, -gy, np.ones_like(L)], axis=-1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
nrm = np.concatenate([n * .5 + .5, np.ones((h, w, 1))], axis=-1).astype(np.float32)
nimg = bpy.data.images.new("crow_normal", w, h, alpha=False)
nimg.colorspace_settings.name = "Non-Color"
nimg.pixels.foreach_set(nrm.ravel())
nimg.filepath_raw = str(kd.BUILD / "tex" / "crow_normal.png")
nimg.file_format = "PNG"
nimg.save()

mat = bpy.data.materials.new("Crow_Feathers")
nt = mat.node_tree
bsdf = nt.nodes.get("Principled BSDF")
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = dark
nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
ntex = nt.nodes.new("ShaderNodeTexImage")
ntex.image = nimg
nmap = nt.nodes.new("ShaderNodeNormalMap")
nmap.inputs["Strength"].default_value = 1.0
nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
bsdf.inputs["Roughness"].default_value = .62
bsdf.inputs["Specular IOR Level"].default_value = .4
bsdf.inputs["Sheen Weight"].default_value = .45
bsdf.inputs["Sheen Roughness"].default_value = .5
bsdf.inputs["Sheen Tint"].default_value = (.28, .32, .62, 1)
mesh.data.materials.clear()
mesh.data.materials.append(mat)

arm.name = "Crow"
mesh.name = "Crow_Body"
print("KD crow faces", len(mesh.data.polygons), "dims", tuple(round(d, 3) for d in mesh.dimensions))

# ------------------------------------------------------------------ actions
# One NLA track per clip so the exporter writes them as separate animations.
arm.animation_data_create()
arm.animation_data.action = None
for action in bpy.data.actions:
    if action.name not in ("fly", "stand"):
        continue
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    strip = track.strips.new(action.name, int(action.frame_range[0]), action)
    strip.name = action.name

if "--preview" in ARGS:
    scene = bpy.context.scene
    arm.animation_data.action = bpy.data.actions["stand"]
    kd.world_hdri("qwantani_night_puresky", .4)
    kd.area("Rim", (-.6, .9, .9), (.6, .6), 60, (.65, .75, 1.0), rot=(0.9, 0, 3.3))
    kd.area("Key", (.8, -.8, .6), (.5, .5), 25, (1.0, .7, .4), rot=(1.1, 0, .8))
    kd.render_preview(kd.REVIEW / "crow_cycles_stand.jpg", (.35, .85, .22), (0, 0, .05), lens=50, samples=96, res=(900, 900))
    arm.animation_data.action = bpy.data.actions["fly"]
    scene.frame_set(8)
    kd.render_preview(kd.REVIEW / "crow_cycles_fly.jpg", (1.2, -1.4, .6), (0, 0, .1), lens=40, samples=96, res=(900, 900))
    arm.animation_data.action = None
    for o in list(bpy.data.objects):
        if o.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(o, do_unlink=True)

kd.save_blend(kd.SOURCE / "crow.blend")
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(
    filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=False,
    export_skins=True, export_animations=True, export_animation_mode="NLA_TRACKS",
    export_materials="EXPORT", export_image_format="WEBP", export_cameras=False, export_lights=False,
)
print("KD exported", OUT, OUT.stat().st_size)
