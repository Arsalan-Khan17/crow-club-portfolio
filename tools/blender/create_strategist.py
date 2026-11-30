"""Create an original, rigged seated strategist using MPFB's CC0 human data.

The human anatomy and game-engine skeleton come from MPFB. Costume, pose,
materials, hair, animation, lighting, and composition are authored here.
"""

from __future__ import annotations

import importlib
import math
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "public" / "models"
SOURCE_DIR = ROOT / "assets" / "source"
REVIEW_DIR = ROOT / "artifacts" / "visual-reviews"
for directory in (MODEL_DIR, SOURCE_DIR, REVIEW_DIR):
    directory.mkdir(parents=True, exist_ok=True)


def extension_symbol(module_suffix: str, symbol: str):
    module_name = next((name for name in sys.modules if name.endswith(module_suffix)), None)
    if module_name is None:
        raise RuntimeError(f"MPFB extension module is unavailable: {module_suffix}")
    return getattr(importlib.import_module(module_name), symbol)


def mat(name: str, color, roughness: float, metallic: float = 0.0) -> bpy.types.Material:
    material = bpy.data.materials.new(name)
    material.diffuse_color = color
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return material


def cone_between(name: str, start: Vector, end: Vector, radius_a: float, radius_b: float,
                 material: bpy.types.Material, depth_scale: float = 1.0, vertices: int = 16) -> bpy.types.Object:
    direction = end - start
    midpoint = (start + end) * 0.5
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius_a,
        radius2=radius_b,
        depth=max(direction.length, 0.01),
        location=midpoint,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    obj.scale.y *= depth_scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    bevel = obj.modifiers.new("Tailored edge", "BEVEL")
    bevel.width = 0.012
    bevel.segments = 2
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def cube(name: str, location, scale, material, bevel: float = 0.02) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        modifier = obj.modifiers.new("Tailored edge", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
    return obj


def triangle_panel(name: str, points: tuple[Vector, Vector, Vector], thickness: float, material) -> bpy.types.Object:
    vertices = [tuple(point) for point in points]
    faces = [(0, 1, 2)]
    mesh = bpy.data.meshes.new(f"{name}Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    solidify = obj.modifiers.new("Cloth thickness", "SOLIDIFY")
    solidify.thickness = thickness
    bevel = obj.modifiers.new("Soft seam", "BEVEL")
    bevel.width = .008
    bevel.segments = 2
    return obj


def pose_point(armature: bpy.types.Object, bone_name: str, endpoint: str = "tail") -> Vector:
    bone = armature.pose.bones[bone_name]
    point = bone.tail if endpoint == "tail" else bone.head
    return armature.matrix_world @ point


def fitted_body_shell(name: str, human: bpy.types.Object, armature: bpy.types.Object,
                      allowed_bones: set[str], material: bpy.types.Material,
                      thickness: float = .012) -> bpy.types.Object:
    """Create a fitted, rigged garment from the anatomical mesh topology.

    Vertices are retained according to their dominant game-engine bone weight,
    so the resulting shell has real shoulders, elbows, knees, hands, and fingers.
    """
    shell = human.copy()
    shell.data = human.data.copy()
    shell.animation_data_clear()
    shell.name = name
    bpy.context.collection.objects.link(shell)
    body_group = shell.vertex_groups.get("body")
    bone_names = {bone.name for bone in armature.data.bones}
    remove_indices: list[int] = []
    for vertex in shell.data.vertices:
        memberships = {shell.vertex_groups[item.group].name: item.weight for item in vertex.groups}
        is_body = body_group is not None and memberships.get("body", 0) > 0
        bone_weights = {group: weight for group, weight in memberships.items() if group in bone_names}
        dominant = max(bone_weights, key=bone_weights.get) if bone_weights else None
        if not is_body or dominant not in allowed_bones:
            remove_indices.append(vertex.index)
    mesh = bmesh.new()
    mesh.from_mesh(shell.data)
    mesh.verts.ensure_lookup_table()
    bmesh.ops.delete(mesh, geom=[mesh.verts[index] for index in remove_indices], context="VERTS")
    mesh.to_mesh(shell.data)
    mesh.free()
    shell.data.materials.clear()
    shell.data.materials.append(material)
    shell.modifiers.clear()
    armature_modifier = shell.modifiers.new("Skeletal tailoring", "ARMATURE")
    armature_modifier.object = armature
    solidify = shell.modifiers.new("Cloth body", "SOLIDIFY")
    solidify.thickness = thickness
    solidify.offset = 1
    smooth = shell.modifiers.new("Cloth smoothing", "SMOOTH")
    smooth.factor = .35
    smooth.iterations = 2
    for polygon in shell.data.polygons:
        polygon.use_smooth = True
    return shell


def fitted_group_shell(name: str, human: bpy.types.Object, armature: bpy.types.Object,
                       group_name: str, material: bpy.types.Material,
                       thickness: float = .01) -> bpy.types.Object:
    shell = human.copy()
    shell.data = human.data.copy()
    shell.animation_data_clear()
    shell.name = name
    bpy.context.collection.objects.link(shell)
    target_group = shell.vertex_groups[group_name].index
    remove_indices = [
        vertex.index for vertex in shell.data.vertices
        if not any(item.group == target_group and item.weight > 0 for item in vertex.groups)
    ]
    mesh = bmesh.new()
    mesh.from_mesh(shell.data)
    mesh.verts.ensure_lookup_table()
    bmesh.ops.delete(mesh, geom=[mesh.verts[index] for index in remove_indices], context="VERTS")
    mesh.to_mesh(shell.data)
    mesh.free()
    shell.data.materials.clear()
    shell.data.materials.append(material)
    shell.modifiers.clear()
    armature_modifier = shell.modifiers.new("Skeletal attachment", "ARMATURE")
    armature_modifier.object = armature
    solidify = shell.modifiers.new("Surface thickness", "SOLIDIFY")
    solidify.thickness = thickness
    solidify.offset = 1
    for polygon in shell.data.polygons:
        polygon.use_smooth = True
    return shell


def add_ik(armature: bpy.types.Object, bone_name: str, target_location, pole_location, chain_count: int = 2) -> None:
    target = bpy.data.objects.new(f"{bone_name}_target", None)
    target.empty_display_type = "SPHERE"
    target.empty_display_size = 0.04
    target.location = target_location
    bpy.context.collection.objects.link(target)
    pole = bpy.data.objects.new(f"{bone_name}_pole", None)
    pole.empty_display_type = "PLAIN_AXES"
    pole.empty_display_size = 0.08
    pole.location = pole_location
    bpy.context.collection.objects.link(pole)
    target.hide_render = True
    pole.hide_render = True
    constraint = armature.pose.bones[bone_name].constraints.new("IK")
    constraint.target = target
    constraint.pole_target = pole
    constraint.chain_count = chain_count
    constraint.pole_angle = math.pi / 2


def add_pose_and_costume(human: bpy.types.Object, armature: bpy.types.Object) -> list[bpy.types.Object]:
    # The chair in the main room is at y=2.65. Raising the rig seats the pelvis
    # at chair height while IK plants the shoes and hands at authored targets.
    armature.location = (0, 2.62, 0.72)
    human.location = (0, 0, 0)
    human.rotation_euler[2] = 0

    add_ik(armature, "foot_l", (0.23, 1.62, 0.13), (0.24, 1.05, 0.82))
    add_ik(armature, "foot_r", (-0.23, 1.68, 0.13), (-0.24, 1.08, 0.82))
    add_ik(armature, "hand_l", (0.52, 1.18, 1.34), (0.82, 1.75, 1.48))
    add_ik(armature, "hand_r", (-0.43, 1.30, 1.42), (-0.78, 1.78, 1.52))

    pelvis = armature.pose.bones["pelvis"]
    pelvis.rotation_mode = "XYZ"
    pelvis.rotation_euler[0] = math.radians(-7)
    spine = armature.pose.bones["spine_03"]
    spine.rotation_mode = "XYZ"
    spine.rotation_euler[0] = math.radians(5)
    head = armature.pose.bones["head"]
    head.rotation_mode = "XYZ"
    head.rotation_euler = (math.radians(4), 0, math.radians(-5))
    for side in ("l", "r"):
        hand = armature.pose.bones[f"hand_{side}"]
        hand.rotation_mode = "XYZ"
        hand.rotation_euler[1] = math.radians(-12 if side == "l" else 14)
        for finger in ("index", "middle", "ring", "pinky"):
            for joint in ("01", "02", "03"):
                finger_bone = armature.pose.bones[f"{finger}_{joint}_{side}"]
                finger_bone.rotation_mode = "XYZ"
                finger_bone.rotation_euler[0] = math.radians(13 if side == "l" else 20)

    bpy.context.view_layer.update()

    charcoal = mat("TailoredCharcoal", (0.018, 0.022, 0.021, 1), 0.58)
    waistcoat = mat("ForestWaistcoat", (0.025, 0.070, 0.054, 1), 0.72)
    shirt = mat("MutedShirt", (0.26, 0.25, 0.21, 1), 0.8)
    leather = mat("BlackLeather", (0.012, 0.010, 0.009, 1), 0.36, 0.08)
    brass = mat("CostumeBrass", (0.34, 0.19, 0.06, 1), 0.29, 0.72)
    hair_mat = mat("InkHair", (0.008, 0.010, 0.009, 1), 0.78)

    costume: list[bpy.types.Object] = []
    suit_bones = {
        "pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r",
        "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r",
        "thigh_l", "thigh_r", "calf_l", "calf_r",
    }
    glove_bones = {
        bone.name for bone in armature.data.bones
        if bone.name.startswith(("hand_", "index_", "middle_", "ring_", "pinky_", "thumb_"))
    }
    costume.append(fitted_body_shell("TailoredSuit", human, armature, suit_bones, charcoal, .014))
    costume.append(fitted_body_shell("FittedWaistcoat", human, armature, {"pelvis", "spine_01", "spine_02", "spine_03"}, waistcoat, .024))
    costume.append(fitted_body_shell("LeatherGloves", human, armature, glove_bones, leather, .009))

    # Reinforce the tailored silhouette with pose-matched garment volumes. The
    # underlying figure remains the full MPFB anatomical mesh; these pieces are
    # clothing wrapped around its actual rig bones, not replacement limbs.
    for side in ("l", "r"):
        for bone_name, radius_a, radius_b in (
            (f"upperarm_{side}", .102, .082),
            (f"lowerarm_{side}", .088, .064),
            (f"thigh_{side}", .145, .112),
            (f"calf_{side}", .114, .082),
        ):
            costume.append(cone_between(
                f"Tailored_{bone_name}",
                pose_point(armature, bone_name, "head"),
                pose_point(armature, bone_name, "tail"),
                radius_a,
                radius_b,
                charcoal,
                vertices=24,
            ))

    # Shirt, tie, lapels, coat tails, and brass waistcoat buttons.
    costume.append(cube("ShirtFront", (0, 2.30, 1.79), (.09, .018, .15), shirt, .012))
    tie = cube("Tie", (0, 2.272, 1.72), (.022, .009, .13), waistcoat, .008)
    tie.rotation_euler[0] = math.radians(-4)
    costume.append(tie)
    for side in (-1, 1):
        inner = side * .035
        outer = side * .19
        lapel = triangle_panel(
            f"Lapel_{side}",
            (
                Vector((inner, 2.245, 1.88)),
                Vector((outer, 2.25, 1.83)),
                Vector((side * .075, 2.24, 1.56)),
            ),
            .012,
            charcoal,
        )
        costume.append(lapel)
        tail = cube(f"CoatTail_{side}", (side * .17, 2.67, 1.05), (.18, .045, .43), charcoal, .035)
        tail.rotation_euler[0] = math.radians(-10)
        costume.append(tail)
    for index in range(4):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.018, location=(0, 2.225, 1.67 - index * .09))
        button = bpy.context.object
        button.name = f"WaistcoatButton_{index}"
        button.data.materials.append(brass)
        costume.append(button)

    card_paper = mat("HeldCardPaper", (.38, .29, .18, 1), .78)
    hand_anchor = pose_point(armature, "hand_r")
    for index, angle in enumerate((-.16, 0, .16)):
        held_card = cube(
            f"HeldCard_{index}",
            (
                hand_anchor.x + (index - 1) * .055,
                hand_anchor.y - .085 + abs(index - 1) * .008,
                hand_anchor.z + .075,
            ),
            (.046, .006, .072),
            card_paper,
            .012,
        )
        held_card.rotation_euler[1] = angle
        costume.append(held_card)

    for side in ("l", "r"):
        shoe_pos = pose_point(armature, f"foot_{side}")
        shoe = cube(f"LeatherShoe_{side}", shoe_pos + Vector((0, -.06, .03)), (.115, .22, .075), leather, .045)
        costume.append(shoe)

    hair = fitted_group_shell("SculptedHair", human, armature, "scalp", hair_mat, .014)
    costume.append(hair)

    # Small readable facial anchors keep the stylized character human at the
    # medium-wide website framing without imitating any real actor.
    eye_white = mat("EyeWhite", (.42, .38, .30, 1), .72)
    eye_dark = mat("EyeDark", (.018, .012, .008, 1), .48)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=.015, location=(side * .036, 2.444, 2.310))
        eye = bpy.context.object
        eye.name = f"Eye_{side}"
        eye.scale = (1.0, .48, .82)
        eye.data.materials.append(eye_white)
        costume.append(eye)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.006, location=(side * .036, 2.437, 2.310))
        pupil = bpy.context.object
        pupil.name = f"Pupil_{side}"
        pupil.scale = (1.0, .42, 1.0)
        pupil.data.materials.append(eye_dark)
        costume.append(pupil)

    # Animate an understated glance. The skeleton is exported even though the
    # dealing cards are choreographed separately in Three.js.
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 150
    for frame, angle in ((1, -5), (70, 4), (150, -5)):
        scene.frame_set(frame)
        head.rotation_euler[2] = math.radians(angle)
        head.keyframe_insert(data_path="rotation_euler", frame=frame)
    if armature.animation_data and armature.animation_data.action:
        armature.animation_data.action.name = "Strategist_Idle_Glance"
    scene.frame_set(1)
    return costume


def setup_preview() -> None:
    floor = cube("PreviewFloor", (0, 2.1, -.04), (3.5, 3.5, .04), mat("PreviewFloorMat", (.018, .025, .021, 1), .9), .01)
    chair_mat = mat("PreviewChair", (.08, .025, .021, 1), .62)
    cube("PreviewSeat", (0, 2.62, .77), (.62, .58, .11), chair_mat, .1)
    cube("PreviewBack", (0, 3.12, 1.63), (.67, .12, .92), chair_mat, .12)
    table_mat = mat("PreviewTable", (.06, .025, .012, 1), .48)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.65, depth=.24, location=(0, .25, 1.08))
    table = bpy.context.object
    table.name = "PreviewTable"
    table.scale.y = .62
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    table.data.materials.append(table_mat)

    camera_data = bpy.data.cameras.new("StrategistPreviewCamera")
    camera = bpy.data.objects.new("StrategistPreviewCamera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (2.9, -3.9, 3.05)
    target = Vector((0, 2.23, 1.72))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.lens = 64
    bpy.context.scene.camera = camera
    for name, location, color, energy, size in (
        ("WarmKey", (-2.2, -.3, 3.8), (1, .48, .19), 900, 3.0),
        ("CoolRim", (2.2, 3.8, 3.2), (.18, .38, .75), 1050, 2.6),
        ("FaceFill", (0, .6, 2.5), (.72, .58, .42), 350, 1.8),
    ):
        light_data = bpy.data.lights.new(name, "AREA")
        light_data.energy = energy
        light_data.color = color
        light_data.shape = "DISK"
        light_data.size = size
        light = bpy.data.objects.new(name, light_data)
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(light)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(REVIEW_DIR / "strategist_blender_v01.png")
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("StrategistPreviewWorld")
    scene.world.color = (.004, .005, .006)
    bpy.ops.render.render(write_still=True)
    for obj in (floor, table):
        bpy.data.objects.remove(obj, do_unlink=True)
    for name in ("PreviewSeat", "PreviewBack", "StrategistPreviewCamera", "WarmKey", "CoolRim", "FaceFill"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HumanService = extension_symbol("mpfb.services.humanservice", "HumanService")
    TargetService = extension_symbol("mpfb.services.targetservice", "TargetService")

    macro = TargetService.get_default_macro_info_dict()
    macro.update({"gender": 0.96, "age": .46, "muscle": .58, "weight": .43, "height": .58})
    macro["race"].update({"caucasian": .18, "african": .05, "asian": .77})
    human = HumanService.create_human(scale=.1, macro_detail_dict=macro)
    human.name = "OriginalStrategist"
    skin = mat("WarmOliveSkin", (.24, .13, .085, 1), .56)
    human.data.materials.clear()
    human.data.materials.append(skin)
    armature = HumanService.add_builtin_rig(human, "game_engine")
    armature.name = "StrategistRig"
    add_pose_and_costume(human, armature)

    setup_preview()
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_DIR / "strategist.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_DIR / "strategist.glb"),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
        export_animations=True,
        export_skins=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"CREATED {SOURCE_DIR / 'strategist.blend'}")
    print(f"EXPORTED {MODEL_DIR / 'strategist.glb'}")


if __name__ == "__main__":
    main()
