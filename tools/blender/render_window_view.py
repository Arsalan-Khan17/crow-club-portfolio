"""Render the view out of the Crow Club's private-room window, down the canal.

blender --background assets/source/ketterdam-canal.blend --python tools/blender/render_window_view.py

The room (build_room.py) shows this image on an emissive card behind its
window, so the room looks out on the same street the visitor just flew down.
The camera sits just behind the club's second-floor window (x=0, z~10.1).
"""
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

kd.use_gpu()
# Hide the club block so the camera can sit "inside" the window opening.
for name in ("Block_club",):
    obj = bpy.data.objects.get(name)
    if obj:
        obj.hide_render = True
out = kd.BUILD / "tex" / "window_view.jpg"
kd.render_preview(out, (0, 80.6, 10.1), (0, 30, 5.2), lens=22, samples=160, res=(1600, 1000))
print("KD window view ->", out)
