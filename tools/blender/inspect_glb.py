import bpy
import os
from mathutils import Vector

source = os.environ.get("INSPECT_GLB")
if not source:
    raise RuntimeError("INSPECT_GLB is required")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

print(f"GLB_INSPECT source={source}")
for obj in bpy.context.scene.objects:
    if obj.type not in {"MESH", "ARMATURE"}:
        continue
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    min_corner = Vector((min(v.x for v in corners), min(v.y for v in corners), min(v.z for v in corners)))
    max_corner = Vector((max(v.x for v in corners), max(v.y for v in corners), max(v.z for v in corners)))
    print(
        f"GLB_OBJECT name={obj.name} type={obj.type} "
        f"location={tuple(round(v, 3) for v in obj.location)} "
        f"min={tuple(round(v, 3) for v in min_corner)} "
        f"max={tuple(round(v, 3) for v in max_corner)} "
        f"materials={[slot.material.name if slot.material else None for slot in obj.material_slots]}"
    )
    if obj.name == "OriginalStrategist" and obj.type == "MESH":
        for group_name in ("head", "neck_01", "clavicle_l", "hand_l"):
            group = obj.vertex_groups.get(group_name)
            if not group:
                continue
            points = []
            for vertex in obj.data.vertices:
                if any(item.group == group.index and item.weight > .15 for item in vertex.groups):
                    points.append(obj.matrix_world @ vertex.co)
            if points:
                print(
                    f"GLB_GROUP name={group_name} "
                    f"min={(round(min(v.x for v in points), 3), round(min(v.y for v in points), 3), round(min(v.z for v in points), 3))} "
                    f"max={(round(max(v.x for v in points), 3), round(max(v.y for v in points), 3), round(max(v.z for v in points), 3))}"
                )
    if obj.type == "ARMATURE":
        print(f"GLB_BONES armature={obj.name} names={[bone.name for bone in obj.data.bones]}")
    if obj.type == "MESH" and obj.data.shape_keys:
        print(f"GLB_MORPHS object={obj.name} names={[key.name for key in obj.data.shape_keys.key_blocks]}")
