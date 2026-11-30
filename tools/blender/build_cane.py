"""The hero's walking cane: black lacquered wood, a crow's head handle cast in
silver (our own design, after the books' description of Kaz Brekker's cane:
an unofficial homage, like the rest of the site).

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_cane.py -- [--preview]

Writes assets/build/cane-raw.glb (web copy: node scripts/build-web-assets.mjs cane).

Blender frame: the cane stands on z = 0 along +z, the crow looks along +y.
glTF turns +y into three.js -z.

The head is sculpted as a signed distance field (skull, crown, brows, cheeks,
throat, the bristled base of the beak, a long crow's beak curving down at
the tip, the neck; smoothly blended), with overlapping feathers set into its
surface as scallops, meshed through OpenVDB. Its tarnish is baked ambient
occlusion: dark in the feathers' grooves and round the eyes, bright where a
hand wears it.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
import openvdb

sys.path.insert(0, str(Path(__file__).parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
ROOT = kd.ROOT
OUT_GLB = ROOT / "assets" / "build" / "cane-raw.glb"
WORK = ROOT / "assets" / "source" / "cane"
WORK.mkdir(parents=True, exist_ok=True)

LENGTH = .92            # floor to the top of the crow's head
SHAFT_R0, SHAFT_R1 = .0125, .0105   # shaft radius under the collar, and at the foot
HEAD_Z = LENGTH - .021  # the head's centre (the skull rises ~2 cm above it)
VOXEL = .0003

# ------------------------------------------------------------------ the head as an SDF


def ellipsoid(p, c, r):
    q = [(p[i] - c[i]) / r[i] for i in range(3)]
    return (np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) - 1) * min(r)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def smooth01(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


BEAK_Y0, BEAK_Y1 = .015, .056


def beak_frame(y):
    """Along the beak (t 0..1): its half width, half height and centre line (z). A crow's
    beak is heavy: deep at the base, the culmen arching down to the tip."""
    t = np.clip((y - BEAK_Y0) / (BEAK_Y1 - BEAK_Y0), 0, 1)
    w = .0078 * (1 - t) ** .62 + .0005
    h = .0098 * (1 - t) ** .58 + .0005
    zc = -.0015 - .0085 * t ** 2.1
    return t, w, h, zc


def beak(p):
    x, y, z = p
    t, w, h, zc = beak_frame(y)
    # The culmen (top ridge) is peaked: the section narrows above its centre.
    up = np.clip((z - zc) / h, 0, 1)
    w = w * (1 - .35 * up)
    d = (np.sqrt((x / w) ** 2 + ((z - zc) / h) ** 2) - 1) * np.minimum(w, h)
    d = np.maximum(d, y - BEAK_Y1)
    d = np.maximum(d, BEAK_Y0 - .008 - y)
    # The seam between the mandibles, cut along each side.
    seam = zc - .3 * h
    groove = .00035 * np.exp(-((z - seam) / .0005) ** 2) * smooth01(BEAK_Y0 + .002, BEAK_Y0 + .008, y) * (1 - smooth01(BEAK_Y1 - .004, BEAK_Y1, y))
    return d + groove


EYE = (.0152, .0082, .0032)
EYE_R = .0032


def hash2(a, b):
    v = np.sin(a * 127.1 + b * 311.7) * 43758.5453
    return v - np.floor(v)


def scales(u, across, pointed):
    """Overlapping feathers on a (u: rows, running away from the beak; across: cells) grid,
    each a little different in size and set: height rising to its tip, then a drop to the
    next feather. `pointed` 0 rounded (crown) .. 1 pointed (the throat's hackles)."""
    row = np.floor(u)
    across = across + .5 * (row % 2) + .3 * (hash2(row, 7.1) - .5)
    cell = np.floor(across)
    fu, fv = u - row, across - cell - .5
    jitter = hash2(row, cell)
    fu = fu + .18 * (jitter - .5)
    edge = (.9 - .1 * jitter) - (1.6 * fv ** 2) * (1 - pointed) - (1.5 * np.abs(fv)) * pointed
    rise = np.clip(fu / np.maximum(edge, .2), 0, 1) ** 1.5
    return rise * smooth01(edge + .09, edge, fu) * (.75 + .5 * jitter)


def feathers(p, _):
    """Feathers set into the silver: back over the crown from the beak, down the neck."""
    x, y, z = p
    # Head: rows by angle from the beak's axis, cells around it; small feathers.
    sp = .0033
    v = np.stack([x, y - .014, z + .001])
    r = np.sqrt((v ** 2).sum(0)) + 1e-9
    a = np.arccos(np.clip(v[1] / r, -1, 1))          # 0 toward the beak
    b = np.arctan2(v[2], v[0])
    width = np.maximum(r * np.sin(a), 1e-4) / (sp * 1.15)
    head = scales(r * a / sp, b * width, 0) * smooth01(.25, .5, np.sin(a))
    # Neck: rows down from the head, cells around it; longer, pointed hackles.
    spn = .0036
    theta = np.arctan2(x, y + .004)
    rn = np.hypot(x, y + .004)
    neck = scales((.02 - z) / spn, theta * rn / (spn * .95), .5)
    # The neck's rows also cover the nape and the back of the skull (where the head's rows crowd).
    w = np.maximum(smooth01(-.006, -.02, z), smooth01(-.004, -.014, y))
    pattern = head * (1 - w) + neck * w
    # Smooth where there are no feathers: the beak and its base, round the eyes, near the collar.
    mask = 1 - smooth01(BEAK_Y0 - .001, BEAK_Y0 + .005, y)
    for s in (-1, 1):
        e = np.sqrt((x - s * EYE[0]) ** 2 + (y - EYE[1]) ** 2 + (z - EYE[2]) ** 2)
        mask *= smooth01(EYE_R + .0008, EYE_R + .0032, e)
    mask *= smooth01(-.052, -.044, z)
    amp = .00034 + .00014 * w
    return amp * pattern * mask


def head_sdf(p):
    x, y, z = p
    d = ellipsoid(p, (0, 0, 0), (.0185, .023, .0185))                                # skull
    d = smin(d, ellipsoid(p, (0, -.004, .0085), (.0145, .0185, .0125)), .007)        # crown, sloping to the beak
    d = smin(d, ellipsoid(p, (0, .011, .0048), (.0098, .0125, .0088)), .006)         # forehead into the culmen
    for s in (-1, 1):
        d = smin(d, ellipsoid(p, (s * .0118, .0088, .0068), (.0062, .0098, .0048)), .004)  # brows
        d = smin(d, ellipsoid(p, (s * .0092, .0085, -.0068), (.009, .0135, .0098)), .006)  # cheeks
    d = smin(d, ellipsoid(p, (0, .004, -.0185), (.0138, .0168, .0135)), .008)        # throat hackles
    d = smin(d, ellipsoid(p, (0, .0185, .0004), (.0085, .0105, .0078)), .005)        # bristles over the nostrils
    d = smin(d, beak(p), .003)
    # The neck: shorter and narrower than the head, flaring into the collar.
    t = np.clip((-.01 - z) / .042, 0, 1)
    neck_r = .0132 - .0018 * t + .0012 * smooth01(.8, 1, t)
    cy = -.004 * (1 - t)
    neck = np.hypot(x, (y - cy) / 1.05) - neck_r
    neck = np.maximum(neck, z + .006)
    neck = np.maximum(neck, -.056 - z)
    d = smin(d, neck, .01)
    # Eye sockets, for the eyes set in separately.
    for s in (-1, 1):
        e = np.sqrt((x - s * EYE[0]) ** 2 + (y - EYE[1]) ** 2 + (z - EYE[2]) ** 2) - (EYE_R + .0004)
        d = smax(d, -e, .0012)
    return d - feathers(p, None)


def head_mesh() -> bpy.types.Object:
    lo = np.array([-.026, -.032, -.058])
    hi = np.array([.026, .062, .03])
    n = np.ceil((hi - lo) / VOXEL).astype(int) + 1
    grid = np.empty(n, dtype=np.float32)
    xs = lo[0] + np.arange(n[0]) * VOXEL
    ys = lo[1] + np.arange(n[1]) * VOXEL
    for k in range(n[2]):
        zk = lo[2] + k * VOXEL
        X, Y = np.meshgrid(xs, ys, indexing="ij")
        Z = np.full_like(X, zk)
        grid[:, :, k] = -head_sdf((X, Y, Z)) / VOXEL   # density: positive inside, in voxels
    vdb = openvdb.FloatGrid()
    vdb.copyFromArray(grid)
    vdb.name = "density"
    m = [[VOXEL, 0, 0, 0], [0, VOXEL, 0, 0], [0, 0, VOXEL, 0], [lo[0], lo[1], lo[2], 1]]
    vdb.transform = openvdb.createLinearTransform(m)
    path = WORK / "head.vdb"
    openvdb.write(str(path), grids=[vdb])
    bpy.ops.object.volume_import(filepath=str(path))
    volume = bpy.context.active_object
    mesh = bpy.data.meshes.new("CaneHead")
    obj = bpy.data.objects.new("Cane_Head", mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("v2m", "VOLUME_TO_MESH")
    mod.object = volume
    mod.grid_name = "density"
    # Just above zero: the grid's background (0, outside the sampled box) must read as outside.
    mod.threshold = .001
    mod.resolution_mode = "GRID"
    mod.adaptivity = 0.0
    kd.apply_modifiers(obj)
    bpy.data.objects.remove(volume, do_unlink=True)
    # The grid's transform does not always survive the import: if the mesh came out in
    # voxel units (index space), put it back in metres.
    co = np.empty(len(obj.data.vertices) * 3, dtype=np.float64)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    print("head raw bounds", co.min(0).round(4), co.max(0).round(4))
    if np.ptp(co, axis=0).max() > 1:
        co = lo + co * VOXEL
        obj.data.vertices.foreach_set("co", co.ravel())
        obj.data.update()
    for poly in obj.data.polygons:
        poly.use_smooth = True
    print("head verts", len(obj.data.vertices))
    return obj


kd.reset()
kd.use_gpu()

# ------------------------------------------------------------------ materials


TARNISH = np.array([.16, .14, .12])   # linear: blackened silver in the grooves
POLISH = np.array([.93, .91, .87])    # where a hand wears it


def silver() -> bpy.types.Material:
    """Silver whose colour comes from the "Col" attribute (tarnish baked per vertex, below),
    so it survives into glTF as COLOR_0 (three.js multiplies it into the material's colour)."""
    mat = bpy.data.materials.new("Cane_Silver")
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = .26
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def plain(name, colour, metallic, roughness) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


SILVER = silver()
EBONY = plain("Cane_Ebony", (.012, .010, .009), 0, .3)
JET = plain("Cane_Eyes", (.004, .004, .005), 0, .08)

# ------------------------------------------------------------------ parts

head = head_mesh()
head.location = (0, 0, HEAD_Z)
head.data.materials.append(SILVER)

# The collar under the neck: a band between two beads, in the same silver.
cz = HEAD_Z - .054
collar = kd.lathe("Cane_Collar", [
    (0, cz - .03), (SHAFT_R0 + .0004, cz - .03), (SHAFT_R0 + .0012, cz - .028), (SHAFT_R0 + .0016, cz - .025),
    (SHAFT_R0 + .0009, cz - .023), (SHAFT_R0 + .0009, cz - .006), (SHAFT_R0 + .0026, cz - .004),
    (SHAFT_R0 + .0032, cz), (SHAFT_R0 + .0032, cz + .003), (SHAFT_R0 + .0022, cz + .0055), (0, cz + .0055),
], (0, 0, 0), SILVER, segments=64)

# The shaft: tapering ebony, the foot shod in a worn silver ferrule.
foot = .045
shaft = kd.lathe("Cane_Shaft", [
    (0, foot - .002), (SHAFT_R1, foot - .002),
    *[(SHAFT_R1 + (SHAFT_R0 - SHAFT_R1) * i / 12, foot + (cz - .03 - foot) * i / 12) for i in range(13)],
    (0, cz - .03),
], (0, 0, 0), EBONY, segments=48)
ferrule = kd.lathe("Cane_Ferrule", [
    (0, 0), (SHAFT_R1 - .0025, 0), (SHAFT_R1 - .0005, .0015), (SHAFT_R1 + .0006, .006),
    (SHAFT_R1 + .0006, foot + .002), (SHAFT_R1 + .0014, foot + .004), (0, foot + .004),
], (0, 0, 0), SILVER, segments=48)

eyes = []
for s in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=EYE_R, segments=24, ring_count=16, location=(s * EYE[0], EYE[1], HEAD_Z + EYE[2]))
    eye = bpy.context.active_object
    eye.name = f"Cane_Eye_{'L' if s < 0 else 'R'}"
    eye.data.materials.append(JET)
    bpy.ops.object.shade_smooth()
    eyes.append(eye)

# ------------------------------------------------------------------ tarnish: AO baked into the silver


def bake_ao(obj: bpy.types.Object) -> None:
    """Local occlusion (the feathers' grooves, round the eyes), turned into tarnish in "Col"."""
    obj.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
    obj.data.color_attributes.active_color = obj.data.color_attributes["AO"]
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.render.bake.target = "VERTEX_COLORS"
    scene.world = scene.world or bpy.data.worlds.new("World")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    scene.world.light_settings.distance = .006      # local occlusion only: the grooves, not the room
    bpy.ops.object.bake(type="AO")
    ao = np.empty(len(obj.data.vertices) * 4, dtype=np.float32)
    obj.data.color_attributes["AO"].data.foreach_get("color", ao)
    f = smooth01(.62, .97, ao.reshape(-1, 4)[:, 0])[:, None]
    col = np.concatenate([TARNISH * (1 - f) + POLISH * f, np.ones((len(f), 1))], axis=1).astype(np.float32)
    obj.data.color_attributes["Col"].data.foreach_set("color", col.ravel())
    obj.data.color_attributes.remove(obj.data.color_attributes["AO"])


def colour_attribute(obj: bpy.types.Object) -> None:
    """Every part carries "Col" (white where nothing is baked), so joining keeps it whole."""
    attr = obj.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", np.ones(len(obj.data.vertices) * 4, dtype=np.float32))


for part in (shaft, ferrule, collar, head, *eyes):
    colour_attribute(part)
bake_ao(head)
bake_ao(collar)
bake_ao(ferrule)
# Decimate after the bake keeps the colour on the surviving vertices.
dec = head.modifiers.new("dec", "DECIMATE")
dec.ratio = min(1.0, 45000 / max(len(head.data.polygons), 1))
kd.apply_modifiers(head)
print("head tris after decimate", sum(len(p.vertices) - 2 for p in head.data.polygons))

cane = kd.join([shaft, ferrule, collar, head, *eyes], "Cane")
# Origin at the foot, standing up.
bpy.context.scene.cursor.location = (0, 0, 0)
bpy.ops.object.select_all(action="DESELECT")
cane.select_set(True)
bpy.context.view_layer.objects.active = cane
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

if PREVIEW:
    world = bpy.context.scene.world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (.03, .025, .02, 1)
    kd.point("Key", (.25, .3, HEAD_Z + .25), 40, colour=(1, .85, .65), radius=.08)
    kd.point("Rim", (-.25, -.3, HEAD_Z + .1), 15, colour=(.75, .82, 1), radius=.08)
    kd.render_preview(WORK / "preview_head.jpg", cam_loc=(.16, .14, HEAD_Z + .06), look_at=(0, .012, HEAD_Z - .015), lens=85, samples=64, res=(1200, 1200))
    kd.render_preview(WORK / "preview_side.jpg", cam_loc=(.22, .0, HEAD_Z - .01), look_at=(0, .012, HEAD_Z - .02), lens=85, samples=64, res=(1200, 1200))
    kd.render_preview(WORK / "preview_full.jpg", cam_loc=(1.6, .3, .55), look_at=(0, 0, .46), lens=50, samples=48, res=(800, 1200))

kd.export_glb(OUT_GLB, [cane])
print("wrote", OUT_GLB)
