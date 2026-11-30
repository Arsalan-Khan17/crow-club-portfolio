"""Compose an original seated strategist from verified CC0 generated GLBs.

Sources are the generated output assets from kblood/CharacterCreator. Its
LICENSE-NOTES.md explicitly releases these GLBs as CC0 and traces their source
geometry to MakeHuman's CC0 system assets. No GPL source code is imported.
"""

from pathlib import Path
import math

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
VENDOR = ROOT / "tools" / "vendor" / "CharacterCreator" / "output"
MODEL_DIR = ROOT / "public" / "models"
SOURCE_DIR = ROOT / "assets" / "source"
REVIEW_DIR = ROOT / "artifacts" / "visual-reviews"

ASSETS = {
    "body": "base_body_anim.glb",
    "coat": "clothing_trenchcoat.glb",
    "shirt": "clothing_shirt.glb",
    "jeans": "clothing_jeans.glb",
    "shoes": "clothing_shoes.glb",
    "hair": "hair_short04.glb",
}


def import_glb(label: str, filename: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(VENDOR / filename))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    retained = []
    for obj in imported:
        if obj.name == "Icosphere" or obj.name.startswith("Icosphere."):
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        obj.name = f"{label}_{obj.name}"
        obj.animation_data_clear()
        retained.append(obj)
    armature = next(obj for obj in retained if obj.name.startswith(f"{label}_Armature"))
    meshes = [obj for obj in retained if obj.type == "MESH"]
    return armature, meshes


def set_morphs(meshes):
    values = {
        "gender_male": 1.0,
        "muscle_max": .22,
        "weight_min": .08,
        "face_jaw_width_incr": .16,
        "face_chin_incr": .08,
        "face_cheekbones_incr": .12,
        "face_eye_size_decr": .08,
    }
    for mesh in meshes:
        if not mesh.data.shape_keys:
            continue
        for name, value in values.items():
            key = mesh.data.shape_keys.key_blocks.get(name)
            if key:
                key.value = value


def add_ik(armature, bone_name: str, target_location, pole_location, chain_count: int = 2):
    target = bpy.data.objects.new(f"{armature.name}_{bone_name}_target", None)
    target.location = target_location
    target.hide_render = True
    bpy.context.collection.objects.link(target)
    pole = bpy.data.objects.new(f"{armature.name}_{bone_name}_pole", None)
    pole.location = pole_location
    pole.hide_render = True
    bpy.context.collection.objects.link(pole)
    constraint = armature.pose.bones[bone_name].constraints.new("IK")
    constraint.target = target
    constraint.pole_target = pole
    constraint.chain_count = chain_count
    constraint.pole_angle = math.pi / 2


def pose_armature(armature):
    armature.location = (0, 2.58, -.04)
    add_ik(armature, "foot_l", (.22, 1.63, .12), (.32, 1.0, .78))
    add_ik(armature, "foot_r", (-.22, 1.68, .12), (-.32, 1.0, .78))
    add_ik(armature, "hand_l", (.48, 1.34, 1.38), (.82, 1.78, 1.48))
    add_ik(armature, "hand_r", (-.40, 1.42, 1.43), (-.76, 1.82, 1.50))
    for name, rotations in {
        "pelvis": (math.radians(-8), 0, 0),
        "spine_03": (math.radians(5), 0, 0),
        "head": (math.radians(3), 0, math.radians(-4)),
    }.items():
        bone = armature.pose.bones.get(name)
        if bone:
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = rotations
    for side in ("l", "r"):
        hand = armature.pose.bones.get(f"hand_{side}")
        if hand:
            hand.rotation_mode = "XYZ"
            hand.rotation_euler[1] = math.radians(-9 if side == "l" else 12)


def recolor(meshes, color, roughness=.62, metallic=0.0):
    for mesh in meshes:
        for slot in mesh.material_slots:
            material = slot.material
            if not material or not material.use_nodes:
                continue
            shader = material.node_tree.nodes.get("Principled BSDF")
            if shader:
                shader.inputs["Base Color"].default_value = (*color, 1)
                shader.inputs["Roughness"].default_value = roughness
                shader.inputs["Metallic"].default_value = metallic


def add_held_cards(body_armature):
    paper = bpy.data.materials.new("HeldCardParchment")
    paper.diffuse_color = (.34, .24, .13, 1)
    paper.use_nodes = True
    shader = paper.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (.34, .24, .13, 1)
    shader.inputs["Roughness"].default_value = .78
    hand = body_armature.pose.bones["hand_r"]
    anchor = body_armature.matrix_world @ hand.tail
    for index, angle in enumerate((-.18, 0, .18)):
        bpy.ops.mesh.primitive_cube_add(location=(anchor.x + (index - 1) * .05, anchor.y - .06, anchor.z + .055))
        card = bpy.context.object
        card.name = f"HeldCard_{index}"
        card.scale = (.043, .005, .068)
        card.rotation_euler[1] = angle
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        card.data.materials.append(paper)
        bevel = card.modifiers.new("Soft paper edge", "BEVEL")
        bevel.width = .006
        bevel.segments = 2


def setup_preview():
    def material(name, color, roughness):
        item = bpy.data.materials.new(name)
        item.diffuse_color = (*color, 1)
        item.use_nodes = True
        shader = item.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = (*color, 1)
        shader.inputs["Roughness"].default_value = roughness
        return item

    chair_mat = material("PreviewChair", (.07, .018, .015), .58)
    table_mat = material("PreviewTable", (.055, .022, .01), .5)
    for name, location, scale, mat in (
        ("PreviewSeat", (0, 2.62, .77), (.62, .58, .11), chair_mat),
        ("PreviewBack", (0, 3.12, 1.63), (.67, .12, .92), chair_mat),
    ):
        bpy.ops.mesh.primitive_cube_add(location=location)
        obj = bpy.context.object
        obj.name = name
        obj.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(mat)
        bevel = obj.modifiers.new("Upholstery", "BEVEL")
        bevel.width = .1
        bevel.segments = 4
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.65, depth=.24, location=(0, .25, 1.08))
    table = bpy.context.object
    table.name = "PreviewTable"
    table.scale.y = .62
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    table.data.materials.append(table_mat)

    camera_data = bpy.data.cameras.new("StrategistPreviewCamera")
    camera = bpy.data.objects.new("StrategistPreviewCamera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (2.8, -3.65, 2.75)
    target = Vector((0, 2.2, 1.55))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.lens = 66
    bpy.context.scene.camera = camera

    for name, location, color, energy, size in (
        ("WarmKey", (-2.2, -.2, 3.7), (1, .42, .17), 850, 2.7),
        ("CoolRim", (2.2, 3.8, 3.1), (.16, .35, .78), 1050, 2.4),
        ("FaceFill", (0, .5, 2.4), (.62, .50, .36), 300, 1.5),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.color = color
        data.shape = "DISK"
        data.size = size
        light = bpy.data.objects.new(name, data)
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(light)

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(REVIEW_DIR / "strategist_cc0_blender_v01.png")
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("PreviewWorld")
    scene.world.color = (.004, .005, .006)
    bpy.ops.render.render(write_still=True)

    for name in ("PreviewSeat", "PreviewBack", "PreviewTable", "StrategistPreviewCamera", "WarmKey", "CoolRim", "FaceFill"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imported = {}
    for label, filename in ASSETS.items():
        armature, meshes = import_glb(label, filename)
        set_morphs(meshes)
        imported[label] = (armature, meshes)

    # All modular assets were authored for the same game-engine skeleton. Bind
    # them to one armature so every sleeve, hem, shoe, and hair strand receives
    # exactly the same seated pose evaluation.
    body_armature = imported["body"][0]
    for label, (asset_armature, meshes) in imported.items():
        if label == "body":
            continue
        for mesh in meshes:
            world = mesh.matrix_world.copy()
            for modifier in mesh.modifiers:
                if modifier.type == "ARMATURE":
                    modifier.object = body_armature
            mesh.parent = body_armature
            mesh.matrix_world = world
        bpy.data.objects.remove(asset_armature, do_unlink=True)
    pose_armature(body_armature)
    bpy.context.view_layer.update()

    recolor(imported["coat"][1], (.022, .030, .027), .72)
    recolor(imported["shirt"][1], (.25, .23, .18), .82)
    recolor(imported["jeans"][1], (.025, .030, .029), .74)
    recolor(imported["shoes"][1], (.012, .009, .007), .34, .12)
    recolor(imported["hair"][1], (.009, .011, .010), .74)
    add_held_cards(body_armature)
    bpy.context.view_layer.update()

    setup_preview()
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_DIR / "strategist.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_DIR / "strategist.glb"),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
        export_animations=False,
        export_skins=True,
        export_morph=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"CREATED {SOURCE_DIR / 'strategist.blend'}")
    print(f"EXPORTED {MODEL_DIR / 'strategist.glb'}")


if __name__ == "__main__":
    main()
