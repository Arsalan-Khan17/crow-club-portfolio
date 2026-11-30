"""The Crow Club private card room.

blender --background --factory-startup --python tools/blender/build_room.py -- [--preview]

Blender coords (metres, Z up). Origin = floor under the table centre.
Room x in [-4.5, 4.5], y in [-4, 4], height 4.0. Table long axis along X,
felt top at z = 0.78 (three.js y = 0.78). Camera enters from the -y side.
The window is on the back wall (y = +4) and looks out over the canal.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
W, D, H = 9.0, 8.0, 4.0
TABLE_Z = .78

kd.reset()
scene = bpy.context.scene

FLOOR = kd.pbr("Floor_Oak", "old_wood_floor", tint=(.7, .6, .55), rough_scale=.8)
PANEL = kd.pbr("Wainscot", "dark_paneled_wood", tint=(.75, .62, .55))
DAMASK = kd.pbr("Damask", "quatrefoil_jacquard_fabric", tint=(.5, .26, .26))
CEIL = kd.pbr("Ceiling_Planks", "dark_wooden_planks", tint=(.45, .38, .34))
WOOD = kd.pbr("Rosewood", "rosewood_veneer1", tint=(.55, .38, .3), rough_scale=.6)
PLANK = kd.pbr("Tavern_Planks", "wood_table_worn", tint=(.42, .34, .29), rough_scale=1.15)
ROUGH = kd.pbr("Tavern_Timber", "rough_wood", tint=(.42, .34, .28))
DRAPE = kd.pbr("Drape", "velour_velvet", tint=(.42, .07, .09))
FRAME = kd.pbr("Room_Window_Frame", None, colour=(.08, .06, .05), roughness=.5)
GLASS = kd.pbr("Room_Glass", None, colour=(.02, .025, .03), roughness=.03, alpha=.18)
IRON = kd.pbr("Room_Iron", None, colour=(.03, .03, .03), roughness=.4, metallic=1.0)
BACKDROP_IMG = kd.BUILD / "tex" / "window_view.jpg"
BACKDROP = kd.pbr("Window_View", None, emission_image=BACKDROP_IMG if BACKDROP_IMG.exists() else None,
                  emission=(.05, .07, .1) if not BACKDROP_IMG.exists() else None, emission_strength=.85, roughness=1)

SHELL = kd.collection("Shell")
PROPS = kd.collection("Props")
LIGHTS = kd.collection("Lights")
shell, table = [], []

# ---------------------------------------------------------------- shell
T = .25
# The club hall. The private corner where the story plays is the old room,
# x in [-W/2, W/2], y in [-D/2, D/2] around the table at the origin; the hall
# opens out from it to the right (+x) and to the front (-y), where the street
# door is. A partition at x = W/2 (back half only) closes the corner a little.
HX1, HY0 = 13.5, -10.0          # hall extents beyond the corner
HX0, HY1 = -W / 2, D / 2
DOOR_X = 8.0                     # street door in the front wall
DOOR_Y = -1.6                    # (old side door position; the estoc still hangs there)
shell.append(kd.box("floor", (HX1 - HX0, HY1 - HY0, .1), (HX0, HY0, -.1), FLOOR))
shell.append(kd.box("ceiling", (HX1 - HX0, HY1 - HY0, .1), (HX0, HY0, H), CEIL))
bx = HX0 + 1.9
while bx < HX1 - .5:
    shell.append(kd.box("beam", (.32, HY1 - HY0, .3), (bx - .16, HY0, H - .3), CEIL))
    bx += 2.6
walls = {
    "back": ((HX1 - HX0 + 2 * T, T, H), (HX0 - T, HY1, 0)),
    "front": ((HX1 - HX0 + 2 * T, T, H), (HX0 - T, HY0 - T, 0)),
    "left": ((T, HY1 - HY0, H), (HX0 - T, HY0, 0)),
    "right": ((T, HY1 - HY0, H), (HX1, HY0, 0)),
    "partition": ((.2, HY1 - .4, H), (W / 2, .4, 0)),
}
wall_objs = {k: kd.box(f"wall_{k}", sz, l, DAMASK) for k, (sz, l) in walls.items()}
# Window in the back wall (the canal view), street door in the front wall.
WIN_X, WIN_W, WIN_Z, WIN_H = 1.9, 1.5, .85, 2.55
kd.boolean_cut(wall_objs["back"], [kd.box("cut", (WIN_W, 1, WIN_H), (WIN_X - WIN_W / 2, D / 2 - .3, WIN_Z))])
kd.boolean_cut(wall_objs["front"], [kd.box("cut", (1.1, 1.2, 2.5), (DOOR_X - .55, HY0 - .6, 0))])
shell += list(wall_objs.values())

# Wainscot, chair rail, skirting, crown, following each wall (skipping openings).
def run(axis_x: bool, fixed: float, a: float, b: float, inward: float):
    """Panelled band along a wall segment from a to b."""
    if b - a < .05:
        return
    if axis_x:
        shell.append(kd.box("wainscot", (b - a, .04, 1.1), (a, fixed - (.04 if inward < 0 else 0), 0), PANEL))
        shell.append(kd.box("rail", (b - a, .09, .07), (a, fixed - (.09 if inward < 0 else 0), 1.08), WOOD))
        shell.append(kd.box("skirt", (b - a, .06, .18), (a, fixed - (.06 if inward < 0 else 0), 0), WOOD))
        shell.append(kd.box("crown", (b - a, .14, .16), (a, fixed - (.14 if inward < 0 else 0), H - .16), WOOD))
    else:
        shell.append(kd.box("wainscot", (.04, b - a, 1.1), (fixed - (.04 if inward < 0 else 0), a, 0), PANEL))
        shell.append(kd.box("rail", (.09, b - a, .07), (fixed - (.09 if inward < 0 else 0), a, 1.08), WOOD))
        shell.append(kd.box("skirt", (.06, b - a, .18), (fixed - (.06 if inward < 0 else 0), a, 0), WOOD))
        shell.append(kd.box("crown", (.14, b - a, .16), (fixed - (.14 if inward < 0 else 0), a, H - .16), WOOD))


run(True, HY1, HX0, WIN_X - WIN_W / 2 - .05, -1)   # back wall, split around the window
run(True, HY1, WIN_X + WIN_W / 2 + .05, HX1, -1)
run(True, HY0, HX0, DOOR_X - .65, 1)               # front wall, split around the street door
run(True, HY0, DOOR_X + .65, HX1, 1)
run(False, HX0, HY0, HY1, 1)                       # left
run(False, HX1, HY0, HY1, -1)                      # right
run(False, W / 2, .4, HY1, -1)                     # partition, corner side
run(False, W / 2 + .2, .4, HY1, 1)                 # partition, hall side
# Window: deep reveal frame, sashes, glass, sill; the canal view sits behind.
wx0 = WIN_X - WIN_W / 2
for sx, sy, sz, lx, ly, lz in (
    (WIN_W, .3, .08, wx0, D / 2 - .05, WIN_Z), (WIN_W, .3, .08, wx0, D / 2 - .05, WIN_Z + WIN_H - .08),
    (.08, .3, WIN_H, wx0, D / 2 - .05, WIN_Z), (.08, .3, WIN_H, wx0 + WIN_W - .08, D / 2 - .05, WIN_Z),
    (WIN_W, .1, .06, wx0, D / 2 + .08, WIN_Z + WIN_H * .55), (.05, .1, WIN_H, WIN_X - .025, D / 2 + .08, WIN_Z),
    (WIN_W + .3, .36, .06, wx0 - .15, D / 2 - .12, WIN_Z - .06),
):
    shell.append(kd.box("winframe", (sx, sy, sz), (lx, ly, lz), FRAME if sy < .35 else WOOD))
for r in (1, 2):
    for top in (0, 1):
        z = WIN_Z + (WIN_H * .55 if top else 0) + (WIN_H * (.45 if top else .55)) * r / 3
        shell.append(kd.box("bar", (WIN_W, .05, .03), (wx0, D / 2 + .1, z), FRAME))
glass = kd.box("RoomGlass", (WIN_W, .01, WIN_H), (wx0, D / 2 + .13, WIN_Z), GLASS)
backdrop = kd.box("WindowView", (9.0, .02, 5.6), (WIN_X - 4.5, D / 2 + 3.2, -1.2), BACKDROP)
me = backdrop.data
uvl = me.uv_layers.new(name="UVMap")
for poly in me.polygons:
    for li in poly.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        uvl.data[li].uv = (co.x / 9.0, co.z / 5.6)
# Street door: panelled leaf in a moulded frame, hinged on its -x edge so it
# swings into the hall as the camera arrives.
for spec in (((.12, .1, 2.6), (DOOR_X - .67, HY0, 0)), ((.12, .1, 2.6), (DOOR_X + .55, HY0, 0)),
             ((1.34, .1, .14), (DOOR_X - .67, HY0, 2.5))):
    shell.append(kd.box("door_frame", spec[0], spec[1], WOOD))
door_parts = [kd.box("door_leaf", (1.0, .06, 2.45), (DOOR_X - .5, HY0 - .12, 0), PANEL)]
for side in (-1, 1):
    for zc, hz in ((.25, .9), (1.3, .95)):
        for xc in (.1, .53):
            door_parts.append(kd.box("door_panel", (.37, .03, hz), (DOOR_X - .5 + xc, HY0 - .09 + side * .045 - .015, zc), WOOD, bevel=.01))
    door_parts.append(kd.cylinder("door_knob", .03, .08, (DOOR_X + .35, HY0 - .09 + side * .07, 1.0), IRON, rot=(math.pi / 2, 0, 0)))
door = kd.join(door_parts, "Room_Door")
kd.bake_transform(door)
kd.box_uv(door)
DOOR_HINGE = Vector((DOOR_X - .5, HY0 - .09, 0))
door.data.transform(Matrix.Translation(-DOOR_HINGE))
door.location = DOOR_HINGE
# Rug with a woven border.


def drape(name, x0, width, folds):
    """Heavy velvet drape: a vertically pleated sheet hung from a rod."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nx, nz = 48, 12
    grid = []
    for k in range(nz + 1):
        z = WIN_Z - .7 + (WIN_H + 1.1) * k / nz
        gather = 1 - .35 * math.exp(-((z - 1.1) ** 2) / .08)  # tie-back pinch
        row = []
        for i in range(nx + 1):
            u = i / nx
            x = x0 + width * (u * gather + (1 - gather) * (0 if x0 < WIN_X else 1))
            y = D / 2 - .12 - .07 * math.sin(u * folds * math.tau) ** 2 - .04
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for k in range(nz):
        for i in range(nx):
            bm.faces.new((grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(DRAPE)
    for p in mesh.polygons:
        p.use_smooth = True
    kd.link(obj, None)
    sol = obj.modifiers.new("thick", "SOLIDIFY")
    sol.thickness = .02
    return obj


shell.append(drape("drape_l", wx0 - .75, .85, 5))
shell.append(drape("drape_r", wx0 + WIN_W - .1, .85, 5))
shell.append(kd.cylinder("curtain_rod", .02, WIN_W + 1.9, (wx0 - .95, D / 2 - .2, WIN_Z + WIN_H + .32), IRON, rot=(0, math.pi / 2, 0)))

# ---------------------------------------------------------------- table
def racetrack(length: float, width: float, n: int = 24):
    """Points around a stadium shape centred at the origin, long axis X."""
    r = width / 2
    s = length / 2 - r
    pts = []
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi * i / n
        pts.append((s + r * math.cos(a), r * math.sin(a)))
    for i in range(n + 1):
        a = math.pi / 2 + math.pi * i / n
        pts.append((-s + r * math.cos(a), r * math.sin(a)))
    return pts


def slab(name, length, width, z0, z1, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = racetrack(length, width)
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(top)
    bm.faces.new(bot[::-1])
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(mat)
    kd.link(obj, None)
    for p in obj.data.polygons:
        p.use_smooth = abs(p.normal.z) < .5
    return obj


def rail(name, length, width, z, radius, mat):
    """Padded rail: a tube swept around the racetrack outline."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    path = racetrack(length - 2 * radius, width - 2 * radius, 32)[:-1]
    ring_n = 14
    rings = []
    for i, (x, y) in enumerate(path):
        px, py = path[i - 1]
        nx_, ny_ = path[(i + 1) % len(path)]
        tx, ty = nx_ - px, ny_ - py
        ln = math.hypot(tx, ty)
        ox, oy = ty / ln, -tx / ln  # outward normal (counter-clockwise path)
        ring = []
        for k in range(ring_n):
            a = math.tau * k / ring_n
            ring.append(bm.verts.new((x + ox * radius * math.cos(a), y + oy * radius * math.cos(a), z + radius * .7 * math.sin(a))))
        rings.append(ring)
    for i in range(len(rings)):
        a, b = rings[i], rings[(i + 1) % len(rings)]
        for k in range(ring_n):
            bm.faces.new((a[k], b[k], b[(k + 1) % ring_n], a[(k + 1) % ring_n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    kd.link(obj, None)
    return obj


# A tavern trestle table: seven worn planks with gaps between them, a heavy
# apron and square legs, iron straps nailed across each end.
import random as _random
_rng = _random.Random(5)
TL, TW, PLANKS = 2.5, 1.12, 7
for i in range(PLANKS):
    w = TW / PLANKS
    sag = _rng.uniform(0, .004)  # planks sit unevenly, never above the cards' surface
    length = TL + _rng.uniform(-.03, .03)
    table.append(kd.box("plank", (length, w - .007, .055), (-length / 2 + _rng.uniform(-.015, .015), -TW / 2 + i * w + .0035, TABLE_Z - .055 - sag), PLANK, bevel=.004))
for sy in (-1, 1):
    table.append(kd.box("apron_long", (TL - .36, .045, .12), (-(TL - .36) / 2, sy * (TW / 2 - .09) - .0225, TABLE_Z - .175), ROUGH))
for sx in (-1, 1):
    table.append(kd.box("apron_end", (.045, TW - .2, .12), (sx * (TL / 2 - .2) - .0225, -(TW - .2) / 2, TABLE_Z - .175), ROUGH))
    for sy in (-1, 1):
        table.append(kd.box("leg", (.11, .11, TABLE_Z - .055), (sx * (TL / 2 - .2) - .055, sy * (TW / 2 - .15) - .055, 0), ROUGH, bevel=.008))
    table.append(kd.box("foot_rail", (.06, TW - .3, .07), (sx * (TL / 2 - .2) - .03, -(TW - .3) / 2, .12), ROUGH))
    # Iron strap across the planks near each end, with nail heads.
    x = sx * (TL / 2 - .16)
    table.append(kd.box("strap", (.05, TW + .01, .005), (x - .025, -TW / 2 - .005, TABLE_Z - .003), IRON))
    for i in range(PLANKS):
        table.append(kd.cylinder("nail", .007, .006, (x, -TW / 2 + (i + .5) * TW / PLANKS, TABLE_Z + .003), IRON, verts=8))
table.append(kd.box("stretcher", (TL - .4, .07, .08), (-(TL - .4) / 2, -.035, .18), ROUGH))
table_obj = kd.join(table, "Room_Table")


def hall_table(cx, cy, rot, seed):
    """Another tavern table out in the hall (light-baked with the shell)."""
    rng = _random.Random(seed)
    parts = []
    for i in range(PLANKS):
        w = TW / PLANKS
        length = TL + rng.uniform(-.03, .03)
        parts.append(kd.box("plank", (length, w - .007, .055), (-length / 2, -TW / 2 + i * w + .0035, TABLE_Z - .055 - rng.uniform(0, .004)), PLANK))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(kd.box("leg", (.11, .11, TABLE_Z - .055), (sx * (TL / 2 - .2) - .055, sy * (TW / 2 - .15) - .055, 0), ROUGH))
        parts.append(kd.box("apron_end", (.045, TW - .2, .12), (sx * (TL / 2 - .2) - .0225, -(TW - .2) / 2, TABLE_Z - .175), ROUGH))
    for sy in (-1, 1):
        parts.append(kd.box("apron_long", (TL - .36, .045, .12), (-(TL - .36) / 2, sy * (TW / 2 - .09) - .0225, TABLE_Z - .175), ROUGH))
    parts.append(kd.box("stretcher", (TL - .4, .07, .08), (-(TL - .4) / 2, -.035, .18), ROUGH))
    t = kd.join(parts, f"HallTable_{seed}")
    bpy.context.view_layer.update()
    kd.bake_transform(t)
    t.data.transform(Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rot, 4, "Z"))
    return t


# Four more tables out in the hall: (centre x, centre y, rotation).
HALL_TABLES = [(8.6, -1.4, .12), (9.6, -6.6, -.08), (3.4, -7.1, .04), (-1.5, -6.9, -.15)]
for n, (cx, cy, rot) in enumerate(HALL_TABLES):
    shell.append(hall_table(cx, cy, rot, 11 + n))

# ---------------------------------------------------------------- props
def ph(asset, loc, rot_z=0.0, rot_x=0.0, decimate=None, name=None, scale=1.0):
    root = kd.import_ph(asset, PROPS, loc=loc, rot_z=rot_z, decimate=decimate, name=name, scale=scale)
    root.rotation_euler.x = rot_x
    return root


# Chairs. Poly Haven chairs face -Y; rotate to face the table.
# Rough farmhouse chairs (their fronts face -Y), each turned to face the
# table: rot = atan2(-x, y) + a small per-chair skew so the room looks lived in.
def chair(asset, x, y, skew, name):
    ph(asset, (x, y, 0), rot_z=math.atan2(-x, y) + skew, name=name)


chair("painted_wooden_chair_02", 1.62, 0, 0, "Chair_Merchant")
chair("painted_wooden_chair_02", -1.62, 0, 0, "Chair_Arsalan")
chair("painted_wooden_chair_02", -.5, .92, .12, "Chair_FarL")
chair("painted_wooden_chair_02", .6, 1.0, -.22, "Chair_FarR")
chair("wooden_stool_01", .25, -.98, 0, "Stool_Near")
def around(cx, cy, rot, lx, ly):
    """Point (lx, ly) in a hall table's frame -> world."""
    c, s_ = math.cos(rot), math.sin(rot)
    return cx + lx * c - ly * s_, cy + lx * s_ + ly * c


for n, (cx, cy, rot) in enumerate(HALL_TABLES):
    for k, (lx, ly) in enumerate(((1.62, 0), (-1.62, 0), (-.5, .92), (.55, -.95))):
        x, y = around(cx, cy, rot, lx, ly)
        face = math.atan2(-(x - cx), (y - cy))
        ph("painted_wooden_chair_02", (x, y, 0), rot_z=face + (n * .07 - .1), name=f"HallChair_{n}_{k}")
# The hanging card-table lamp, on rods from the ceiling.
lamp_z = TABLE_Z + .95 + .75
table_lamp = ph("caged_hanging_light", (0, 0, lamp_z), name="Table_Lamp")
for n, (cx, cy, rot) in enumerate(HALL_TABLES):
    kd.instance_of(table_lamp, PROPS, loc=(cx, cy, lamp_z), rot_z=rot, name=f"HallLamp_{n}")
    for x in (-.42, .42):
        rx, ry = around(cx, cy, rot, x, 0)
        shell.append(kd.cylinder("lamp_rod", .008, H - lamp_z, (rx, ry, lamp_z), IRON, verts=8))
# The bar along the right wall: counter, back shelves of bottles, barrels.
BAR_X = HX1 - 2.2
shell.append(kd.box("bar_counter", (.62, 9.0, 1.04), (BAR_X, -8.0, 0), ROUGH))
shell.append(kd.box("bar_top", (.78, 9.1, .06), (BAR_X - .1, -8.05, 1.04), PLANK))
shell.append(kd.box("bar_rail", (.05, 9.0, .05), (BAR_X - .14, -8.0, .22), IRON))
for zs in (1.25, 1.7, 2.15):
    shell.append(kd.box("bar_shelf", (.34, 9.0, .05), (HX1 - .36, -8.0, zs), ROUGH))
bottles = ph("wine_bottles_01", (0, -60, 0), name="Bar_Bottles")
for i in range(12):
    kd.instance_of(bottles, PROPS, loc=(HX1 - .2, -7.6 + i * .72, (1.3, 1.75, 2.2)[i % 3]), rot_z=math.pi / 2, name=f"BarBottles_{i}")
barrel = ph("wine_barrel_01", (0, -62, 0), name="Bar_Barrel")
for i, (x, y) in enumerate(((HX1 - .55, -9.3), (HX1 - 1.35, -9.45), (HX1 - .55, 2.9), (-3.6, -9.2))):
    kd.instance_of(barrel, PROPS, loc=(x, y, 0), rot_z=i * .9, name=f"Barrel_{i}")
chandelier = None
for x in (-.42, .42):
    shell.append(kd.cylinder("lamp_rod", .008, H - lamp_z, (x, 0, lamp_z), IRON, verts=8))
# On the table.
ph("metal_jug", (.72, .36, TABLE_Z), rot_z=.3, name="Jug")
# Knives on the table: one driven point-first into the wood by the Merchant,
# one lying where the hero can reach it, one left on the far side.
stuck = ph("ornate_medieval_dagger", (1.0, -.33, TABLE_Z + .24), rot_x=math.pi, rot_z=.5, name="Dagger_Stuck")
ph("fish_knife", (-.98, .34, TABLE_Z + .009), rot_x=math.pi / 2, rot_z=1.2, name="Knife_Arsalan")
ph("ornate_medieval_dagger", (-.15, .43, TABLE_Z + .012), rot_x=math.pi / 2, rot_z=-.4, name="Dagger_Far")
ph("vintage_pocket_watch", (-.25, .3, TABLE_Z + .006), rot_x=-math.pi / 2, rot_z=.6, name="Pocket_Watch")
ph("cigarette_case", (.95, .22, TABLE_Z), rot_z=1.9, name="Cigarette_Case", scale=.8)
# Around the room.
ph("GothicCabinet_01", (W / 2 - .58, 1.4, 0), rot_z=math.pi / 2, name="Cabinet")
ph("ClassicConsole_01", (-W / 2 + .3, 1.7, 0), rot_z=-math.pi / 2, name="Console")
ph("ornate_mirror_01", (-W / 2 + .05, 1.7, 1.95), rot_z=-math.pi / 2, name="Mirror", scale=1.6)
ph("brass_candleholders", (-W / 2 + .3, 1.7, .95), rot_z=-math.pi / 2, name="Candelabra")
ph("wine_bottles_01", (-W / 2 + .28, 2.15, .95), rot_z=-math.pi / 2, name="Wine")
ph("wooden_candlestick", (W / 2 - .45, 2.0, 2.36), decimate=.06, name="Candlestick")
ph("treasure_chest", (-3.6, 3.35, 0), rot_z=math.pi + .3, decimate=.12, name="Strongbox")
ph("fancy_picture_frame_01", (-1.6, D / 2 - .03, 2.35), rot_z=0, name="Painting", scale=2.2)
chandelier = ph("Chandelier_03", (-3.2, -2.6, H), name="Chandelier", scale=.8)
for i, (x, y) in enumerate(((6.2, -4.0), (11.0, -3.5), (5.0, -8.6))):
    kd.instance_of(chandelier, PROPS, loc=(x, y, H), name=f"HallChandelier_{i}")

# ------------------------------------------------- walls: posters and weapons
# Light-baked as their own group ("Room_Decor") so they sit in the same light
# as the damask behind them instead of reading as unlit cut-outs.
decor = []


def poster(name, img, centre, normal_axis, rot=0.0, size=(.5, .707), curl=.012):
    """Paper sheet with a slight cockle and lifted corners, tacked to a wall.
    normal_axis: '-y' (back wall, faces -y), '-x' (right wall), '+x' (left wall)."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(kd.BUILD / "tex" / img))
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    rnd = nt.nodes.new("ShaderNodeMath")
    rnd.operation = "ROUND"  # -> glTF alphaMode MASK for the torn edges
    nt.links.new(tex.outputs["Alpha"], rnd.inputs[0])
    nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = .82
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nx, nz = 10, 14
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    for k in range(nz + 1):
        row = []
        for i in range(nx + 1):
            u, v = i / nx, k / nz
            lift = curl * ((max(0, abs(u - .5) - .3) / .2) ** 2) * ((max(0, abs(v - .5) - .3) / .2) ** 2) * 4
            wob = .0025 * math.sin(u * 9.1 + v * 4.3) * math.sin(v * 7.7)
            row.append(bm.verts.new(((u - .5) * size[0], -(lift + wob + .004), (v - .5) * size[1])))
        grid.append(row)
    for k in range(nz):
        for i in range(nx):
            f = bm.faces.new((grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]))
            for loop, (uu, vv) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                loop[uvl].uv = (uu / nx, vv / nz)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    kd.link(obj, PROPS)
    face_rot = {"-y": 0.0, "-x": math.pi / 2, "+x": -math.pi / 2}[normal_axis]
    obj.matrix_world = Matrix.Translation(centre) @ Matrix.Rotation(face_rot, 4, "Z") @ Matrix.Rotation(rot, 4, "Y")
    for p in mesh.polygons:
        p.use_smooth = True
    decor.append(obj)
    # Tacks at the top corners.
    for sx in (-1, 1):
        tack = kd.cylinder(name + "_tack", .007, .006, (0, 0, 0), IRON, verts=10, rot=(math.pi / 2, 0, 0))
        tack.matrix_world = obj.matrix_world @ Matrix.Translation((sx * (size[0] / 2 - .03), -.008, size[1] / 2 - .03))
        decor.append(tack)
    return obj


BACK = D / 2  # inner face of the back wall
poster("Poster_Club", "poster_club.png", Vector((-.28, BACK, 1.82)), "-y", rot=math.radians(1.2), size=(.56, .79))
poster("Poster_Wanted", "poster_wanted.png", Vector((3.98, BACK, 1.86)), "-y", rot=math.radians(-2.0), size=(.5, .707))
poster("Poster_Motto", "poster_motto.png", Vector((W / 2, 2.62, 1.84)), "-x", rot=math.radians(1.6), size=(.5, .707))
poster("Poster_Harbour", "poster_harbour.png", Vector((W / 2, 3.35, 1.76)), "-x", rot=math.radians(-.8), size=(.46, .65))


def wall_piece(asset, loc, rot, scale=1.0):
    root = kd.import_ph(asset, PROPS, loc=loc, scale=scale)
    root.rotation_euler = rot
    bpy.context.view_layer.update()
    for o in root.children_recursive:
        if o.type == "MESH":
            decor.append(o)
    return root


# Crossed rifle and sabre on pegs above the strongbox (back wall, left).
wall_piece("bolt_action_rifle_7_62", (-3.25, BACK - .05, 2.3), (0, math.radians(-17), 0))
wall_piece("wooden_handle_saber", (-3.02, BACK - .1, 1.94), (0, math.radians(-62), math.pi / 2))
for x in (-3.72, -2.78):
    decor.append(kd.cylinder("peg", .012, .1, (x, BACK - .05, 2.2 + (x + 3.25) * -.3), IRON, verts=10, rot=(math.pi / 2, 0, 0)))
# Estoc laid on brackets over the door; a knife driven through the wanted poster.
wall_piece("antique_estoc", (-W / 2 + .08, DOOR_Y, 2.82), (math.pi / 2, 0, math.pi / 2))
wall_piece("fish_knife", (3.98, BACK - .06, 2.16), (math.radians(-90), 0, 0))

# ---------------------------------------------------------------- lights
WARM = (1.0, .62, .32)
# Under the caged lamp's shade: two long bulbs throwing a pool on the felt.
for x in (-.28, .28):
    # Just below the shade's opening: the model's glass bottom is opaque to Cycles,
    # so emitters placed inside the shade lit nothing.
    kd.area(f"TableLamp{x}", (x, 0, lamp_z - .79), (.45, .12), 24, WARM, col=LIGHTS, spread=math.radians(120))
kd.point("TableLampBounce", (0, 0, lamp_z - .85), 4, WARM, .3, LIGHTS)
for n, (cx, cy, rot) in enumerate(HALL_TABLES):
    for x in (-.28, .28):
        lx, ly = around(cx, cy, rot, x, 0)
        kd.area(f"HallLamp{n}{x}", (lx, ly, lamp_z - .79), (.45, .12), 20, WARM, rot=(0, 0, rot), col=LIGHTS, spread=math.radians(120))
for i, (x, y) in enumerate(((6.2, -4.0), (11.0, -3.5), (5.0, -8.6))):
    for a in range(6):
        kd.point("HallChandelier", (x + .28 * math.cos(a), y + .28 * math.sin(a), H - .62), 1.6, (1, .55, .22), .02, LIGHTS)
for y in (-6.0, -2.0, 1.5):
    kd.point("BarLight", (HX1 - .9, y, 2.4), 14, (1, .6, .3), .1, LIGHTS)
# Candles: candelabra (5 flames), candlestick, chandelier glow.
for dx in (-.33, -.18, 0, .18, .33):
    kd.point("Candle", (-W / 2 + .3, 1.7 + dx, 1.82 if abs(dx) < .01 else 1.7), 1.6, (1, .5, .18), .02, LIGHTS)
kd.point("Candle_Cab", (W / 2 - .45, 2.0, 2.62), 2.0, (1, .5, .18), .02, LIGHTS)
for a in range(6):
    kd.point("Chandelier", (-3.2 + .28 * math.cos(a), -2.6 + .28 * math.sin(a), H - .62), 1.4, (1, .55, .22), .02, LIGHTS)
# Lanterns hung on wall hooks: they are why the posters and the rack are readable.
for i, (loc, rz) in enumerate((((-2.5, D / 2 - .16, 2.12), 0.0), ((.18, D / 2 - .16, 2.2), 0.0), ((W / 2 - .16, .72, 2.12), math.pi / 2))):
    lan = kd.import_ph("wooden_lantern_01", PROPS, loc=loc, rot_z=rz, name=f"WallLantern_{i}")
    hook_to = Vector(loc) + Vector((0, .13, .42)) if rz == 0 else Vector(loc) + Vector((.13, 0, .42))
    shell.append(kd.cylinder("lantern_hook", .008, .16, hook_to, IRON, verts=8, rot=(math.pi / 2, 0, 0) if rz == 0 else (0, math.pi / 2, 0)))
    kd.point(f"Lantern_{i}", Vector(loc) + Vector((0, 0, .17)), 9, (1, .55, .24), .03, LIGHTS)
for mat in bpy.data.materials:
    if "lantern" in mat.name.lower() and "glass" in mat.name.lower():
        b = mat.node_tree.nodes.get("Principled BSDF")
        if b:
            b.inputs["Emission Color"].default_value = (1.0, .6, .3, 1)
            b.inputs["Emission Strength"].default_value = 2.5

# Moonlight through the window, and the canal's lamp glow.
kd.area("Moon_Window", (WIN_X, D / 2 + .9, WIN_Z + WIN_H + .7), (1.4, 2.0), 160, (.55, .68, 1.0),
        rot=(math.radians(-62), 0, 0), col=LIGHTS, spread=math.radians(40))
world = bpy.data.worlds.new("RoomWorld")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (.02, .018, .016, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = .4

# ------------------------------------------------------------- join + UVs
shell_obj = kd.join(shell, "Room_Shell")
for o in (shell_obj, table_obj):
    kd.bake_transform(o)
    kd.box_uv(o)
# The dagger belongs to the live-lit table set, not the baked walls.
dagger = [o for o in decor if "dagger" in o.name.lower()]
decor = [o for o in decor if o not in dagger]
for o in decor:
    for uv in list(o.data.uv_layers)[1:]:
        o.data.uv_layers.remove(uv)
    if o.data.uv_layers:
        o.data.uv_layers[0].name = "UVMap"
    else:
        kd.box_uv(o)
decor_obj = kd.join(decor, "Room_Decor")
kd.bake_transform(decor_obj)
for o in list(bpy.data.objects):
    if o.type == "EMPTY" and o.get("kd_asset") in ("bolt_action_rifle_7_62", "wooden_handle_saber", "antique_estoc", "fish_knife"):
        bpy.data.objects.remove(o, do_unlink=True)

# Shadowy figures (tools/blender/build_figures.py) standing at the room's edges,
# each turned toward the table: name -> (x, y, extra turn in radians).
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(kd.BUILD / "figures.glb"))
new_objs = [o for o in bpy.data.objects if o not in before]
figs = {o.name: o for o in new_objs if o.type == "MESH"}
# Figure_4 (the Merchant) and Figure_5 (the hero) sit at the two ends of the table.
STAGE = {"Figure_4": (1.62, 0, 0), "Figure_5": (-1.62, 0, 0),
         "Figure_1": (2.5, 3.32, .5), "Figure_0": (-2.7, 3.3, .15), "Figure_3": (3.45, -2.65, 0)}
# The crowd: decimated copies of the figures, seated at the hall tables and
# standing about the hall and the bar. Linked duplicates share one mesh each.
crowd_src = {}
for src in [f"Figure_{i}" for i in range(14)]:
    c = figs[src].copy()
    c.data = figs[src].data.copy()
    c.parent = None
    c.matrix_world = figs[src].matrix_world.copy()
    kd.link(c, PROPS)
    dec = c.modifiers.new("dec", "DECIMATE")
    dec.ratio = .4
    kd.apply_modifiers(c)
    crowd_src[src] = c
crowd = []
for n, (cx, cy, rot) in enumerate(HALL_TABLES):
    # Players: card-holders, a chin-on-hand, a woman at cards; varied per table.
    seated = [[("Figure_11", 1.62, 0), ("Figure_12", -1.62, 0)], [("Figure_4", 1.62, 0), ("Figure_13", -1.62, 0)],
              [("Figure_12", 1.62, 0)], [("Figure_11", 1.62, 0), ("Figure_5", -1.62, 0)]][n]
    for src, lx, ly in seated:
        x, y = around(cx, cy, rot, lx, ly)
        crowd.append((src, x, y, math.atan2(-(x - cx), (y - cy))))
    # An onlooker or two standing at each table.
    watchers = [(("Figure_8", .3, -1.25), ("Figure_6", -.6, 1.3)), (("Figure_10", .2, -1.3),),
                (("Figure_9", .3, -1.25), ("Figure_0", -.6, 1.3)), (("Figure_3", .2, 1.3),)][n]
    for src, lx, ly in watchers:
        x, y = around(cx, cy, rot, lx, ly)
        crowd.append((src, x, y, math.atan2(-(x - cx), (y - cy)) + .3))
# At the bar: a drinker, a woman in conversation, a man in shirtsleeves; and by the door.
for src, x, y, yaw in (("Figure_7", HX1 - 2.75, -5.2, -math.pi / 2 + .2), ("Figure_9", HX1 - 2.8, -4.3, -math.pi / 2 - .5),
                       ("Figure_10", HX1 - 2.7, .2, -math.pi / 2), ("Figure_1", 6.4, -9.0, 2.9), ("Figure_8", 11.8, -9.1, -2.6),
                       ("Figure_6", HX1 - 2.9, -1.6, -math.pi / 2 + .4)):
    crowd.append((src, x, y, yaw))
for n, (src, x, y, yaw) in enumerate(crowd):
    o = crowd_src[src].copy()
    o.name = f"Crowd_{n:02d}"
    kd.link(o, PROPS)
    o.location = (x, y, 0)
    o.rotation_mode = "XYZ"
    o.rotation_euler = (0, 0, yaw)
for c in crowd_src.values():
    bpy.data.objects.remove(c, do_unlink=True)
print("KD crowd", len(crowd))
for name in [n for n in figs if n not in STAGE]:  # unused variants
    bpy.data.objects.remove(figs.pop(name), do_unlink=True)
for name, (x, y, turn) in STAGE.items():
    o = figs[name]
    world = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = world
    o.location = (x, y, 0)
    o.rotation_mode = "XYZ"
    o.rotation_euler = (0, 0, math.atan2(-x, y) + turn)
    kd.link(o, PROPS)
for o in new_objs:
    try:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    except ReferenceError:  # already removed above (unused figure variant)
        pass
kd.link(glass, None)
kd.box_uv(glass)

print("KD room stats", len(shell_obj.data.polygons), len(table_obj.data.polygons))

if PREVIEW:
    kd.render_preview(kd.REVIEW / "room_cycles_entry.jpg", (3.4, -3.5, 2.3), (0, .4, .9), lens=24, samples=64)
    kd.render_preview(kd.REVIEW / "room_cycles_table.jpg", (.35, -1.45, 1.55), (0, .15, .78), lens=32, samples=64)
    kd.render_preview(kd.REVIEW / "room_cycles_seated.jpg", (.2, -3.0, 1.45), (0, 0, .9), lens=26, samples=64)
    door.rotation_euler.z = math.radians(170)
    kd.render_preview(kd.REVIEW / "room_cycles_door.jpg", (DOOR_X, HY0 + .4, 1.7), (2.5, -1.5, 1.1), lens=22, samples=64)
    kd.render_preview(kd.REVIEW / "room_cycles_back.jpg", (.4, -1.2, 1.6), (0, 4, 1.8), lens=20, samples=64)
    door.rotation_euler.z = 0

kd.save_blend(kd.SOURCE / "crow-club-room.blend")
print("KD saved blend")
