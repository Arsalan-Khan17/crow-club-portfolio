"""Print size, pivot and polycount of every downloaded Poly Haven model."""
import bpy
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
for folder in sorted((ROOT / "assets/source/polyhaven/models").iterdir()):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf = next(folder.glob("*.gltf"))
    bpy.ops.import_scene.gltf(filepath=str(gltf))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    tris = 0
    for o in meshes:
        for corner in o.bound_box:
            w = o.matrix_world @ Vector(corner)
            lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    size = hi - lo
    mats = sorted({m.name for o in meshes for m in o.data.materials if m})
    print(f"PROBE {folder.name:28s} size=({size.x:.2f},{size.y:.2f},{size.z:.2f}) min=({lo.x:.2f},{lo.y:.2f},{lo.z:.2f}) tris={tris} meshes={len(meshes)} mats={mats[:4]}")
