"""Black-on-transparent crow silhouettes (from crow.blend) used as poster art.

blender --background assets/source/crow.blend --python-exit-code 1 --python tools/blender/render_crow_silhouette.py
  -> assets/build/tex/crow_silhouette_fly.png, crow_silhouette_side.png
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "FLAT"
scene.display.shading.color_type = "SINGLE"
scene.display.shading.single_color = (0, 0, 0)
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
arm = bpy.data.objects["Crow"]
arm.animation_data_create()

cam_data = bpy.data.cameras.new("SilCam")
cam_data.type = "ORTHO"
cam = bpy.data.objects.new("SilCam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def shot(path: Path, action: str, frame: int, loc, ortho: float) -> None:
    arm.animation_data.action = bpy.data.actions[action]
    scene.frame_set(frame)
    cam.location = loc
    cam.rotation_euler = (Vector((0, 0, .05)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam_data.ortho_scale = ortho
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


shot(kd.BUILD / "tex" / "crow_silhouette_fly.png", "fly", 4, (0, -.25, 3), 1.3)
shot(kd.BUILD / "tex" / "crow_silhouette_side.png", "stand", 0, (3, 0, .05), .75)
print("KD silhouettes done", math.pi)
