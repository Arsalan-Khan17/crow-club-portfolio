"""Measure and preview the candidate tools for the tavern table's tool roll.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/probe_tools.py -- <out.jpg>
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import kd_lib as kd  # noqa: E402

OUT = Path(sys.argv[sys.argv.index("--") + 1])
IDS = ["ornate_medieval_dagger", "fish_knife", "crowbar_01", "pliers", "flathead_screwdriver",
       "screwdriver", "screwdrivers_02", "rusted_hacksaw", "wooden_hammer_01", "cross_pein_hammer"]

kd.reset()
scene = bpy.context.scene
scene.render.engine = "CYCLES"
kd.use_gpu()
kd.world_hdri("warm_bar", 1.0)

x = 0.0
for asset in IDS:
    root = kd.import_ph(asset)
    bpy.context.view_layer.update()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in root.children_recursive:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            p = o.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    size = hi - lo
    print(f"KD {asset}: size x={size.x:.3f} y={size.y:.3f} z={size.z:.3f}  meshes={sum(1 for o in root.children_recursive if o.type == 'MESH')}")
    root.location = (x - (lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
    x += max(size.x, .12) + .08

kd.render_preview(OUT, cam_loc=(x / 2, -1.6, 1.4), look_at=(x / 2, 0, .05), lens=35, samples=32, res=(1600, 700))
