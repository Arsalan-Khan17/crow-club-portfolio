"""Shadowy figures for the Crow Club room: static, posed, dressed MakeHuman bodies.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_figures.py -- [--preview]
  -> assets/build/figures.glb   meshes Figure_0..3, each standing at the origin facing -Y

Sources (all CC0, see ASSET_LICENSES.md): kblood/CharacterCreator generated GLBs
(MakeHuman system assets) and its procedural idle clips. Hats and the cane are
lathed here. Each figure is a frame of an idle clip plus a few bone tweaks,
evaluated and frozen to a plain mesh: they stand in the room's shadows, so a
static pose with a little runtime sway reads as alive without skinning cost.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
VENDOR = kd.ROOT / "tools" / "vendor" / "CharacterCreator" / "output"
OUT = kd.BUILD / "figures.glb"
HEIGHT_SCALE = 1.1  # base mesh is 1.62 m; these are grown men in boots

kd.reset()
COAT = kd.pbr("Figure_Coat", None, colour=(.014, .014, .016), roughness=.86)
COAT_B = kd.pbr("Figure_Coat_Brown", None, colour=(.03, .022, .016), roughness=.8)
FELT = kd.pbr("Figure_Hat", None, colour=(.01, .01, .011), roughness=.7)
SKIN = kd.pbr("Figure_Skin", None, colour=(.11, .075, .06), roughness=.55)
LEATHER = kd.pbr("Figure_Boots", None, colour=(.012, .009, .008), roughness=.38)
TROUSER = kd.pbr("Figure_Trousers", None, colour=(.018, .018, .02), roughness=.8)
HAIR = kd.pbr("Figure_Hair", None, colour=(.008, .007, .006), roughness=.6)
SILVER = kd.pbr("Figure_Crowhead", None, colour=(.55, .52, .48), roughness=.3, metallic=1.0)
CANE = kd.pbr("Figure_Cane", None, colour=(.02, .012, .01), roughness=.35)


def import_glb(filename: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(VENDOR / filename))
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.name.startswith("Icosphere")]:
        bpy.data.objects.remove(o, do_unlink=True)
        new.remove(o)
    return new


body_objs = import_glb("base_body_anim.glb")
arm = next(o for o in body_objs if o.type == "ARMATURE")
meshes = {"body": [o for o in body_objs if o.type == "MESH" and o.name in ("Body", "Eyes", "Eyebrows")]}
for o in body_objs:
    if o.type == "MESH" and o not in meshes["body"]:
        bpy.data.objects.remove(o, do_unlink=True)
for label, file in (("coat", "clothing_trenchcoat.glb"), ("shirt", "clothing_shirt.glb"), ("jeans", "clothing_jeans.glb"),
                    ("boots", "clothing_boots.glb"), ("hair", "hair_short02.glb"),
                    ("jacket", "clothing_jacket.glb"), ("dress", "clothing_dress.glb"), ("shoes", "clothing_shoes.glb"),
                    ("hair_long", "hair_long01.glb"), ("hair_bob", "hair_bob01.glb"), ("hair_short", "hair_short04.glb")):
    objs = import_glb(file)
    meshes[label] = [o for o in objs if o.type == "MESH"]
    for m in meshes[label]:
        for md in m.modifiers:
            if md.type == "ARMATURE":
                md.object = arm
        world = m.matrix_world.copy()
        m.parent = arm
        m.matrix_world = world
    for o in objs:
        if o.type == "ARMATURE":
            bpy.data.objects.remove(o, do_unlink=True)

FEMALE = {"gender_female": 1.0, "weight_min": .15, "corr_gender_female__weight_min": .15, "breast_cup_max": .25,
          "face_jaw_width_decr": .2}


def set_morphs(values: dict):
    for group in meshes.values():
        for m in group:
            if m.data.shape_keys:
                for kb in m.data.shape_keys.key_blocks[1:]:
                    kb.value = values.get(kb.name, 0.0)


# The importer leaves every morph at 1.0; zero them, then dial in a lean man.
MORPHS = {"gender_male": 1.0, "muscle_max": .3, "weight_min": .1, "corr_gender_male__muscle_max": .3,
          "corr_gender_male__weight_min": .1, "corr_weight_min__muscle_max": .03,
          "face_jaw_width_incr": .2, "face_cheekbones_incr": .15}
for group in meshes.values():
    for m in group:
        if m.data.shape_keys:
            for kb in m.data.shape_keys.key_blocks[1:]:
                kb.value = 0.0
            for k, v in MORPHS.items():
                kb = m.data.shape_keys.key_blocks.get(k)
                if kb:
                    kb.value = v

SHIRT = kd.pbr("Figure_Waistcoat", None, colour=(.035, .03, .028), roughness=.7)
JACKET = kd.pbr("Figure_Jacket", None, colour=(.028, .03, .034), roughness=.82)
JACKET_TWEED = kd.pbr("Figure_Jacket_Tweed", None, colour=(.05, .042, .03), roughness=.9)
COAT_GREY = kd.pbr("Figure_Coat_Grey", None, colour=(.035, .036, .038), roughness=.85)
DRESS_WINE = kd.pbr("Figure_Dress_Wine", None, colour=(.07, .012, .016), roughness=.55)
DRESS_GREEN = kd.pbr("Figure_Dress_Green", None, colour=(.014, .035, .024), roughness=.6)
SHOE = kd.pbr("Figure_Shoes", None, colour=(.01, .008, .007), roughness=.3)
PEWTER = kd.pbr("Figure_Pewter", None, colour=(.32, .31, .29), roughness=.35, metallic=1.0)
CARDSTOCK = kd.pbr("Figure_Cards", None, colour=(.62, .57, .48), roughness=.6)
MATS = {"body": None, "coat": COAT, "shirt": SHIRT, "jeans": TROUSER, "boots": LEATHER, "hair": HAIR,
        "jacket": JACKET, "dress": DRESS_WINE, "shoes": SHOE, "hair_long": HAIR, "hair_bob": HAIR, "hair_short": HAIR}
MEN = {"body", "coat", "shirt", "jeans", "boots", "hair"}


def set_materials(m, label, coat_mat, overrides=None):
    m.data.materials.clear()
    if label == "body":
        m.data.materials.append(SKIN if m.name.startswith("Body") else HAIR)
    elif overrides and label in overrides:
        m.data.materials.append(overrides[label])
    else:
        m.data.materials.append(coat_mat if label == "coat" else MATS[label])


def pose(action: str, frame: float, tweaks: dict[str, tuple[float, float, float]]):
    arm.animation_data_create()
    arm.animation_data.action = bpy.data.actions[action]
    bpy.context.scene.frame_set(int(frame))
    # Tweaks are added on top of the clip by a second, keyless pass.
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    clip = bpy.data.actions[action]
    arm.animation_data.action = clip
    bpy.context.scene.frame_set(int(frame))
    bpy.context.view_layer.update()
    # Bake the clip pose into the bones, then drop the action so tweaks stick.
    snapshot = {pb.name: pb.rotation_quaternion.copy() for pb in arm.pose.bones}
    locs = {pb.name: pb.location.copy() for pb in arm.pose.bones}
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion = snapshot[pb.name]
        pb.location = locs[pb.name]
        if pb.name in tweaks:
            pb.rotation_quaternion = pb.rotation_quaternion @ Euler(tuple(math.radians(a) for a in tweaks[pb.name])).to_quaternion()
    bpy.context.view_layer.update()


SEAT_H = .5        # painted_wooden_chair_02 seat height (m, measured)
TABLE_H = .78      # tavern table top (build_room.py TABLE_Z)
_seated_rig: list = []


def pose_seated(head_tilt: float = 12.0, head_yaw: float = 0.0, hands: dict | None = None,
                hand_rot: dict | None = None, lean: float = 0.0):
    """Sat at a table: hips on the seat, feet flat in front, forearms on the
    tabletop. Figure origin = floor under the seat centre, facing -Y.
    All targets are in the unscaled (1.62 m) body's units."""
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    s = 1 / HEIGHT_SCALE
    hip_rest = (arm.matrix_world @ arm.data.bones["thigh_l"].head_local).z
    arm.location = (0, .04, (SEAT_H + .09) * s - hip_rest)

    def ik(bone, target, pole, pole_angle):
        t = bpy.data.objects.new(f"ik_{bone}", None)
        t.location = target
        p = bpy.data.objects.new(f"pole_{bone}", None)
        p.location = pole
        for o in (t, p):
            bpy.context.scene.collection.objects.link(o)
            _seated_rig.append(o)
        c = arm.pose.bones[bone].constraints.new("IK")
        c.target, c.pole_target, c.chain_count, c.pole_angle = t, p, 2, pole_angle
        _seated_rig.append((arm.pose.bones[bone], c))

    hands = hands or {}
    hand_rot = hand_rot or {}
    for side, sx in (("l", 1), ("r", -1)):
        ik(f"calf_{side}", (sx * .13 * s, -.47 * s, .08 * s), (sx * .16 * s, -1.4 * s, .6 * s), math.radians(-90))
        hx, hy, hz = hands.get(side, (sx * .19, -.5, TABLE_H + .035))  # real metres
        ik(f"lowerarm_{side}", (hx * s, hy * s, hz * s), (sx * .8 * s, .1 * s, .75 * s), math.radians(-90))
    for bone, deg in (("spine_01", 10 + lean), ("spine_02", 6), ("spine_03", 6)):
        pb = arm.pose.bones[bone]
        pb.rotation_quaternion = Euler((math.radians(deg), 0, 0)).to_quaternion()
    arm.pose.bones["head"].rotation_quaternion = Euler((math.radians(head_tilt), math.radians(head_yaw), 0)).to_quaternion()
    for side in ("l", "r"):  # hands flat on the wood unless a pose turns them
        rx, ry, rz = hand_rot.get(side, (-25, 0, 0))
        arm.pose.bones[f"hand_{side}"].rotation_quaternion = Euler((math.radians(rx), math.radians(ry), math.radians(rz))).to_quaternion()
    bpy.context.view_layer.update()


def arm_ik(arms: dict):
    """arms: side -> ((x, y, z) hand target, (x, y, z) elbow pole), real metres,
    figure at the origin facing -Y. Added on top of whatever pose is set."""
    s_ = 1 / HEIGHT_SCALE
    for side, (target, pole) in arms.items():
        t = bpy.data.objects.new(f"ik_arm_{side}", None)
        t.location = tuple(v * s_ for v in target)
        p_ = bpy.data.objects.new(f"pole_arm_{side}", None)
        p_.location = tuple(v * s_ for v in pole)
        for o in (t, p_):
            bpy.context.scene.collection.objects.link(o)
            _seated_rig.append(o)
        c = arm.pose.bones[f"lowerarm_{side}"].constraints.new("IK")
        c.target, c.pole_target, c.chain_count, c.pole_angle = t, p_, 2, math.radians(-90)
        _seated_rig.append((arm.pose.bones[f"lowerarm_{side}"], c))
    bpy.context.view_layer.update()


def unseat():
    for item in _seated_rig:
        if isinstance(item, tuple):
            item[0].constraints.remove(item[1])
        else:
            bpy.data.objects.remove(item, do_unlink=True)
    _seated_rig.clear()
    arm.location = (0, 0, 0)
    bpy.context.view_layer.update()


def freeze(name: str, coat_mat, hat: str | None, cane: bool, decimate: bool = True,
           outfit: set | None = None, overrides: dict | None = None, prop: str | None = None) -> bpy.types.Object:
    dg = bpy.context.evaluated_depsgraph_get()
    parts = []
    outfit = outfit or MEN
    for label, group in meshes.items():
        if label not in outfit or (label.startswith("hair") and hat):
            continue
        for m in group:
            ev = m.evaluated_get(dg)
            me = bpy.data.meshes.new_from_object(ev, depsgraph=dg)
            me.transform(m.matrix_world)
            o = bpy.data.objects.new(f"{name}_{label}", me)
            kd.link(o, None)
            set_materials(o, label, coat_mat, overrides)
            if label == "body" and decimate:
                dec = o.modifiers.new("dec", "DECIMATE")
                dec.ratio = .35
            parts.append(o)
    head = arm.pose.bones["head"]
    hm = arm.matrix_world @ head.matrix
    up = (hm.to_3x3() @ Vector((0, 1, 0))).normalized()
    top = arm.matrix_world @ head.tail
    frame = hm.to_3x3().to_4x4() @ Matrix.Rotation(math.radians(-90), 4, "X")
    if hat == "bowler":
        prof = [(0, .0), (.18, .0), (.185, .008), (.118, .012), (.114, .06), (.11, .1), (.095, .128), (.055, .142), (0, .145)]
    elif hat == "top":
        prof = [(0, .0), (.17, .0), (.175, .01), (.112, .016), (.108, .1), (.114, .175), (0, .177)]
    elif hat == "cap":  # flat cap: a soft low crown; its peak is added below
        prof = [(0, .0), (.118, .0), (.124, .02), (.118, .05), (.08, .072), (0, .078)]
    else:
        prof = None
    if prof:
        h = kd.lathe(f"{name}_hat", prof, (0, 0, 0), FELT, segments=40)
        h.data.transform(Matrix.Translation(top - up * .052) @ frame @ Matrix.Diagonal((1.0, 1.18, 1.0, 1.0)))
        parts.append(h)
    if hat == "cap":
        peak = kd.box(f"{name}_peak", (.16, .09, .012), (-.08, -.2, -.004), FELT, bevel=.004)
        peak.data.transform(Matrix.Translation(top - up * .052) @ frame @ Matrix.Rotation(math.radians(-90), 4, "X") @ Matrix.Rotation(math.radians(8), 4, "X"))
        parts.append(peak)
    if prop:
        hm_r = arm.matrix_world @ arm.pose.bones["hand_r"].matrix
        grip = arm.matrix_world @ arm.pose.bones["hand_r"].tail
        if prop == "tankard":
            mug = kd.lathe(f"{name}_tankard", [(0, 0), (.042, 0), (.044, .006), (.04, .12), (.044, .125), (0, .125)], (0, 0, 0), PEWTER, segments=16)
            mug.data.transform(Matrix.Translation(grip + Vector((0, -.02, -.05))))
            parts.append(mug)
        elif prop == "cards":
            for i in range(5):
                card = kd.box(f"{name}_card{i}", (.056, .0012, .08), (-.028, 0, 0), CARDSTOCK)
                fan = Matrix.Rotation(math.radians((i - 2) * 11), 4, "Y")
                card.data.transform(Matrix.Translation(grip + Vector((0, -.03, .0))) @ hm_r.to_3x3().to_4x4() @ Matrix.Rotation(math.radians(90), 4, "X") @ fan)
                parts.append(card)
    if cane:
        hand = arm.matrix_world @ arm.pose.bones["hand_r"].tail
        foot = Vector((hand.x + .06, hand.y - .14, 0))
        axis = (hand - foot)
        c = kd.cylinder(f"{name}_cane", .011, axis.length, (0, 0, 0), CANE, verts=12)
        c.data.transform(Matrix.Translation(foot) @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Translation((0, 0, axis.length / 2)))
        knob = kd.lathe(f"{name}_crowhead", [(0, 0), (.02, .005), (.024, .03), (.016, .05), (0, .058)], (0, 0, 0), SILVER, segments=16)
        knob.data.transform(Matrix.Translation(hand - Vector((0, 0, .02))))
        parts += [c, knob]
    for p in parts:
        kd.apply_modifiers(p)
    fig = kd.join(parts, name)
    kd.bake_transform(fig)
    fig.data.transform(Matrix.Scale(HEIGHT_SCALE, 4))
    for p in fig.data.polygons:
        p.use_smooth = True
    return fig


# Each figure: clip, frame, bone tweaks (degrees, XYZ in bone space), coat, hat, cane.
SPECS = [
    ("Figure_0", "idle", 40, {"head": (14, 0, 0), "neck_01": (6, 0, 0)}, COAT, "bowler", False),
    ("Figure_1", "idle_look", 130, {"spine_03": (0, 8, 0)}, COAT_B, "top", False),
    ("Figure_2", "idle_breathe", 70, {"head": (8, -18, 0)}, COAT, "top", True),
    ("Figure_3", "idle_fidget", 110, {"head": (10, 12, 0)}, COAT, "bowler", False),
    # Seated at the table: the Merchant (brown coat, top hat) and the hero (black coat, bowler).
    ("Figure_4", "seated", 0, {}, COAT_B, "top", False),
    ("Figure_5", "seated", 0, {}, COAT, "bowler", False),
]
T_ = TABLE_H
# The crowd's variety: (name, clip or "seated", frame, bone tweaks, extras)
# extras: outfit labels, material overrides, female, arm IK, hand prop, seated kwargs.
JACKETED = {"body", "jacket", "shirt", "jeans", "shoes"}
VARIETY = [
    ("Figure_6", "idle", 60, {"head": (4, 10, 0)}, COAT, "cap",
     {"outfit": JACKETED, "arms": {"r": ((-.24, .0, 1.02), (-.75, .25, 1.15))}}),                  # hand on hip
    ("Figure_7", "idle_breathe", 30, {"head": (-8, 0, 0)}, COAT, None,
     {"outfit": JACKETED | {"hair_short"}, "overrides": {"jacket": JACKET_TWEED}, "prop": "tankard",
      "arms": {"r": ((-.07, -.17, 1.5), (-.45, .15, 1.05))}}),                                         # drinking
    ("Figure_8", "idle_look", 90, {"head": (6, -14, 0)}, COAT, None,
     {"outfit": {"body", "dress", "shoes", "hair_long"}, "female": True,
      "arms": {"l": ((.24, .0, 1.0), (.75, .25, 1.15))}}),                                            # woman, hand on hip
    ("Figure_9", "idle", 20, {"head": (4, 12, 0)}, COAT, None,
     {"outfit": {"body", "dress", "shoes", "hair_bob"}, "female": True, "overrides": {"dress": DRESS_GREEN},
      "arms": {"r": ((-.25, -.38, 1.2), (-.6, .2, .95))}}),                                           # woman, talking
    ("Figure_10", "idle_breathe", 90, {"head": (10, 0, 0)}, COAT, "bowler",
     {"outfit": {"body", "shirt", "jeans", "boots"},
      "arms": {"l": ((.06, .16, .98), (.55, -.3, 1.1)), "r": ((-.06, .16, .98), (-.55, -.3, 1.1))}}),  # hands behind his back
    ("Figure_11", "seated", 0, {}, COAT, "cap",
     {"outfit": JACKETED, "prop": "cards", "seat": {"hands": {"r": (-.1, -.34, T_ + .2), "l": (.08, -.37, T_ + .17)}, "head_tilt": 22}}),
    ("Figure_12", "seated", 0, {}, COAT, None,
     {"outfit": {"body", "dress", "shoes", "hair_long"}, "female": True, "prop": "cards",
      "seat": {"hands": {"r": (-.1, -.34, T_ + .2), "l": (.08, -.37, T_ + .17)}, "head_tilt": 18}}),
    ("Figure_13", "seated", 0, {}, COAT_GREY, "bowler",
     {"seat": {"hands": {"l": (.05, -.25, 1.06)}, "head_tilt": 4, "head_yaw": -10, "lean": 6}}),       # chin on hand
]
figures = []
SPECS = [spec + ({},) for spec in SPECS] + [(n, a, f, t, c, h, False, x) for n, a, f, t, c, h, x in VARIETY]
for i, (name, action, frame, tweaks, coat, hat, cane, extra) in enumerate(SPECS):
    set_morphs(FEMALE if extra.get("female") else MORPHS)
    if action == "seated":
        pose_seated(**extra.get("seat", {}))
    else:
        pose(action, frame, tweaks)
        if extra.get("arms"):
            arm_ik(extra["arms"])
    fig = freeze(name, coat, hat, cane, outfit=extra.get("outfit"), overrides=extra.get("overrides"), prop=extra.get("prop"))
    unseat()
    fig.location.x = i * 1.2
    figures.append(fig)
    print("KD figure", name, len(fig.data.polygons), tuple(round(d, 2) for d in fig.dimensions))

# ---------------------------------------------------------------- actors
# The Merchant and the hero, animated by morph targets: each key pose below is
# the same body posed by IK and frozen; the runtime (Actors.tsx) blends them
# over time (idle, talk) and over scroll (the hero's deal). Decimating at the
# source keeps one topology for every pose.
for m in meshes["body"]:
    dec = m.modifiers.new("dec_src", "DECIMATE")
    dec.ratio = .35
    with bpy.context.temp_override(object=m, active_object=m):
        bpy.ops.object.modifier_move_to_index(modifier="dec_src", index=0)
set_morphs(MORPHS)
T = TABLE_H
ACTOR_POSES = {
    # name: (pose kwargs) - "rest" is the basis.
    "merchant": ("l", COAT_B, "top", {
        "rest": {},
        "look_l": {"head_yaw": 12, "head_tilt": 10},
        "look_r": {"head_yaw": -12, "head_tilt": 14},
        "talk_up": {"hands": {"l": (.17, -.47, T + .16)}, "hand_rot": {"l": (15, 0, 25)}, "head_tilt": 6, "lean": -4},
        "talk_nod": {"hands": {"l": (.18, -.5, T + .12)}, "hand_rot": {"l": (10, 0, 25)}, "head_tilt": 18, "lean": -2},
        # Pushing something across the table to the hero: the hand comes down on it (reach), then
        # shoves it out at arm's length (out). The job note with his right hand, the chips with his left.
        "push_r_reach": {"hands": {"r": (-.3, -.52, T + .04)}, "hand_rot": {"r": (-12, 0, 0)}, "head_tilt": 22, "head_yaw": -10, "lean": 6},
        "push_r_out": {"hands": {"r": (-.3, -.8, T + .03)}, "hand_rot": {"r": (-6, 0, 0)}, "head_tilt": 16, "head_yaw": -6, "lean": 16},
        "push_l_reach": {"hands": {"l": (.2, -.52, T + .04)}, "hand_rot": {"l": (-12, 0, 0)}, "head_tilt": 22, "head_yaw": 8, "lean": 6},
        "push_l_out": {"hands": {"l": (.2, -.8, T + .03)}, "hand_rot": {"l": (-6, 0, 0)}, "head_tilt": 16, "head_yaw": 4, "lean": 16},
        # The strongbox springs: he sits back, chin down, impressed (nodding over it, Actors.tsx).
        "approve": {"head_tilt": 26, "lean": -9},
    }),
    "arsalan": ("r", COAT, "bowler", {
        "rest": {},
        "look_l": {"head_yaw": 12, "head_tilt": 10},
        "look_r": {"head_yaw": -12, "head_tilt": 14},
        "talk_up": {"hands": {"r": (-.17, -.47, T + .16)}, "hand_rot": {"r": (15, 0, -25)}, "head_tilt": 6, "lean": -4},
        "talk_nod": {"hands": {"r": (-.18, -.5, T + .12)}, "hand_rot": {"r": (10, 0, -25)}, "head_tilt": 18, "lean": -2},
        # The deal: take the top card off the deck, lift it, flick it across.
        "deal_pick": {"hands": {"r": (-.03, -.6, T + .03)}, "hand_rot": {"r": (-10, 0, 0)}, "head_tilt": 20, "head_yaw": 6, "lean": 4},
        "deal_lift": {"hands": {"r": (-.06, -.62, T + .15)}, "hand_rot": {"r": (-35, 0, 0)}, "head_tilt": 14, "lean": 4},
        "deal_flick": {"hands": {"r": (.03, -.72, T + .11)}, "hand_rot": {"r": (30, 0, 0)}, "head_tilt": 12, "lean": 6},
        # Taking the Merchant's money: reach far out for the stack, then draw it in to his edge.
        "take_reach": {"hands": {"r": (-.22, -.88, T + .03)}, "hand_rot": {"r": (-8, 0, 0)}, "head_tilt": 22, "lean": 18},
        "take_back": {"hands": {"r": (-.22, -.5, T + .05)}, "hand_rot": {"r": (-4, 0, 0)}, "head_tilt": 14, "lean": 3},
        # Collecting the job note from beside his right hand, out to the side: reach, then draw it in.
        "collect_reach": {"hands": {"r": (-.46, -.72, T + .03)}, "hand_rot": {"r": (-8, 0, -20)}, "head_tilt": 20, "head_yaw": -14, "lean": 10},
        "collect_back": {"hands": {"r": (-.3, -.45, T + .08)}, "hand_rot": {"r": (-4, 0, -10)}, "head_tilt": 12, "head_yaw": -6, "lean": 2},
    }),
}
actors = []
for who, (talk_side, coat, hat, poses) in ACTOR_POSES.items():
    base = None
    for pose_name, kwargs in poses.items():
        pose_seated(**kwargs)
        frozen = freeze(f"Actor_{who}_{pose_name}", coat, hat, False, decimate=False)
        unseat()
        if base is None:
            base = frozen
            base.name = base.data.name = f"Actor_{who.capitalize()}"
            base.shape_key_add(name="Basis")
            continue
        assert len(frozen.data.vertices) == len(base.data.vertices), (pose_name, len(frozen.data.vertices), len(base.data.vertices))
        key = base.shape_key_add(name=pose_name)
        coords = [0.0] * (len(frozen.data.vertices) * 3)
        frozen.data.vertices.foreach_get("co", coords)
        key.data.foreach_set("co", coords)
        bpy.data.objects.remove(frozen, do_unlink=True)
    actors.append(base)
    print("KD actor", base.name, len(base.data.vertices), "verts", len(base.data.shape_keys.key_blocks) - 1, "poses")

for o in list(bpy.data.objects):
    if o not in figures and o not in actors:
        bpy.data.objects.remove(o, do_unlink=True)
for i, a in enumerate(actors):
    a.location.x = 8 + i * 1.5

if "--preview" in ARGS:
    kd.world_hdri("qwantani_night_puresky", .25)
    kd.area("Rim", (2, 3, 2.6), (2, 2), 600, (.55, .68, 1.0), rot=(math.radians(-50), 0, math.radians(160)))
    kd.area("Warm", (1.8, -3, 1.2), (1.5, 1.5), 150, (1.0, .62, .32), rot=(math.radians(70), 0, math.radians(20)))
    kd.render_preview(kd.REVIEW / "figures_cycles.jpg", (1.8, -6.5, 1.5), (1.8, 0, 1.0), lens=35, samples=64, res=(1400, 800))
    for x in (4 * 1.2, 5 * 1.2):
        kd.import_ph("painted_wooden_chair_02", loc=(x, 0, 0))
        kd.box("table_edge", (.9, .6, .05), (x - .45, -.95, TABLE_H - .05))
    kd.render_preview(kd.REVIEW / "figures_seated_side.jpg", (8.6, -1.2, 1.2), (5.4, -.3, .8), lens=35, samples=48, res=(1200, 800))
    for o in list(bpy.data.objects):
        if o.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(o, do_unlink=True)

for fig in figures:
    fig.location.x = 0
for a in actors:
    a.location.x = 0
    a.hide_set(True)
kd.save_blend(kd.SOURCE / "figures.blend")
bpy.ops.object.select_all(action="DESELECT")
for fig in figures:
    fig.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True, export_apply=True,
                          export_materials="EXPORT", export_yup=True, export_cameras=False, export_lights=False)
for a in actors:
    a.hide_set(False)
bpy.ops.object.select_all(action="DESELECT")
for a in actors:
    a.select_set(True)
ACTORS_OUT = kd.BUILD / "actors-raw.glb"  # node scripts/build-web-assets.mjs actors -> public/models/actors.glb
bpy.ops.export_scene.gltf(filepath=str(ACTORS_OUT), export_format="GLB", use_selection=True, export_apply=False,
                          export_morph=True, export_morph_normal=True, export_materials="EXPORT", export_yup=True,
                          export_cameras=False, export_lights=False, export_animations=False)
print("KD exported", ACTORS_OUT, ACTORS_OUT.stat().st_size)
print("KD exported", OUT)
