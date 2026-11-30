"""Dump light positions (three.js coords) from a built scene for runtime halos.

blender --background assets/source/<scene>.blend --python tools/blender/export_markers.py -- --out public/models/<scene>-markers.json
"""
import json
import sys
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
out = Path(args[args.index("--out") + 1])
lights = []
for o in bpy.data.objects:
    if o.type != "LIGHT" or o.data.type not in {"POINT", "AREA"}:
        continue
    x, y, z = o.matrix_world.translation
    lights.append({
        "name": o.name, "p": [round(x, 3), round(z, 3), round(-y, 3)],
        "watts": round(o.data.energy, 2), "color": [round(c, 3) for c in o.data.color],
    })
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"lights": lights}, indent=1))
print("KD markers", len(lights), "->", out)
