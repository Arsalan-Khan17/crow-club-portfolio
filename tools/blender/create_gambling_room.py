"""Generate the gambling-room vertical slice, preview render, source .blend and web GLB.

Run with:
  blender --background --python tools/blender/create_gambling_room.py
"""

from __future__ import annotations

import math
import random
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = ROOT / "assets" / "source"
MODEL_DIR = ROOT / "public" / "models"
TEXTURE_DIR = ROOT / "public" / "textures" / "generated"
REVIEW_DIR = ROOT / "artifacts" / "visual-reviews"
for directory in (SOURCE_DIR, MODEL_DIR, TEXTURE_DIR, REVIEW_DIR):
    directory.mkdir(parents=True, exist_ok=True)


def reset_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
        for datablock in list(datablocks):
            if datablock.users == 0:
                datablocks.remove(datablock)


def make_texture(name: str, kind: str, size: int = 256) -> Path:
    random.seed(1926 + sum(ord(char) for char in name))
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    pixels: list[float] = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            noise = random.random() - 0.5
            if kind == "wood":
                grain = math.sin((u * 22 + math.sin(v * 7) * 1.8) * math.pi) * 0.055
                knot = math.sin(math.sqrt((u - .67) ** 2 + (v - .42) ** 2) * 95) * .025
                base = (0.105 + grain + knot + noise * .018, 0.052 + grain * .45, 0.025)
            elif kind == "velvet":
                nap = (math.sin((u + v) * 180) + math.sin(v * 263)) * .008
                base = (0.015 + noise * .008, 0.095 + nap + noise * .012, 0.064 + nap)
            elif kind == "paper":
                fibers = math.sin(v * 390) * .008 + noise * .018
                base = (0.64 + fibers, 0.53 + fibers, 0.35 + fibers)
            else:
                pattern = (1 if int(u * 18) % 2 == int(v * 18) % 2 else 0) * .018
                base = (0.045 + pattern + noise * .008, 0.052 + pattern, 0.048 + pattern)
            index = (y * size + x) * 4
            pixels[index:index + 4] = [max(0, min(1, channel)) for channel in base] + [1]
    image.pixels.foreach_set(pixels)
    image.file_format = "PNG"
    path = TEXTURE_DIR / f"{name}.png"
    image.filepath_raw = str(path)
    image.save()
    return path


def material(name: str, color: tuple[float, float, float, float], roughness: float, metallic: float = 0.0,
             texture: Path | None = None) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if texture:
        tex_node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex_node.image = bpy.data.images.load(str(texture), check_existing=True)
        mat.node_tree.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def cube(name: str, location, scale, mat, bevel: float = 0.0) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new("Soft edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
    return obj


def cylinder(name: str, location, radius: float, depth: float, mat, vertices: int = 48) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    return obj


def point_light(name: str, location, color, energy: float, radius: float) -> None:
    data = bpy.data.lights.new(name, "POINT")
    data.color = color
    data.energy = energy
    data.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    bpy.context.collection.objects.link(obj)


def area_light(name: str, location, rotation, color, energy: float, size: float) -> None:
    data = bpy.data.lights.new(name, "AREA")
    data.color = color
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    obj.rotation_euler = rotation
    bpy.context.collection.objects.link(obj)


def add_panelled_walls(wood, plaster, brass) -> None:
    cube("Floor", (0, 0, -.18), (6.8, 5.3, .18), wood)
    cube("BackWall", (0, 4.8, 2.7), (6.8, .18, 2.9), plaster)
    cube("LeftWall", (-6.6, 0, 2.7), (.18, 4.8, 2.9), plaster)
    cube("RightWall", (6.6, 0, 2.7), (.18, 4.8, 2.9), plaster)
    cube("Ceiling", (0, 0, 5.55), (6.8, 5.0, .12), plaster)
    for x in (-5.4, -2.7, 0, 2.7, 5.4):
        cube(f"BackPilaster{x}", (x, 4.58, 2.7), (.07, .08, 2.65), wood, .025)
    for z in (.55, 4.85):
        cube(f"BackRail{z}", (0, 4.57, z), (6.45, .09, .07), wood, .025)
    for x in (-5.4, -2.7, 0, 2.7, 5.4):
        for z in (1.7, 3.65):
            frame = cube(f"Panel_{x}_{z}", (x, 4.47, z), (1.12, .035, .72), wood, .05)
            frame.data.materials.clear()
            frame.data.materials.append(wood)
    cube("BrassPictureRail", (0, 4.34, 4.88), (6.3, .025, .025), brass)


def add_window_and_curtains(wood, glass, velvet, brass) -> None:
    for x in (-1.7, 1.7):
        cube(f"WindowFrame{x}", (x, 4.31, 3.15), (.055, .04, 1.5), wood)
    for z in (1.67, 4.63):
        cube(f"WindowFrame{z}", (0, 4.31, z), (1.75, .04, .055), wood)
    cube("WindowCross", (0, 4.27, 3.15), (1.75, .03, .045), brass)
    cube("MoonGlass", (0, 4.36, 3.15), (1.68, .025, 1.42), glass)
    for side in (-1, 1):
        curtain = cube(f"VelvetCurtain{side}", (side * 2.28, 4.08, 3.03), (.48, .25, 1.95), velvet, .18)
        curtain.rotation_euler[1] = side * .08
        for fold in range(5):
            cylinder(f"CurtainFold{side}_{fold}", (side * (1.91 + fold * .18), 3.79, 3.0), .055, 3.82, velvet, 20)
    cylinder("CurtainRod", (0, 4.02, 5.02), .045, 5.2, brass, 24).rotation_euler[1] = math.pi / 2


def add_table(wood, velvet, brass) -> None:
    top = cylinder("GamblingTable", (0, .25, 1.08), 2.65, .24, wood, 96)
    top.scale.y = .62
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    inset = cylinder("VelvetInset", (0, .25, 1.215), 2.35, .035, velvet, 96)
    inset.scale.y = .58
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cylinder("TablePedestal", (0, .25, .54), .43, .9, wood, 48)
    cylinder("TableFoot", (0, .25, .12), 1.15, .16, wood, 48)
    for angle in range(0, 360, 30):
        a = math.radians(angle)
        cylinder(f"BrassRail{angle}", (math.cos(a) * 2.4, .25 + math.sin(a) * 1.43, 1.15), .022, .17, brass, 16)


def add_chairs(leather, wood, brass) -> None:
    for name, x, y, rotation in (("Strategist", 0, 2.65, math.pi), ("VisitorL", -3.25, -.1, -math.pi / 2), ("VisitorR", 3.25, -.1, math.pi / 2)):
        parent = bpy.data.objects.new(f"{name}Chair", None)
        parent.location = (x, y, 0)
        parent.rotation_euler[2] = rotation
        bpy.context.collection.objects.link(parent)
        pieces = [
            cube(f"{name}Seat", (0, 0, .8), (.64, .58, .12), leather, .12),
            cube(f"{name}Back", (0, .5, 1.7), (.68, .12, .95), leather, .16),
            cube(f"{name}Crest", (0, .5, 2.7), (.75, .14, .12), wood, .08),
        ]
        for px in (-.5, .5):
            pieces.append(cube(f"{name}Leg{px}", (px, .38, .38), (.075, .075, .48), wood, .035))
            pieces.append(cube(f"{name}Arm{px}", (px, 0, 1.27), (.055, .45, .055), wood, .03))
            pieces.append(cylinder(f"{name}Finial{px}", (px, .48, 2.87), .075, .16, brass, 20))
        for piece in pieces:
            piece.parent = parent


def add_cards_and_props(paper, burgundy, brass, glass) -> None:
    card_positions = [(-.7, -.15, .05), (-.2, -.02, -.02), (.35, .06, .035), (.87, -.08, -.04)]
    for index, (x, y, rotation) in enumerate(card_positions):
        card = cube(f"SkillCard_{index + 1}", (x, .05 + y, 1.255 + index * .003), (.31, .44, .012), paper, .025)
        card.rotation_euler[2] = rotation
        emblem = cylinder(f"CardSeal_{index + 1}", (x, .05 + y, 1.273 + index * .003), .09, .009, burgundy, 32)
        emblem.rotation_euler[0] = math.pi / 2
    for index, (x, y) in enumerate(((1.45, .55), (1.7, .38), (1.58, .76), (-1.55, .62), (-1.75, .48))):
        coin = cylinder(f"Coin_{index}", (x, y, 1.27 + index * .018), .12, .035, brass, 32)
        coin.rotation_euler[0] = math.pi / 2
    glass_bowl = cylinder("Tumbler", (-1.75, -.52, 1.48), .23, .47, glass, 48)
    glass_bowl.data.materials[0] = glass
    cylinder("WaxSeal", (.45, -.58, 1.28), .14, .035, burgundy, 32).rotation_euler[0] = math.pi / 2


def add_chandelier(brass, candle) -> None:
    cylinder("ChandelierStem", (0, .1, 4.82), .055, 1.35, brass, 24)
    ring = bpy.data.curves.new("ChandelierRing", "CURVE")
    ring.dimensions = "3D"
    ring.bevel_depth = .035
    ring.bevel_resolution = 3
    spline = ring.splines.new("POLY")
    points = 48
    spline.points.add(points - 1)
    for index in range(points):
        angle = index / points * math.tau
        spline.points[index].co = (math.cos(angle) * 1.45, math.sin(angle) * 1.45, 4.33, 1)
    spline.use_cyclic_u = True
    ring_obj = bpy.data.objects.new("ChandelierRing", ring)
    ring_obj.data.materials.append(brass)
    bpy.context.collection.objects.link(ring_obj)
    for index in range(8):
        angle = index / 8 * math.tau
        x, y = math.cos(angle) * 1.4, math.sin(angle) * 1.4 + .1
        cylinder(f"Candle{index}", (x, y, 4.62), .045, .48, candle, 20)
        point_light(f"Flame{index}", (x, y, 4.93), (1.0, .42, .12), 150, .28)


def add_city_silhouette(brass) -> None:
    for index, x in enumerate(range(-6, 7)):
        height = 1.1 + ((index * 7) % 5) * .28
        cube(f"DistantBuilding{index}", (x * .55, 4.62, 1.65 + height / 2), (.23, .06, height / 2), brass if index % 7 == 0 else None)


def setup_camera_and_render() -> None:
    camera_data = bpy.data.cameras.new("CinematicCamera")
    camera = bpy.data.objects.new("CinematicCamera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (7.9, -8.9, 5.4)
    target = Vector((0, .7, 1.55))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.lens = 48
    bpy.context.scene.camera = camera

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(REVIEW_DIR / "gambling_room_blender_wide_v01.png")
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world.color = (.004, .006, .008)
    area_light("WarmTableKey", (-2.4, -1.8, 4.4), (0.25, 0, -0.35), (1.0, .48, .19), 820, 3.2)
    area_light("CoolWindowFill", (0, 4.0, 3.2), (math.pi / 2, 0, math.pi), (.18, .34, .62), 1050, 3.8)
    area_light("CharacterRim", (2.2, 2.8, 3.5), (.8, 0, 2.6), (.35, .42, .55), 500, 2.0)
    bpy.ops.render.render(write_still=True)


def main() -> None:
    reset_scene()
    wood_tex = make_texture("walnut_wood", "wood")
    velvet_tex = make_texture("green_velvet", "velvet")
    paper_tex = make_texture("aged_paper", "paper")
    wall_tex = make_texture("charcoal_wall", "wall")

    walnut = material("Walnut", (.12, .055, .025, 1), .42, texture=wood_tex)
    velvet = material("BottleGreenVelvet", (.012, .09, .055, 1), .88, texture=velvet_tex)
    paper = material("AgedPaper", (.62, .5, .3, 1), .78, texture=paper_tex)
    plaster = material("CharcoalPlaster", (.04, .045, .042, 1), .84, texture=wall_tex)
    brass = material("AntiqueBrass", (.28, .16, .055, 1), .3, .78)
    leather = material("OxbloodLeather", (.105, .018, .023, 1), .58, .08)
    burgundy = material("BurgundyWax", (.24, .012, .024, 1), .46)
    candle = material("IvoryWax", (.58, .48, .33, 1), .72)
    glass = material("SmokedGlass", (.055, .085, .095, .32), .08, .08)
    glass.surface_render_method = "DITHERED"

    add_panelled_walls(walnut, plaster, brass)
    add_window_and_curtains(walnut, glass, velvet, brass)
    add_city_silhouette(brass)
    add_table(walnut, velvet, brass)
    add_chairs(leather, walnut, brass)
    add_cards_and_props(paper, burgundy, brass, glass)
    add_chandelier(brass, candle)
    setup_camera_and_render()

    blend_path = SOURCE_DIR / "gambling-room.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_DIR / "gambling-room.glb"),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    print(f"CREATED {blend_path}")
    print(f"EXPORTED {MODEL_DIR / 'gambling-room.glb'}")


if __name__ == "__main__":
    main()
