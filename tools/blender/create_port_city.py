"""Generate the Arrival district as an original modular gothic port city."""

from pathlib import Path
import math
import random

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "public" / "models"
SOURCE_DIR = ROOT / "assets" / "source"
REVIEW_DIR = ROOT / "artifacts" / "visual-reviews"
for folder in (MODEL_DIR, SOURCE_DIR, REVIEW_DIR):
    folder.mkdir(parents=True, exist_ok=True)

random.seed(1706)


def material(name, color, roughness=.75, metallic=0.0, emission=None):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*color, 1)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if emission:
        shader.inputs["Emission Color"].default_value = (*emission, 1)
        shader.inputs["Emission Strength"].default_value = 2.4
    return item


STONE = material("RainDarkenedStone", (.055, .065, .061), .92)
BRICK = material("SootedBrick", (.09, .037, .029), .87)
PLASTER = material("AgedPlaster", (.105, .105, .088), .91)
ROOF = material("SlateRoof", (.023, .031, .032), .78, .08)
IRON = material("BlackIron", (.012, .016, .016), .33, .78)
BRASS = material("AntiqueBrass", (.24, .12, .035), .3, .72)
WINDOW = material("WindowGlow", (.16, .08, .025), .34, .08, (.95, .38, .08))
GLASS = material("ColdGlass", (.025, .055, .071), .28, .12, (.04, .10, .14))
WATER = material("CanalWater", (.008, .018, .021), .19, .36)
WOOD = material("TarredTimber", (.035, .018, .012), .68)


def cube(name, location, scale, mat, bevel=.0):
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Worn edge", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj


def cylinder(name, location, radius, depth, mat, vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_window(name, x, y, z, facing, width=.25, height=.44, glow=True):
    depth = .035
    if facing == "right":
        pane = cube(name, (x, y, z), (depth, width, height), WINDOW if glow else GLASS, .018)
        for offset in (-width - .05, width + .05):
            cube(f"{name}_jamb", (x - .012, y + offset, z), (.045, .035, height + .08), STONE, .012)
        cube(f"{name}_lintel", (x - .012, y, z + height + .07), (.045, width + .08, .035), STONE, .012)
    else:
        pane = cube(name, (x, y, z), (width, depth, height), WINDOW if glow else GLASS, .018)
        for offset in (-width - .05, width + .05):
            cube(f"{name}_jamb", (x + offset, y - .012, z), (.035, .045, height + .08), STONE, .012)
        cube(f"{name}_lintel", (x, y - .012, z + height + .07), (width + .08, .045, .035), STONE, .012)
    return pane


def add_building(bank, index, y, width, depth, height, facade):
    sign = -1 if bank == "left" else 1
    canal_edge = sign * 3.1
    center_x = canal_edge + sign * depth
    body = cube(f"{bank}_Building_{index}", (center_x, y, height / 2), (depth, width, height / 2), facade, .06)
    # Quoins and horizontal ledges create readable architectural scale.
    front_x = center_x - sign * depth
    for edge_y in (-width + .08, width - .08):
        cube(f"{body.name}_quoin", (front_x - sign * .04, y + edge_y, height * .5), (.08, .09, height * .49), STONE, .018)
    for level in range(1, max(2, int(height // 1.6))):
        z = .85 + level * 1.25
        if z > height - .45:
            break
        cube(f"{body.name}_course_{level}", (front_x - sign * .055, y, z), (.075, width + .06, .055), STONE, .015)
        columns = max(1, int((width * 2) // .75))
        for col in range(columns):
            offset = (col - (columns - 1) / 2) * min(.78, width * 1.5 / max(1, columns - 1))
            add_window(
                f"{body.name}_window_{level}_{col}",
                front_x - sign * .085,
                y + offset,
                z + .43,
                "right",
                width=.20,
                height=.34,
                glow=random.random() > .42,
            )

    roof_style = index % 3
    if roof_style == 0:
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=max(width, depth) * 1.35, radius2=0, depth=1.35, location=(center_x, y, height + .67), rotation=(0, 0, math.radians(45)))
        roof = bpy.context.object
        roof.name = f"{body.name}_gabled_roof"
        roof.scale.x = depth / max(width, depth)
        roof.scale.y = width / max(width, depth)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        roof.data.materials.append(ROOF)
    elif roof_style == 1:
        cube(f"{body.name}_mansard", (center_x, y, height + .42), (depth + .12, width + .12, .42), ROOF, .08)
        cube(f"{body.name}_cap", (center_x, y, height + .86), (depth * .76, width * .76, .07), BRASS, .025)
    else:
        cube(f"{body.name}_parapet", (center_x, y, height + .18), (depth + .10, width + .10, .18), STONE, .035)

    for chimney_index in range(1 + index % 2):
        chimney_x = center_x + sign * random.uniform(-.25, .4) * depth
        chimney_y = y + random.uniform(-.65, .65) * width
        chimney = cube(f"{body.name}_chimney_{chimney_index}", (chimney_x, chimney_y, height + 1.05), (.16, .16, .8), BRICK, .025)
        cube(f"{chimney.name}_cap", (chimney_x, chimney_y, height + 1.86), (.22, .22, .06), STONE, .02)


def add_bridge(y=1.5):
    cube("BridgeDeck", (0, y, 1.0), (3.55, .95, .18), STONE, .14)
    for side in (-1, 1):
        cube("BridgeParapet", (0, y + side * .82, 1.4), (3.65, .12, .42), STONE, .08)
        for x in (-2.8, -1.4, 0, 1.4, 2.8):
            cylinder("BridgePost", (x, y + side * .82, 1.87), .055, .52, IRON, 10)
    # Dark inset under the bridge suggests an arch without expensive booleans.
    cube("BridgeArchShadow", (0, y - 1.0, .55), (2.65, .08, .55), IRON, .22)


def add_lamp(x, y):
    cylinder("LampPost", (x, y, 1.15), .045, 2.3, IRON, 12)
    cube("LampArm", (x - math.copysign(.12, x), y, 2.22), (.16, .03, .03), IRON, .015)
    cube("LampGlass", (x - math.copysign(.28, x), y, 2.12), (.12, .12, .18), WINDOW, .035)
    cylinder("LampCap", (x - math.copysign(.28, x), y, 2.34), .15, .06, BRASS, 8)


def add_destination():
    cube("LedgerHouse", (0, 14.6, 4.2), (4.5, 1.7, 4.2), BRICK, .08)
    cube("LedgerHousePediment", (0, 12.82, 8.75), (4.75, .18, .45), STONE, .06)
    for x in (-3.4, -2.25, -1.1, 0, 1.1, 2.25, 3.4):
        add_window(f"LedgerWindow_{x}", x, 12.86, 4.5 if x else 5.2, "front", width=.36 if x else .52, height=.7 if x else .95, glow=True)
    cube("LedgerDoor", (0, 12.72, 1.25), (.7, .1, 1.25), WOOD, .08)
    for x in (-4.0, 4.0):
        cube("LedgerPilaster", (x, 12.78, 4.1), (.22, .16, 4.1), STONE, .025)
    # Tall clock silhouette behind the destination building.
    cube("ClockTower", (-4.8, 15.6, 6.3), (1.15, 1.15, 6.3), STONE, .06)
    cylinder("ClockFace", (-4.8, 14.42, 9.7), .72, .08, BRASS, 32)
    bpy.context.object.rotation_euler[0] = math.radians(90)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1.5, depth=2.8, location=(-4.8, 15.6, 13.7), rotation=(0, 0, math.radians(45)))
    bpy.context.object.data.materials.append(ROOF)


def setup_world():
    cube("Canal", (0, 2, -.14), (3.0, 17.0, .12), WATER, .02)
    for side in (-1, 1):
        cube("WetQuay", (side * 4.2, 2, .0), (1.2, 17.0, .16), STONE, .025)
        cube("CanalWall", (side * 3.08, 2, -.25), (.13, 17.0, .65), BRICK, .02)
        for y in range(-13, 15, 2):
            cylinder("MooringRing", (side * 2.92, y, .15), .08, .08, IRON, 12).rotation_euler[1] = math.radians(90)

    facades = (BRICK, PLASTER, STONE)
    y_positions = [-11.5, -8.9, -6.0, -3.0, .2, 3.8, 7.2, 10.2]
    for bank in ("left", "right"):
        for index, y in enumerate(y_positions):
            add_building(
                bank,
                index,
                y + random.uniform(-.3, .3),
                width=random.uniform(1.0, 1.45),
                depth=random.uniform(1.2, 2.0),
                height=random.uniform(4.4, 7.2),
                facade=facades[(index + (0 if bank == "left" else 1)) % len(facades)],
            )
    add_bridge()
    for y in (-10, -6, -2, 5.3, 9.0):
        add_lamp(-2.82, y)
        add_lamp(2.82, y + .6)
    add_destination()


def setup_preview():
    scene = bpy.context.scene
    camera_data = bpy.data.cameras.new("CityPreviewCamera")
    camera = bpy.data.objects.new("CityPreviewCamera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (0, -16.8, 5.6)
    target = Vector((0, 7.5, 3.0))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.lens = 48
    scene.camera = camera
    for name, location, color, energy, size in (
        ("MoonKey", (-7, -7, 12), (.18, .32, .52), 3200, 8.0),
        ("CityWarmth", (0, 7, 8), (1, .28, .07), 1800, 5.0),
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
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(REVIEW_DIR / "port_city_blender_v01.png")
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("NightWorld")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.009, .016, .025, 1)
    background.inputs["Strength"].default_value = .22
    bpy.ops.render.render(write_still=True)
    for name in ("CityPreviewCamera", "MoonKey", "CityWarmth"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)


def main():
    setup_world()
    setup_preview()
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_DIR / "port-city.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_DIR / "port-city.glb"),
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    print(f"CREATED {SOURCE_DIR / 'port-city.blend'}")
    print(f"EXPORTED {MODEL_DIR / 'port-city.glb'}")


if __name__ == "__main__":
    main()
