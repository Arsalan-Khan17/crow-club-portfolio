"""Bake lightmaps for a built scene and export the web GLB.

blender --background assets/source/<scene>.blend --python tools/blender/bake_export.py -- \
        --scene canal --samples 256 [--skip-bake]

Per bake group ("Block_*", "Ground", ...):
  1. drop faces nobody can see (undersides, rear walls) to save lightmap space
  2. pack a "Lightmap" UV layer (TEXCOORD_1 in glTF)
  3. bake Cycles diffuse irradiance (direct + indirect, no albedo)
  4. encode HDR irradiance E into 8 bits as  y = sqrt(E / (E + 1))
     The runtime decodes  t = y^2 ;  E = t / (1 - t)
Writes public/lightmaps/<scene>/<object>.png (converted to WebP afterwards)
and public/models/<scene>.glb.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SCENE = ARGS[ARGS.index("--scene") + 1]
SAMPLES = int(ARGS[ARGS.index("--samples") + 1]) if "--samples" in ARGS else 256
SKIP_BAKE = "--skip-bake" in ARGS

CONFIG = {
    "canal": {
        "groups": {"Block_canal_w": 4096, "Block_canal_e": 4096, "Block_harbour": 4096,
                   "Block_front": 2048, "Block_club": 2048, "Ground": 4096, "Skyline": 512},
        # Direction each block faces the viewer from; faces pointing the other way are culled.
        "cull": {"Block_canal_w": (-1, 0, 0), "Block_canal_e": (1, 0, 0), "Block_front": (0, 1, 0),
                 "Block_club": (0, 1, 0)},
    },
    "room": {
        "groups": {"Room_Shell": 4096, "Room_Decor": 2048},  # table + props stay real-time for live card/chip shadows
        "cull": {},
    },
}[SCENE]

OUT_LM = kd.ROOT / "public" / "lightmaps" / SCENE
OUT_LM.mkdir(parents=True, exist_ok=True)
EXR_DIR = kd.BUILD / "lightmaps" / SCENE
EXR_DIR.mkdir(parents=True, exist_ok=True)


def cull_hidden(obj, away) -> int:
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    away = Vector(away) if away else None
    dead = [f for f in bm.faces if f.normal.z < -.95 or (away is not None and f.normal.dot(away) > .95)]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    return len(dead)


def encode(exr_path: Path, png_path: Path) -> dict:
    img = bpy.data.images.load(str(exr_path))
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(-1, 4)[:, :3].clip(0, None)
    stats = {"p50": float(np.percentile(rgb, 50)), "p99": float(np.percentile(rgb, 99)), "max": float(rgb.max())}
    enc = np.sqrt(rgb / (rgb + 1.0))
    out = np.ones((w * h, 4), dtype=np.float32)
    out[:, :3] = enc
    png = bpy.data.images.new(png_path.stem, w, h, alpha=False, float_buffer=False)
    png.colorspace_settings.name = "Non-Color"
    png.pixels.foreach_set(out.ravel())
    png.filepath_raw = str(png_path)
    png.file_format = "PNG"
    png.save()
    return stats


kd.use_gpu()
import time  # noqa: E402

report = {}
for name, size in CONFIG["groups"].items():
    obj = bpy.data.objects.get(name)
    if obj is None:
        print("KD missing", name)
        continue
    t0 = time.time()
    removed = cull_hidden(obj, CONFIG["cull"].get(name))
    kd.add_lightmap_uv(obj, margin=2.0 / size * 2)
    print(f"KD uv {name} {len(obj.data.polygons)} faces in {time.time() - t0:.0f}s", flush=True)
    exr = EXR_DIR / f"{name}.exr"
    if not SKIP_BAKE:
        t0 = time.time()
        kd.bake_lightmap(obj, exr, size, SAMPLES)
        print(f"KD baked {name} {size}px in {time.time() - t0:.0f}s (culled {removed} faces)", flush=True)
    if exr.exists():
        report[name] = encode(exr, OUT_LM / f"{name}.png")
        print("KD lightmap stats", name, report[name])

(EXR_DIR / "stats.json").write_text(json.dumps(report, indent=2))

# Lights are baked; strip them (and preview cameras) from the export.
for o in list(bpy.data.objects):
    if o.type in {"LIGHT", "CAMERA"}:
        bpy.data.objects.remove(o, do_unlink=True)
kd.save_blend(kd.SOURCE / f"{SCENE}-baked.blend")
kd.export_glb(kd.BUILD / f"{SCENE}-raw.glb")
print("KD exported", kd.BUILD / f"{SCENE}-raw.glb")
