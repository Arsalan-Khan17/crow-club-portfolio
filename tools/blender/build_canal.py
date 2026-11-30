"""Ketterdam canal approach: harbour -> canal -> the Crow Club window.

blender --background --factory-startup --python tools/blender/build_canal.py -- [--preview] [--bake] [--samples N]

Layout (Blender, metres, Z up; three.js gets x, z, -y):
  harbour basin   y in [-80, -20], quays at |x| = 28..34, ships moored
  canal           y in [-20, 78],  water |x| < 7, quays |x| = 7..12
  bridge          y = 26..31
  Crow Club       facade at y = 80 facing the canal, lit window x = 0, z ~ 9
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
BAKE = "--bake" in ARGS
SAMPLES = int(ARGS[ARGS.index("--samples") + 1]) if "--samples" in ARGS else 256
QUAY_Z = 1.5
RNG = random.Random(1837)

kd.reset()
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
BRICKS = [
    kd.pbr("Brick_Dark", "brick_wall_10", rough_scale=1.0),
    kd.pbr("Brick_Red", "red_brick_03"),
    kd.pbr("Brick_Medieval", "medieval_red_brick", tint=(.85, .8, .78)),
    kd.pbr("Brick_Soot", "dark_brick_wall"),
    kd.pbr("Brick_Large", "large_red_bricks", tint=(.7, .62, .58)),
    kd.pbr("Brick_Painted", "whitewashed_brick", tint=(.62, .6, .56)),
]
PLASTER = [
    kd.pbr("Plaster_Ochre", "plastered_wall_04", tint=(.78, .62, .42)),
    kd.pbr("Plaster_Grey", "plastered_wall_04", tint=(.42, .44, .44)),
]
TRIM = kd.pbr("Trim_White", "plastered_wall_04", tint=(.86, .84, .8))
STONE = kd.pbr("Quay_Stone", "seaworn_stone_tiles", tint=(.72, .72, .7))
COBBLE = kd.pbr("Cobbles_Wet", "cobblestone_floor_08", rough_scale=.55, tint=(.8, .78, .76))
SLATE = kd.pbr("Roof_Slate", "roof_slates_02", tint=(.6, .62, .66))
DOOR_WOODS = [
    kd.pbr("Door_Green", "wood_peeling_paint_weathered", tint=(.35, .55, .42)),
    kd.pbr("Door_Oxblood", "wood_peeling_paint_weathered", tint=(.75, .3, .28)),
    kd.pbr("Door_Black", "wood_peeling_paint_weathered", tint=(.3, .3, .32)),
]
BEAM = kd.pbr("Hoist_Wood", "wood_shutter", tint=(.45, .4, .36))
# Dark-painted timber sashes (white uPVC-bright frames read as modern).
FRAME = kd.pbr("Window_Frame", None, colour=(.075, .062, .05), roughness=.62)
GLASS = kd.pbr("Window_Glass", None, colour=(.015, .017, .02), roughness=.06, metallic=.0)
LIT = kd.pbr("Window_Lit", None, emission_image=kd.BUILD / "tex" / "window_lit_atlas.png", emission_strength=4.0, roughness=.1)
IRON = kd.pbr("Cast_Iron", None, colour=(.02, .02, .022), roughness=.45, metallic=.9)
SIGN = kd.pbr("Crow_Sign", None, emission_image=kd.BUILD / "tex" / "crow_club_sign.png", emission_strength=.0, roughness=.6)
WATER = kd.pbr("Canal_Water", None, colour=(.01, .015, .016), roughness=.05)

COL_HOUSES = kd.collection("Houses")
COL_GROUND = kd.collection("Ground")
COL_PROPS = kd.collection("Props")
COL_LIGHTS = kd.collection("Lights")

# --------------------------------------------------------------- gables

def step_gable(w, H, gh):
    s = 3 if w < 6 else 4
    r = gh / s
    dx = (w * .5 - .6) / s
    right, x, z = [], w, H
    for i in range(s):
        z += r
        right.append((x, z))
        if i < s - 1:
            x -= dx
            right.append((x, z))
    left = [(w - px, pz) for px, pz in reversed(right)]
    return right + left


def neck_gable(w, H, gh):
    nw = max(1.8, w * .42)
    x1, x0 = (w + nw) / 2, (w - nw) / 2
    sh = 1.3
    right = [(x1 + (w - x1) * math.cos(t), H + sh * math.sin(t)) for t in [i / 8 * math.pi / 2 for i in range(9)]]
    top = H + gh
    right += [(x1, top - .9), (x1 + .12, top - .9), (w / 2, top), ]
    left = [(w - px, pz) for px, pz in reversed(right[:-1])]
    return right + left


def bell_gable(w, H, gh):
    pts = []
    for i in range(13):
        u = i / 12
        hw = w / 2 * (.22 + .78 * (1 - u) ** .55) + .25 * math.sin(u * math.pi) * (1 - u)
        pts.append((w / 2 + hw, H + u * (gh - .5)))
    top_hw = pts[-1][0] - w / 2
    pts += [(w / 2 + top_hw * .8, H + gh - .2), (w / 2, H + gh)]
    left = [(w - px, pz) for px, pz in reversed(pts[:-1])]
    return pts + left


def spout_gable(w, H, gh):
    return [(w / 2 + .55, H + gh - .7), (w / 2 + .55, H + gh), (w / 2 - .55, H + gh), (w / 2 - .55, H + gh - .7)]


GABLES = {"step": step_gable, "neck": neck_gable, "bell": bell_gable, "spout": spout_gable}


# ----------------------------------------------------------------- house

def window(parts, cutters, x, z, ww, wh, lit_p, rows=3, sill=True):
    cutters.append(kd.box("cut", (ww, .9, wh), (x, -.3, z)))
    t = .075
    for sx, sy, sz, lx, ly, lz in (
        (ww, .1, t, x, .12, z), (ww, .1, t, x, .12, z + wh - t),
        (t, .1, wh, x, .12, z), (t, .1, wh, x + ww - t, .12, z),
        (.04, .06, wh, x + ww / 2 - .02, .14, z),
    ):
        parts.append(kd.box("frame", (sx, sy, sz), (lx, ly, lz), FRAME))
    for r in range(1, rows):
        parts.append(kd.box("bar", (ww, .05, .035), (x, .145, z + wh * r / rows), FRAME))
    lit = RNG.random() < lit_p
    pane = kd.box("pane", (ww - 2 * t, .012, wh - 2 * t), (x + t, .19, z + t), LIT if lit else GLASS)
    if lit:
        cell = RNG.randrange(8)
        u0, v0 = (cell % 4) / 4, 1 - (cell // 4 + 1) / 2
        me = pane.data
        uvl = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                uvl.data[li].uv = (u0 + co.x / (ww - 2 * t) * .25, v0 + co.z / (wh - 2 * t) * .5)
        pane["kd_keep_uv"] = True
    parts.append(pane)
    if sill:
        parts.append(kd.box("sill", (ww + .16, .26, .07), (x - .08, -.08, z - .07), TRIM))
    # Brick relieving arch suggested by a thin stone lintel.
    parts.append(kd.box("lintel", (ww + .1, .05, .12), (x - .05, -.02, z + wh + .02), TRIM))


def segment_strip(parts, p0, p1, depth=.48, height=.13, mat=None):
    (x0, z0), (x1, z1) = p0, p1
    length = math.hypot(x1 - x0, z1 - z0)
    if length < 1e-3:
        return
    strip = kd.box("coping", (length, depth, height), (0, 0, 0), mat or TRIM)
    strip.rotation_euler.y = -math.atan2(z1 - z0, x1 - x0)
    strip.location = (x0, -.06, z0 - height / 2)
    parts.append(strip)


def house(name, w, floors, gable, col, lit_p=.35, depth=11.0, warehouse=False, brick=None, special=False):
    """Build a canal house in local space: facade on y=0 facing -Y, x in [0, w]."""
    parts, cutters, anchors = [], [], []
    g = 3.7
    f = RNG.uniform(2.95, 3.25) if not warehouse else 3.0
    H = g + (floors - 1) * f + .35
    gh = {"step": .78 * w, "neck": 4.3, "bell": 4.1, "spout": .95 * w, "cornice": 0}[gable]
    if warehouse:
        gh = .62 * w
    wall_mat = brick or (RNG.choice(BRICKS) if RNG.random() < .82 else RNG.choice(PLASTER))
    outline = [(0, 0), (w, 0), (w, H)]
    gpts = GABLES[gable](w, H, gh) if gable != "cornice" else []
    outline += gpts + [(0, H)]
    facade = kd.prism(name + "_facade", outline, .38, wall_mat)
    parts.append(facade)
    # Body + roof (ridge perpendicular to the canal, as on Amsterdam's canals).
    body = kd.box("body", (w, depth - .3, H), (0, .3, 0), wall_mat)
    parts.append(body)
    door_x = None
    rh = min(.72 * w, gh - .25) if gable != "cornice" else .55 * w
    roof = kd.prism("roof", [(-.12, H - .05), (w + .12, H - .05), (w / 2, H + rh)], depth - .2, SLATE)
    roof.location.y = .2
    parts.append(roof)
    parts.append(kd.box("chimney", (.55, .8, rh + 1.2), (w * RNG.choice([.22, .7]), depth - 2.2, H), wall_mat))
    # Coping and cornice.
    if gable == "cornice":
        parts.append(kd.box("cornice", (w + .3, .55, .55), (-.15, -.2, H - .1), TRIM))
        parts.append(kd.box("cornice2", (w + .1, .35, .2), (-.05, -.1, H - .35), TRIM))
    else:
        chain = [(w, H)] + gpts + [(0, H)]
        for a, b in zip(chain, chain[1:]):
            segment_strip(parts, a, b)
        parts.append(kd.box("band", (w, .44, .22), (0, -.06, H - .22), TRIM))
    # Windows.
    cols = 2 if w < 5.2 else 3
    ww = 1.05 if not warehouse else 1.2
    pier = (w - cols * ww) / (cols + 1)
    door_col = RNG.randrange(cols) if not special else cols // 2
    for fl in range(floors):
        z0 = 0 if fl == 0 else g + (fl - 1) * f
        hgt = g if fl == 0 else f
        for c in range(cols):
            x = pier + c * (ww + pier)
            if warehouse and c == cols // 2 and cols % 2 == 1:
                # Loft doors stacked up the centre bay.
                dz = z0 + (.6 if fl == 0 else .45)
                dh = hgt - (1.0 if fl == 0 else .75)
                cutters.append(kd.box("cut", (ww + .2, .9, dh), (x - .1, -.3, dz)))
                parts.append(kd.box("loftdoor", (ww + .2, .06, dh), (x - .1, .2, dz), RNG.choice(DOOR_WOODS)))
                continue
            if fl == 0 and c == door_col:
                cutters.append(kd.box("cut", (ww + .1, .9, 2.55), (x - .05, -.3, .55)))
                door_wood = RNG.choice(DOOR_WOODS)  # drawn even when unused: keeps the RNG stream identical
                if special:
                    door_x = x - .05  # the Crow Club's door is a separate, openable object
                else:
                    parts.append(kd.box("door", (ww + .1, .06, 2.55), (x - .05, .22, .55), door_wood))
                for s in range(3):
                    parts.append(kd.box("step", (ww + .7, .45 + s * .4, .2), (x - .35, -(.45 + s * .4), .55 - (s + 1) * .19), STONE))
                window(parts, cutters, x, 3.2, ww, .42, lit_p, rows=1, sill=False)  # fanlight
                anchors.append(("doorlamp", Vector((x + ww + pier / 2, 0, 2.55))))
                continue
            wh = (hgt * .6) if fl > 0 else 2.1
            if fl == floors - 1:
                wh *= .85
            sz = z0 + (.9 if fl == 0 else .78)
            force = special and fl >= 1 and c == cols // 2
            window(parts, cutters, x, sz, ww, wh, 1.0 if force else lit_p * (1.4 if special else 1))
    # Gable windows / hoist door.
    if gable != "cornice":
        gz = H + .55
        if warehouse or RNG.random() < .55:
            gw = .95
            cutters.append(kd.box("cut", (gw, .9, 1.55), (w / 2 - gw / 2, -.3, gz)))
            parts.append(kd.box("hoistdoor", (gw, .06, 1.55), (w / 2 - gw / 2, .2, gz), RNG.choice(DOOR_WOODS)))
        else:
            window(parts, cutters, w / 2 - .45, gz, .9, 1.3, lit_p * .6, rows=2)
        beam_z = min(H + gh - .55, gz + 2.2)
        parts.append(kd.box("hoistbeam", (.18, 1.1, .2), (w / 2 - .09, -1.0, beam_z), BEAM))
        parts.append(kd.box("hook", (.04, .04, .35), (w / 2 - .02, -.95, beam_z - .35), IRON))
    kd.boolean_cut(facade, cutters)
    if door_x is not None:
        # Hollow a vestibule behind the door so it can swing open onto light.
        kd.boolean_cut(body, [kd.box("cut", (ww + .1, 3.05, 2.55), (door_x, .25, .55))])
    obj = kd.join(parts, name)
    if door_x is not None:
        obj["kd_door"] = (door_x, ww + .1)
    obj["kd_H"] = H
    return obj, anchors, H


def place(obj, origin, facing):
    """facing: direction the facade faces in world space ('+x','-x','-y')."""
    rot = {"-y": 0.0, "+x": math.pi / 2, "-x": -math.pi / 2, "+y": math.pi}[facing]
    obj.matrix_world = Matrix.Translation(origin) @ Matrix.Rotation(rot, 4, "Z")
    return obj.matrix_world.copy()


def street(name, start, direction, length, facing, col, *, warehouse=False, lit=.35, specials=()):
    """Row of houses. start = world point of first facade's left corner."""
    start = Vector(start)
    direction = Vector(direction).normalized()
    houses, anchors = [], []
    run = 0.0
    i = 0
    while run < length - 3.5:
        w = RNG.uniform(7.5, 9.5) if warehouse else RNG.choice([4.6, 5.0, 5.4, 6.0, 6.4, 7.0])
        w = min(w, length - run)
        floors = RNG.choice([5, 5, 6]) if warehouse else RNG.choice([3, 4, 4, 4, 5])
        gable = "step" if warehouse else RNG.choice(["step", "neck", "neck", "bell", "spout", "cornice"])
        obj, anc, H = house(f"{name}_{i:02d}", w, floors, gable, col, lit_p=lit, warehouse=warehouse)
        # Slight set-back/forward variation breaks the ruler-straight line.
        jitter = Vector((0, RNG.uniform(-.06, .06), 0))
        m = place(obj, start + direction * run, facing)
        obj.matrix_world = m @ Matrix.Translation(jitter)
        anchors += [(kind, obj.matrix_world @ p, facing) for kind, p in anc]
        houses.append(obj)
        run += w + .02
        i += 1
    return houses, anchors


# ----------------------------------------------------------- city layout
all_houses: dict[str, list] = {}
anchors = []

# Canal: west bank faces +x at x=-12 (row runs toward +y), east bank faces -x at x=12.
# Canal rows stop 0.6 m short of y=-20 so their end walls sit behind the harbour frontage
# instead of coplanar with it (which hid the first frontage facade).
west, a = street("CanalW", (-12, -19.4, QUAY_Z), (0, 1, 0), 97.4, "+x", COL_HOUSES, lit=.32)
all_houses["canal_w"] = west; anchors += a
east, a = street("CanalE", (12, 78, QUAY_Z), (0, -1, 0), 97.4, "-x", COL_HOUSES, lit=.32)
all_houses["canal_e"] = east; anchors += a
# Harbour frontage either side of the canal mouth (facing the basin, -y).
fw, a = street("FrontW", (-34, -20, QUAY_Z), (1, 0, 0), 21.5, "-y", COL_HOUSES, lit=.25)
fe, a2 = street("FrontE", (12.5, -20, QUAY_Z), (1, 0, 0), 21.5, "-y", COL_HOUSES, lit=.25)
all_houses["front"] = fw + fe; anchors += a + a2
# Warehouses along the basin sides.
hw, a = street("WarehouseW", (-34, -82, QUAY_Z), (0, 1, 0), 56, "+x", COL_HOUSES, warehouse=True, lit=.12)
he, a2 = street("WarehouseE", (34, -26, QUAY_Z), (0, -1, 0), 56, "-x", COL_HOUSES, warehouse=True, lit=.12)
all_houses["harbour"] = hw + he; anchors += a + a2

# The Crow Club closes the canal vista: a wide neck-gable house, lit.
club, club_anchors, club_H = house("CrowClub", 9.0, 4, "cornice", COL_HOUSES, lit_p=.75, special=True, brick=BRICKS[0])
place(club, Vector((-4.5, 80, QUAY_Z)), "-y")
neighbours = []
for i, (x0, w) in enumerate(((-12.5, 7.9), (4.6, 7.4))):
    o, anc, _ = house(f"ClubSide_{i}", w, 4, "step" if i else "bell", COL_HOUSES, lit_p=.4)
    place(o, Vector((x0, 80.2, QUAY_Z)), "-y")
    neighbours.append(o)
all_houses["club"] = [club] + neighbours
# The Crow Club's door (hinged on its left edge) and the lit vestibule behind it.
# Kept out of the bake groups: lit live so it can open at runtime.
CLUB_O = Vector((-4.5, 80, QUAY_Z))
DOOR_MAT = kd.pbr("Club_Door_Wood", "wood_peeling_paint_weathered", tint=(.26, .13, .09))
DOOR_IRON = kd.pbr("Club_Door_Iron", None, colour=(.03, .028, .026), roughness=.55, metallic=.85)
VEST = kd.pbr("Vestibule_Panel", "wood_peeling_paint_weathered", tint=(.5, .2, .14))
VEST_FLOOR = kd.pbr("Vestibule_Floor", "wood_shutter", tint=(.5, .4, .32))
GLOW = kd.pbr("Club_Glow", "velour_velvet", tint=(.6, .2, .12), emission=(1.0, .55, .26), emission_strength=5.0)
BRASS = kd.pbr("Club_Brass", None, colour=(.62, .44, .2), roughness=.32, metallic=1.0)
dx, dw = club["kd_door"]
d0 = CLUB_O + Vector((dx, .22, .55))  # door's outer-left-bottom corner
# A planked 18th-century street door: vertical boards, three long iron strap
# hinges ending in spear tips, rows of clout-nail studs, and a ring knocker.
door_parts = [kd.box("leaf", (dw, .07, 2.55), d0, DOOR_MAT)]
PLANKS = 6
pw = dw / PLANKS
for k in range(PLANKS):
    door_parts.append(kd.box("plank", (pw - .014, .03, 2.55), d0 + Vector((k * pw + .007, -.03, 0)), DOOR_MAT, bevel=.005))
STRAPS = (.32, 1.27, 2.2)
for sz_ in STRAPS:
    door_parts.append(kd.box("strap", (dw * .74, .016, .075), d0 + Vector((-.01, -.046, sz_)), DOOR_IRON))
    tip = kd.prism("strap_tip", [(0, -.03), (.13, .0375), (0, .105)], .016, DOOR_IRON)
    tip.location = d0 + Vector((dw * .74 - .01, -.046, sz_))
    door_parts.append(tip)
    for bx in (.08, .3, .52, .74):  # strap bolts
        door_parts.append(kd.box("bolt", (.028, .012, .028), d0 + Vector((dw * bx, -.058, sz_ + .024)), DOOR_IRON))
for rz in [.14 + i * .24 for i in range(10)]:
    if any(abs(rz - s - .0375) < .12 for s in STRAPS):
        continue
    for k in range(PLANKS):
        door_parts.append(kd.box("stud", (.024, .012, .024), d0 + Vector(((k + .5) * pw - .012, -.042, rz)), DOOR_IRON))
# Ring knocker on a round back plate, at eye height on the centre boards.
door_parts.append(kd.cylinder("knocker_plate", .05, .016, d0 + Vector((dw / 2, -.03, 1.62)), DOOR_IRON, rot=(math.pi / 2, 0, 0), verts=20))
bpy.ops.mesh.primitive_torus_add(major_radius=.075, minor_radius=.011, major_segments=24, minor_segments=8,
                                 location=d0 + Vector((dw / 2, -.058, 1.545)), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.active_object
ring.name = "knocker_ring"
ring.data.materials.append(DOOR_IRON)
door_parts.append(ring)
# Iron thumb-latch pull on the closing edge.
door_parts.append(kd.box("latch_plate", (.05, .014, .22), d0 + Vector((dw - .16, -.044, 1.08)), DOOR_IRON))
door_parts.append(kd.box("latch_grip", (.022, .05, .16), d0 + Vector((dw - .146, -.09, 1.11)), DOOR_IRON))
door = kd.join(door_parts, "Club_Door")
kd.bake_transform(door)
kd.box_uv(door)
hinge = d0 + Vector((0, .035, 0))
door.data.transform(Matrix.Translation(-hinge))
door.location = hinge
kd.link(door, COL_PROPS)
v0 = CLUB_O + Vector((dx, .3, .55))
vest = [
    kd.box("vfloor", (dw, 2.95, .04), v0 + Vector((0, 0, -.04)), VEST_FLOOR),
    kd.box("vceil", (dw, 2.95, .04), v0 + Vector((0, 0, 2.55)), VEST),
    kd.box("vleft", (.04, 2.95, 2.55), v0, VEST),
    kd.box("vright", (.04, 2.95, 2.55), v0 + Vector((dw - .04, 0, 0)), VEST),
]
for k in range(4):  # panel mouldings on the side walls
    for sx_ in (0, dw - .055):
        vest.append(kd.box("vmould", (.015, .55, 1.2), v0 + Vector((sx_ + (.04 if sx_ == 0 else 0), .2 + k * .7, .25)), DOOR_MAT))
vest_obj = kd.join(vest, "Club_Vestibule")
kd.bake_transform(vest_obj)
kd.box_uv(vest_obj)
kd.link(vest_obj, COL_PROPS)
glow = kd.box("Club_Glow", (dw, .03, 2.55), v0 + Vector((0, 2.9, 0)), GLOW)
bpy.context.view_layer.update()
kd.bake_transform(glow)
kd.box_uv(glow)
kd.link(glow, COL_PROPS)

# ------------------------------------------------ the Crow Club as a gaming house
# Dress the plain house front as a 19th-century club: rusticated stone ground
# floor, a columned portico carrying an iron balcony, quoins, pedimented
# first-floor windows, and a balustraded parapet with the club's name panel.
# Local facade coords (house()): x 0..9 across, z up from the quay, front at y = 80.
CX0, CY, CZ = -4.5, 80.0, QUAY_Z
G_H, FLOORS = 3.7, 4
F_H = (club_H - .35 - G_H) / (FLOORS - 1)
STONE_LIGHT = kd.pbr("Club_Stone", "plastered_wall_04", tint=(.66, .62, .55))
IRON_RAIL = kd.pbr("Club_Ironwork", None, colour=(.025, .025, .028), roughness=.4, metallic=.8)
WIN_X = [1.4625, 3.975, 6.4875]  # window left edges (house(): 3 bays, ww 1.05)
WW = 1.05
dress = []


def cbox(name, size, lx, ly, lz, mat=STONE_LIGHT, bevel=0.0):
    """Box with its min corner at facade-local (lx, ly, lz); ly < 0 is in front."""
    return kd.box(name, size, (CX0 + lx, CY + ly, CZ + lz), mat, bevel=bevel)


# Rusticated stone courses on the ground floor, broken around the openings.
openings = [(WIN_X[0] - .1, WIN_X[0] + WW + .1, .8, 3.15), (WIN_X[2] - .1, WIN_X[2] + WW + .1, .8, 3.15),
            (WIN_X[1] - .1, WIN_X[1] + WW + .1, 0, 3.75)]
course, z = .46, 0.0
while z < G_H - .01:
    z1 = min(G_H, z + course - .035)
    cuts = sorted((a, b) for a, b, oz0, oz1 in openings if oz0 < z1 and oz1 > z)
    x = 0.0
    for a, b in cuts + [(9.0, 9.0)]:
        if a - x > .05:
            dress.append(cbox("rustic", (a - x, .08, z1 - z), x, -.08, z))
        x = max(x, b)
    z += course
# Hood moulds and keystones over the ground-floor windows.
for wx in (WIN_X[0], WIN_X[2]):
    dress.append(cbox("hood", (WW + .44, .16, .1), wx - .22, -.16, 3.14))
    dress.append(cbox("keystone", (.24, .18, .38), wx + WW / 2 - .12, -.18, 2.86))
# Quoins up both corners of the brick upper floors.
z, k = G_H, 0
while z < club_H - .3:
    w = .62 if k % 2 == 0 else .4
    for x0 in (0.0, 9.0 - w):
        dress.append(cbox("quoin", (w, .07, .3), x0, -.07, z))
    z += .34
    k += 1
# Pediments over the outer first-floor windows (the piano nobile).
for wx in (WIN_X[0], WIN_X[2]):
    zt = G_H + .78 + F_H * .6 + .1
    ped = kd.prism("pediment", [(-.14, 0), (WW + .14, 0), (WW / 2, .4)], .3, STONE_LIGHT)
    ped.location = (CX0 + wx, CY - .3, CZ + zt)
    dress.append(ped)
    dress.append(cbox("ped_base", (WW + .28, .3, .08), wx - .14, -.3, zt - .08))
# Parapet over the cornice: plinth, balusters between piers, coping, and a
# central attic panel that carries the name board.
PZ = club_H + .45
dress.append(cbox("parapet_plinth", (9.3, .5, .14), -.15, -.22, PZ))
dress.append(cbox("parapet_coping", (9.3, .5, .12), -.15, -.22, PZ + .86))
dress.append(cbox("attic", (4.9, .36, 1.5), 2.05, -.16, PZ))
dress.append(cbox("attic_cap", (5.2, .5, .14), 1.9, -.24, PZ + 1.5))
for px in (0.0, 1.8, 7.2 - .3, 9.0 - .3):
    dress.append(cbox("pier", (.3, .4, .72), px, -.18, PZ + .14))
x = .45
while x < 8.6:
    if not (1.95 < x < 7.05):
        b = kd.lathe("baluster", [(0, 0), (.06, 0), (.06, .06), (.035, .14), (.07, .38), (.035, .62), (.06, .66), (.06, .72), (0, .72)],
                     (CX0 + x, CY - .02, CZ + PZ + .14), STONE_LIGHT, segments=10)
        dress.append(b)
    x += .24
club_dress = kd.join(dress, "Club_Dress")
kd.link(club_dress, COL_HOUSES)

# Portico and balcony: their undersides are seen from the street, so they are
# kept out of the baked (culled) club block and lit live.
portico = []
for px in (3.45, 5.55):
    portico.append(cbox("col_base", (.4, .4, .14), px - .2, -.52, .56, STONE_LIGHT))
    portico.append(kd.cylinder("column", .13, 3.02, (CX0 + px, CY - .32, CZ + .7 + 1.51), STONE_LIGHT, verts=20))
    portico.append(cbox("capital", (.38, .38, .12), px - .19, -.51, 3.72, STONE_LIGHT))
portico.append(cbox("entablature", (3.0, .8, .4), 3.0, -.8, 3.84, STONE_LIGHT))
portico.append(cbox("balcony", (3.7, 1.1, .1), 2.65, -1.1, 4.24, STONE_LIGHT))
for i in range(26):
    bx = 2.72 + i * (3.56 / 25)
    portico.append(kd.cylinder("rail_baluster", .016, .78, (CX0 + bx, CY - 1.04, CZ + 4.34 + .39), IRON_RAIL, verts=8))
for side in (2.72, 6.28):
    for j in range(7):
        portico.append(kd.cylinder("rail_baluster", .016, .78, (CX0 + side, CY - 1.04 + j * .15, CZ + 4.34 + .39), IRON_RAIL, verts=8))
portico.append(cbox("rail_top", (3.62, .05, .05), 2.69, -1.07, 5.12, IRON_RAIL))
for side in (2.69, 6.26):
    portico.append(cbox("rail_side", (.05, 1.05, .05), side, -1.07, 5.12, IRON_RAIL))
club_portico = kd.join(portico, "Club_Portico")
kd.bake_transform(club_portico)
kd.box_uv(club_portico)
kd.link(club_portico, COL_PROPS)

# Georgian doorcase: stone architrave up both jambs, an impost band, and a
# semicircular arch with keystone framing a lit fanlight of radiating iron
# bars (it masks the plain rectangular transom in the baked facade).
# Unbaked and built without RNG, so the baked blocks are unchanged.
FAN = kd.pbr("Club_Fanlight", None, colour=(.05, .03, .02), emission=(1.0, .6, .28), emission_strength=2.2, roughness=.1)
DX0, DX1 = dx, dx + dw                    # door opening, facade-local x
FXC, FZC, FR = (DX0 + DX1) / 2, 3.12, (DX1 - DX0) / 2
ARCH_OUT = .7
arch = []
for jx in (DX0 - .19, DX1):
    arch.append(cbox("jamb", (.19, .14, 2.57), jx, -.14, .55))
    arch.append(cbox("jamb_base", (.23, .17, .22), jx - .02, -.17, .55))
arch.append(cbox("impost", (dw + .5, .17, .1), DX0 - .25, -.17, 3.02))
ring_pts = [(FXC + ARCH_OUT * math.cos(a), FZC + ARCH_OUT * math.sin(a)) for a in [math.pi * i / 24 for i in range(25)]]
ring_pts += [(FXC + FR * math.cos(a), FZC + FR * math.sin(a)) for a in [math.pi * (24 - i) / 24 for i in range(25)]]
archivolt = kd.prism("archivolt", ring_pts, .14, STONE_LIGHT)
archivolt.location = (CX0, CY - .14, CZ)
arch.append(archivolt)
key = kd.prism("keystone", [(-.1, 0), (.1, 0), (.14, .26), (-.14, .26)], .2, STONE_LIGHT)
key.location = (CX0 + FXC, CY - .2, CZ + FZC + FR - .04)
arch.append(key)
club_arch = kd.join(arch, "Club_Arch")
kd.bake_transform(club_arch)
kd.box_uv(club_arch)
kd.link(club_arch, COL_PROPS)

fan = [kd.prism("fan_glass", [(FXC + FR * math.cos(a), FZC + FR * math.sin(a)) for a in [math.pi * i / 24 for i in range(25)]], .01, FAN)]
fan[0].location = (CX0, CY - .03, CZ)


def fan_bar(r0, r1, a, w=.024):
    """Glazing bar from radius r0 to r1 along angle a, just proud of the glass."""
    bar = kd.box("fan_bar", (r1 - r0, .02, w), (0, 0, 0), DOOR_IRON)
    bar.rotation_euler.y = -a
    bar.location = (CX0 + FXC + r0 * math.cos(a) + math.sin(a) * w / 2, CY - .05, CZ + FZC + r0 * math.sin(a) - math.cos(a) * w / 2)
    return bar


for i in range(1, 8):  # spokes
    fan.append(fan_bar(.13, FR, math.pi * i / 8))
for i in range(12):  # inner arc, as short chords
    a0, a1 = math.pi * i / 12, math.pi * (i + 1) / 12
    p0 = (.36 * math.cos(a0), .36 * math.sin(a0))
    p1 = (.36 * math.cos(a1), .36 * math.sin(a1))
    seg = fan_bar(0, math.dist(p0, p1), 0)
    seg.rotation_euler.y = -math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    seg.location = (CX0 + FXC + p0[0], CY - .05, CZ + FZC + p0[1])
    fan.append(seg)
hub = kd.prism("fan_hub", [(FXC + .13 * math.cos(a), FZC + .13 * math.sin(a)) for a in [math.pi * i / 12 for i in range(13)]], .025, DOOR_IRON)
hub.location = (CX0, CY - .055, CZ)
fan.append(hub)
fan.append(cbox("fan_sill", (dw, .05, .06), DX0, -.06, FZC - .03, DOOR_IRON))
club_fan = kd.join(fan, "Club_Fanlight")
kd.bake_transform(club_fan)
kd.box_uv(club_fan)
kd.link(club_fan, COL_PROPS)

# Panelled timber shutters folded back beside every upper-floor window.
SHUTTER = kd.pbr("Club_Shutter", "wood_peeling_paint_weathered", tint=(.13, .19, .15))
shutters = []
for fl in range(1, FLOORS):
    wh = F_H * .6 * (.85 if fl == FLOORS - 1 else 1)
    sz = G_H + (fl - 1) * F_H + .78
    for wx in WIN_X:
        for sx in (wx - .6, wx + WW + .1):
            shutters.append(cbox("shutter", (.5, .05, wh), sx, -.06, sz, SHUTTER))
            for pz, ph in ((.08, wh * .42), (wh * .54, wh * .38)):
                shutters.append(cbox("shutter_panel", (.36, .02, ph), sx + .07, -.08, sz + pz, SHUTTER))
            for hz in (.12, wh - .18):
                shutters.append(cbox("shutter_hinge", (.22, .012, .035), sx + (.28 if sx > wx else 0), -.075, sz + hz, DOOR_IRON))
club_shutters = kd.join(shutters, "Club_Shutters")
kd.bake_transform(club_shutters)
kd.box_uv(club_shutters)
kd.link(club_shutters, COL_PROPS)

# Crow Club name board, set into the attic panel of the parapet.
SIGN_W, SIGN_H = 4.2, 1.05
sign = kd.box("CrowClubSign", (SIGN_W, .06, SIGN_H), (-SIGN_W / 2, CY - .22, CZ + PZ + .22), SIGN)
bracket = kd.box("SignFrame", (SIGN_W + .14, .05, SIGN_H + .12), (-SIGN_W / 2 - .07, CY - .18, CZ + PZ + .16), IRON)
me = sign.data
uvl = me.uv_layers.new(name="UVMap")
for poly in me.polygons:
    for li in poly.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        uvl.data[li].uv = (co.x / SIGN_W, co.z / SIGN_H)

# Distant skyline: Church of Barter tower and the Stave towers seen through fog.
skyline = []
for i, (x, y, w, h) in enumerate(((16, 118, 7, 34), (-26, 130, 6, 26), (40, 104, 5, 20))):
    t = kd.box(f"Tower_{i}", (w, w, h), (x, y, 0), BRICKS[3])
    spire = kd.prism(f"Spire_{i}", [(-.2, 0), (w + .2, 0), (w / 2, w * 1.9)], w + .4, SLATE)
    spire.location = (x, y - .2, h)
    skyline += [t, spire]
skyline_obj = kd.join(skyline, "Skyline")

# ------------------------------------------------------------- ground
ground = []
# Canal quays (cobbles) and stone walls.
for sx in (-1, 1):
    ground.append(kd.box("quay", (5.2, 106.6, .3), (7.0 if sx > 0 else -12.2, -26.6, QUAY_Z - .3), COBBLE))
    ground.append(kd.box("wall", (.6, 106.6, QUAY_Z + 2.0), (7.0 if sx > 0 else -7.6, -26.6, -2.0), STONE))
    ground.append(kd.box("coping", (.75, 106.6, .22), (6.95 if sx > 0 else -7.7, -26.6, QUAY_Z - .02), STONE))
# Harbour quays.
ground.append(kd.box("hq_w", (6.2, 62, .3), (-34.2, -82, QUAY_Z - .3), COBBLE))
ground.append(kd.box("hq_e", (6.2, 62, .3), (28, -82, QUAY_Z - .3), COBBLE))
ground.append(kd.box("hq_fw", (22.2, 6.2, .3), (-34.2, -26.2, QUAY_Z - .3), COBBLE))
ground.append(kd.box("hq_fe", (22.2, 6.2, .3), (12, -26.2, QUAY_Z - .3), COBBLE))
for spec in (((-28.6, -82, -2), (.6, 56, QUAY_Z + 2)), ((28, -82, -2), (.6, 56, QUAY_Z + 2)),
             ((-28.6, -26.6, -2), (21.6, .6, QUAY_Z + 2)), ((7, -26.6, -2), (21.6, .6, QUAY_Z + 2))):
    ground.append(kd.box("hwall", spec[1], spec[0], STONE))
# End quay in front of the Crow Club.
ground.append(kd.box("endquay", (24.2, 2.4, .3), (-12.1, 78, QUAY_Z - .3), COBBLE))
ground.append(kd.box("endwall", (14, .6, QUAY_Z + 2), (-7, 77.4, -2), STONE))
# Arched brick bridge.
deck = kd.box("bridge", (15.6, 5.0, 2.6), (-7.8, 26, -.75), BRICKS[1])
arch = kd.cylinder("arch", 5.4, 7, (0, 32, 1.12 - 5.4), rot=(math.pi / 2, 0, 0), verts=64)
kd.boolean_cut(deck, [arch])
ground.append(deck)
for sx in (-1, 1):
    ground.append(kd.box("parapet", (15.6, .35, .85), (-7.8, 26 if sx < 0 else 30.65, 1.85), BRICKS[1]))
    ground.append(kd.box("parapet_cap", (15.8, .45, .1), (-7.9, (26 if sx < 0 else 30.65) - .05, 2.7), STONE))
ground_obj = kd.join(ground, "Ground")
kd.link(ground_obj, COL_GROUND)

# Water: one plane, replaced at runtime by a reflective material.
water = kd.box("Water", (90, 220, .01), (-45, -110, -.01), WATER)
kd.link(water, None)

# ------------------------------------------------------------- props + lights
# Photoscan lamps are ~20-30k tris each and appear ~45 times; at street distance
# 12-15% of the triangles is visually identical and saves ~1M tris per frame.
lamp_post = kd.import_ph("street_lamp_01", COL_PROPS, loc=(0, -400, 0), decimate=.12)
wall_lamp = kd.import_ph("street_lamp_02", COL_PROPS, loc=(0, -400, 0), decimate=.15)
barrel = kd.import_ph("wine_barrel_01", COL_PROPS, loc=(0, -400, 0))
crate = kd.import_ph("wooden_crate_01", COL_PROPS, loc=(0, -400, 0))
lantern = kd.import_ph("wooden_lantern_01", COL_PROPS, loc=(0, -400, 0))
ship = kd.import_ph("dutch_ship_large_01", COL_PROPS, loc=(-21, -52, 0), rot_z=math.pi / 2 + .03)
pinnace = kd.import_ph("ship_pinnace", COL_PROPS, loc=(21.5, -50, 0), rot_z=math.pi + .02)
pier = kd.import_ph("modular_wooden_pier", COL_PROPS, loc=(-12, -40.5, QUAY_Z - 1.0), rot_z=0, decimate=.3)

WARM = (1.0, .66, .36)
lights = []


def lamp_light(loc, watts=60, radius=.06):
    lights.append(kd.point(f"L{len(lights):03d}", loc, watts, WARM, radius, COL_LIGHTS))


# Post lamps along both canal quays, alternating, and around the harbour.
for k, y in enumerate(range(-14, 76, 13)):
    for sx in (-1, 1):
        if (k + (sx > 0)) % 2:
            continue
        x = 7.45 * sx
        kd.instance_of(lamp_post, COL_PROPS, loc=(x, y, QUAY_Z), rot_z=0 if sx < 0 else math.pi, name=f"LampPost_{k}_{sx}")
        lamp_light((x, y, QUAY_Z + 3.55), 90)
for k, y in enumerate(range(-76, -28, 12)):
    for sx in (-1, 1):
        kd.instance_of(lamp_post, COL_PROPS, loc=(28.5 * sx, y, QUAY_Z), name=f"HarbourLamp_{k}_{sx}")
        lamp_light((28.5 * sx, y, QUAY_Z + 3.55), 90)
for sx in (-1, 1):  # bridge lamps
    kd.instance_of(lamp_post, COL_PROPS, loc=(7.2 * sx, 26.3, 1.95), name=f"BridgeLamp_{sx}")
    lamp_light((7.2 * sx, 26.3, 1.95 + 3.55), 110)

# Wall lanterns beside doors (every other door, to avoid uniformity).
for n, (kind, p, facing) in enumerate(anchors):
    if n % 2:
        continue
    rot = {"-y": 0.0, "+x": math.pi / 2, "-x": -math.pi / 2}[facing]
    kd.instance_of(wall_lamp, COL_PROPS, loc=p, rot_z=rot, name=f"WallLamp_{n}")
    out = Matrix.Rotation(rot, 4, "Z") @ Vector((0, -.62, .55))
    lamp_light(p + out, 45, .04)
# The Crow Club gets a pair of lanterns flanking its door.
for x in (-1.9, 1.9):
    kd.instance_of(wall_lamp, COL_PROPS, loc=(x, 80, QUAY_Z + 2.6), name=f"ClubLamp_{x}")
    lamp_light((x, 79.38, QUAY_Z + 3.15), 70, .04)
for sx in (-1.4, 1.4):  # lamps washing the name board
    lamp_light((sx, CY - .9, CZ + PZ - .2), 22, .04)
# Gas lamp posts at the foot of the Club's steps.
for sx in (-1.75, 1.75):
    kd.instance_of(lamp_post, COL_PROPS, loc=(sx, 78.55, QUAY_Z), rot_z=math.pi, name=f"ClubPost_{sx}")
    lamp_light((sx, 78.55, QUAY_Z + 3.55), 80)

# ------------------------------------------------------------- people
# Figures (tools/blender/build_figures.py) on the quays, the bridge and the
# Club's steps: unbaked, near-black silhouettes against the lit facades.
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(kd.BUILD / "figures.glb"))
imported = [o for o in bpy.data.objects if o not in before]
people_src = {}
for o in imported:
    if o.type == "MESH" and o.name in ("Figure_0", "Figure_1", "Figure_2", "Figure_3", "Figure_6", "Figure_7", "Figure_8", "Figure_9", "Figure_10"):
        world = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = world
        dec = o.modifiers.new("dec", "DECIMATE")
        dec.ratio = .35
        kd.apply_modifiers(o)
        people_src[o.name] = o
for o in imported:
    if o.name not in people_src:
        bpy.data.objects.remove(o, do_unlink=True)
PEOPLE = [  # (figure, x, y, z, yaw)
    ("Figure_0", -10.6, -23.6, QUAY_Z, 0.2), ("Figure_8", -9.5, -24.4, QUAY_Z, 2.6),
    ("Figure_6", 14.8, -23.9, QUAY_Z, -.4), ("Figure_2", 20.4, -24.6, QUAY_Z, .9),
    ("Figure_10", -30.2, -44.0, QUAY_Z, -1.9), ("Figure_9", -29.7, -45.1, QUAY_Z, 1.2),
    ("Figure_7", 30.0, -58.4, QUAY_Z, 1.6),
    ("Figure_2", -9.7, 6.0, QUAY_Z, 1.5), ("Figure_8", 9.6, 15.4, QUAY_Z, -1.6),
    ("Figure_3", -9.9, 42.0, QUAY_Z, 2.9), ("Figure_6", 10.1, 51.0, QUAY_Z, -1.4),
    ("Figure_9", 2.2, 28.4, 1.85, 3.0), ("Figure_1", -1.6, 28.3, 1.85, .3),
    # At the Club: a doorman by the door and patrons on the quay.
    ("Figure_10", 1.25, 78.75, QUAY_Z, 0.0), ("Figure_8", -2.5, 78.4, QUAY_Z, .9),
    ("Figure_0", -3.15, 78.9, QUAY_Z, -1.9), ("Figure_7", 3.3, 78.5, QUAY_Z, -.5),
]
for n, (src, x, y, z, yaw) in enumerate(PEOPLE):
    o = people_src[src].copy()  # linked duplicate: one mesh, many nodes
    o.name = f"Person_{n:02d}"
    kd.link(o, COL_PROPS)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, yaw)
for o in people_src.values():
    bpy.data.objects.remove(o, do_unlink=True)
lamp_light((0, 81.8, QUAY_Z + 2.7), 30, .05)  # vestibule (behind the closed door in the bake)

# Barrels and crates stacked on the harbour quays.
for n in range(14):
    side = -1 if n < 7 else 1
    x = side * RNG.uniform(29.5, 32.5)
    y = RNG.uniform(-74, -32)
    src = barrel if RNG.random() < .6 else crate
    kd.instance_of(src, COL_PROPS, loc=(x, y, QUAY_Z), rot_z=RNG.uniform(0, math.tau), name=f"Cargo_{n}")
for n, (x, y) in enumerate(((-10.6, 20), (-10.9, 21.1), (10.4, 55), (-10.2, 63), (9.8, -8))):
    kd.instance_of(barrel, COL_PROPS, loc=(x, y, QUAY_Z), rot_z=n * 1.3, name=f"QuayBarrel_{n}")
for n, (x, y) in enumerate(((-29.6, -40), (29.6, -60), (-8.1, 70))):
    kd.instance_of(lantern, COL_PROPS, loc=(x, y, QUAY_Z), name=f"Lantern_{n}")
    lamp_light((x, y, QUAY_Z + .3), 12, .03)
# Ship lanterns at stern.
lamp_light((-21, -66, 8.5), 120, .1)
lamp_light((21.5, -32, 8.5), 120, .1)

# Bulb / glass emission on the lamp materials so the lanterns glow in renders.
for mat in bpy.data.materials:
    low = mat.name.lower()
    if any(k in low for k in ("bulb", "lantern_01_glass")) or (low.endswith("_glass") and "street_lamp" in low):
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Emission Color"].default_value = (1.0, .62, .3, 1)
            bsdf.inputs["Emission Strength"].default_value = 18.0 if "bulb" in low else 3.0

# Moonlight + sky.
kd.world_hdri("qwantani_night_puresky", .1, rotation=1.2)
moon = bpy.data.lights.new("Moon", "SUN")
moon.energy = .045
moon.color = (.62, .72, 1.0)
moon.angle = math.radians(1.5)
moon_obj = bpy.data.objects.new("Moon", moon)
moon_obj.rotation_euler = (math.radians(62), 0, math.radians(-140))
kd.link(moon_obj, COL_LIGHTS)

# ------------------------------------------------------------------ UVs
bake_groups = {
    "canal_w": west, "canal_e": east, "front": all_houses["front"], "harbour": all_houses["harbour"],
    "club": all_houses["club"] + [club_dress, sign, bracket],
}
group_objs = {}
for gname, objs in bake_groups.items():
    for o in objs:
        kd.bake_transform(o)
    joined = kd.join(objs, f"Block_{gname}")
    kd.link(joined, COL_HOUSES)
    group_objs[gname] = joined
group_objs["ground"] = ground_obj
group_objs["skyline"] = skyline_obj
for o in group_objs.values():
    kd.bake_transform(o)
    # Preserve hand-authored UVs (lit panes, sign) by restoring them after box mapping.
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    keep = {}
    lit_idx = {i for i, m in enumerate(me.materials) if m and m.name in ("Window_Lit", "Crow_Sign")}
    uv = me.uv_layers[0].data
    for poly in me.polygons:
        if poly.material_index in lit_idx:
            for li in poly.loop_indices:
                keep[li] = tuple(uv[li].uv)
    kd.box_uv(o)
    for li, val in keep.items():
        uv[li].uv = val
kd.box_uv(water)

for o in bpy.data.objects:
    if o.type == "MESH":
        for p in o.data.polygons:
            if o.name.startswith("Block_") or o.name in ("Ground", "Skyline"):
                p.use_smooth = False

for template in (lamp_post, wall_lamp, barrel, crate, lantern):
    for child in list(template.children):
        bpy.data.objects.remove(child, do_unlink=True)
    bpy.data.objects.remove(template, do_unlink=True)

print("KD stats", {k: len(v.data.polygons) for k, v in group_objs.items()}, "lights", len(lights))

# ---------------------------------------------------------- preview render
if PREVIEW:
    scene.render.film_transparent = False
    kd.render_preview(kd.REVIEW / "canal_cycles_harbour.jpg", (0, -92, 15), (0, -10, 6), lens=26, samples=48)
    kd.render_preview(kd.REVIEW / "canal_cycles_canal.jpg", (0, 8, 7.5), (0, 70, 6), lens=26, samples=48)
    kd.render_preview(kd.REVIEW / "canal_cycles_club.jpg", (1.2, 64, 6.5), (0, 80, 8), lens=30, samples=48)
    door.rotation_euler.z = math.radians(75)  # swung inward
    kd.render_preview(kd.REVIEW / "canal_cycles_door.jpg", (.4, 74.5, 3.4), (0, 82, 3.2), lens=28, samples=64)
    door.rotation_euler.z = 0

kd.save_blend(kd.SOURCE / "ketterdam-canal.blend")
print("KD saved blend")
