"""Shared helpers for the Ketterdam Blender builds (canal + Crow Club room).

Conventions
- Blender units are metres, Z up. The glTF exporter converts to Y up.
- Architectural meshes get world-space box-mapped UVs ("UVMap") scaled by
  the measured physical size of each Poly Haven texture, so texel density
  is physically consistent. A second UV layer ("Lightmap") is packed per
  bake group and receives a Cycles irradiance bake.
- Materials are plain Principled BSDF graphs the glTF exporter understands:
  base colour (optionally tinted), ARM -> roughness/metal, normal, AO.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
PH = ROOT / "assets" / "source" / "polyhaven"
MANIFEST = json.loads((PH / "manifest.json").read_text(encoding="utf-8"))
REVIEW = ROOT / "artifacts" / "visual-reviews"
SOURCE = ROOT / "assets" / "source"
BUILD = ROOT / "assets" / "build"
for d in (REVIEW, BUILD):
    d.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------------------------------- scene

def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    use_gpu()
    scene.view_settings.view_transform = "AgX"


def use_gpu() -> None:
    """Point Cycles at OptiX/CUDA. Device prefs live in user preferences, not
    the .blend, so this must run in every Blender session that renders/bakes."""
    scene = bpy.context.scene
    # No .blend1 backups: renaming over them intermittently fails on this machine.
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            if any(d.type == backend for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == backend
                scene.cycles.device = "GPU"
                print("KD cycles device", backend)
                break
        except TypeError:
            continue
    scene.view_settings.look = "AgX - Punchy" if "AgX - Punchy" in [i.name for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["look"].enum_items] else "None"


def collection(name: str) -> bpy.types.Collection:
    col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    return col


def link(obj: bpy.types.Object, col: bpy.types.Collection | None) -> bpy.types.Object:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    (col or bpy.context.scene.collection).objects.link(obj)
    return obj


# ----------------------------------------------------------------------- materials

_tex_cache: dict[str, bpy.types.Image] = {}


def _image(path: Path, colour: bool) -> bpy.types.Image:
    key = str(path)
    if key not in _tex_cache:
        img = bpy.data.images.load(key, check_existing=True)
        img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        _tex_cache[key] = img
    return _tex_cache[key]


def tex_size(tex_id: str) -> tuple[float, float]:
    dims = MANIFEST.get(tex_id, {}).get("dimensions_mm") or [2000, 2000]
    return dims[0] / 1000.0, dims[1] / 1000.0


def pbr(name: str, tex_id: str | None = None, *, tint=(1, 1, 1), roughness: float | None = None,
        rough_scale: float = 1.0, metallic: float = 0.0, normal_strength: float = 1.0,
        colour=(0.5, 0.5, 0.5), emission=None, emission_strength: float = 0.0,
        emission_image: Path | None = None, alpha: float = 1.0, use_diffuse: bool = True) -> bpy.types.Material:
    """Principled material from a Poly Haven texture set (or flat colour)."""
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.5 if roughness is None else roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    if tex_id:
        folder = PH / "textures" / tex_id
        res = MANIFEST[tex_id]["resolution"]
        diff = nodes.new("ShaderNodeTexImage")
        diff.image = _image(folder / f"{tex_id}_diff_{res}.jpg", True)
        diff.location = (-700, 300)
        if not use_diffuse:
            # Surface relief (normal/roughness/AO) only; colour comes from `colour`.
            # Used where the photo's hue is wrong, e.g. green felt from red velvet.
            nodes.remove(diff)
        elif tint != (1, 1, 1):
            mix = nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            col_a = next(i for i in mix.inputs if i.name == "A" and i.type == "RGBA")
            col_b = next(i for i in mix.inputs if i.name == "B" and i.type == "RGBA")
            col_b.default_value = (*tint, 1)
            links.new(diff.outputs["Color"], col_a)
            links.new(next(o for o in mix.outputs if o.type == "RGBA"), bsdf.inputs["Base Color"])
        else:
            links.new(diff.outputs["Color"], bsdf.inputs["Base Color"])
        arm_path = folder / f"{tex_id}_arm_{res}.jpg"
        if arm_path.exists() and roughness is None:
            arm = nodes.new("ShaderNodeTexImage")
            arm.image = _image(arm_path, False)
            arm.location = (-700, 0)
            sep = nodes.new("ShaderNodeSeparateColor")
            links.new(arm.outputs["Color"], sep.inputs["Color"])
            if rough_scale != 1.0:
                m = nodes.new("ShaderNodeMath")
                m.operation = "MULTIPLY"
                m.inputs[1].default_value = rough_scale
                links.new(sep.outputs["Green"], m.inputs[0])
                links.new(m.outputs[0], bsdf.inputs["Roughness"])
            else:
                links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
            # AO through the glTF output group so it is exported as occlusionTexture.
            gltf_out = nodes.new("ShaderNodeGroup")
            gltf_out.node_tree = _gltf_output_group()
            links.new(sep.outputs["Red"], gltf_out.inputs["Occlusion"])
        nor_path = folder / f"{tex_id}_nor_gl_{res}.jpg"
        if nor_path.exists():
            nor = nodes.new("ShaderNodeTexImage")
            nor.image = _image(nor_path, False)
            nor.location = (-700, -300)
            nm = nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_strength
            links.new(nor.outputs["Color"], nm.inputs["Color"])
            links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if emission_image is not None:
        em = nodes.new("ShaderNodeTexImage")
        em.image = _image(emission_image, True)
        em.location = (-700, -600)
        links.new(em.outputs["Color"], bsdf.inputs["Emission Color"])
        links.new(em.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.surface_render_method = "BLENDED"
    mat["kd_tex"] = tex_id or ""
    return mat


def _gltf_output_group() -> bpy.types.NodeTree:
    name = "glTF Material Output"
    group = bpy.data.node_groups.get(name)
    if group:
        return group
    group = bpy.data.node_groups.new(name, "ShaderNodeTree")
    sock = group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    sock.default_value = 1.0
    group.interface.new_socket("Thickness", in_out="INPUT", socket_type="NodeSocketFloat")
    return group


# --------------------------------------------------------------------- mesh build

def box(name: str, size, loc, mat=None, col=None, rot_z: float = 0.0, bevel: float = 0.0) -> bpy.types.Object:
    """Axis box of `size` (x,y,z) whose min corner is at loc (before rotation about loc)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0] + size[0] / 2, v.co.y * size[1] + size[1] / 2, v.co.z * size[2] + size[2] / 2))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler.z = rot_z
    if mat:
        mesh.materials.append(mat)
    link(obj, col)
    if bevel > 0:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def prism(name: str, outline_xz: list[tuple[float, float]], thickness: float, mat=None, col=None) -> bpy.types.Object:
    """Extrude a closed polygon drawn in the XZ plane along +Y by `thickness`."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    front = [bm.verts.new((x, 0, z)) for x, z in outline_xz]
    back = [bm.verts.new((x, thickness, z)) for x, z in outline_xz]
    n = len(outline_xz)
    bm.faces.new(front[::-1] if _area(outline_xz) > 0 else front)
    bm.faces.new(back if _area(outline_xz) > 0 else back[::-1])
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        mesh.materials.append(mat)
    link(obj, col)
    return obj


def _area(pts) -> float:
    return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) / 2


def cylinder(name: str, radius: float, depth: float, loc, mat=None, col=None, verts: int = 24, rot=(0, 0, 0)) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=radius, radius2=radius, depth=depth)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, depth / 2))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        mesh.materials.append(mat)
    link(obj, col)
    for p in mesh.polygons:
        p.use_smooth = len(p.vertices) == 4
    return obj


def lathe(name: str, profile_rz: list[tuple[float, float]], loc, mat=None, col=None, segments: int = 48) -> bpy.types.Object:
    """Revolve an (r, z) profile around Z."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for s in range(segments):
        a = 2 * math.pi * s / segments
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profile_rz])
    for s in range(segments):
        a, b = rings[s], rings[(s + 1) % segments]
        for i in range(len(profile_rz) - 1):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    if mat:
        mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    link(obj, col)
    return obj


def boolean_cut(target: bpy.types.Object, cutters: list[bpy.types.Object]) -> None:
    if not cutters:
        return
    cutter = join(cutters, target.name + "_cutter")
    before = len(target.data.polygons)
    original = target.data.copy()
    for solver in ("EXACT", "MANIFOLD", "FLOAT"):
        mod = target.modifiers.new("cut", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        try:
            mod.solver = solver
        except TypeError:
            target.modifiers.remove(mod)
            continue
        mod.object = cutter
        apply_modifiers(target)
        # A successful cut always adds faces (window reveals); no change = silent failure.
        if len(target.data.polygons) > before:
            if solver != "EXACT":
                print(f"KD boolean {target.name}: EXACT failed, {solver} ok")
            break
        print(f"KD boolean {target.name}: {solver} produced no cut")
        target.data = original.copy()
    else:
        print(f"KD boolean FAILED {target.name}")
    bpy.data.meshes.remove(original)
    bpy.data.objects.remove(cutter, do_unlink=True)


def apply_modifiers(obj: bpy.types.Object) -> None:
    if not obj.modifiers:
        return
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    mesh = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)


def join(objs: list[bpy.types.Object], name: str) -> bpy.types.Object:
    objs = [o for o in objs if o and o.type == "MESH"]
    for o in objs:
        apply_modifiers(o)
    ctx = bpy.context
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    ctx.view_layer.objects.active = objs[0]
    with ctx.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def bake_transform(obj: bpy.types.Object) -> None:
    obj.data.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)


# ------------------------------------------------------------------------- UVs

def box_uv(obj: bpy.types.Object, default_size: float = 2.0, jitter: bool = True) -> None:
    """World-space box mapping. Each face is projected on its dominant axis and
    scaled by the physical size of the texture assigned to its material."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers[0].active = True
    mesh.uv_layers[0].active_render = True
    uv = mesh.uv_layers[0].data
    mw = obj.matrix_world
    nmat = mw.to_3x3().inverted().transposed()
    sizes = []
    offsets = []
    rng = random.Random(hash(obj.name) & 0xFFFF)
    for m in mesh.materials:
        tid = m.get("kd_tex", "") if m else ""
        sizes.append(tex_size(tid) if tid else (default_size, default_size))
        offsets.append((rng.random(), rng.random()) if jitter else (0, 0))
    for poly in mesh.polygons:
        n = (nmat @ poly.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        sx, sy = sizes[poly.material_index] if sizes else (default_size, default_size)
        ox, oy = offsets[poly.material_index] if offsets else (0, 0)
        for li in poly.loop_indices:
            co = mw @ mesh.vertices[mesh.loops[li].vertex_index].co
            if ax == 0:
                u, v = (co.y if n.x < 0 else -co.y), co.z
            elif ax == 1:
                u, v = (-co.x if n.y < 0 else co.x), co.z
            else:
                u, v = co.x, co.y
            uv[li].uv = (u / sx + ox, v / sy + oy)


def add_lightmap_uv(obj: bpy.types.Object, margin: float = 0.004) -> None:
    mesh = obj.data
    while len(mesh.uv_layers) < 1:
        mesh.uv_layers.new(name="UVMap")
    lm = mesh.uv_layers.get("Lightmap") or mesh.uv_layers.new(name="Lightmap")
    mesh.uv_layers.active = lm
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh.uv_layers[0].active_render = True


# -------------------------------------------------------------------- poly haven

def import_ph(asset_id: str, col=None, loc=(0, 0, 0), rot_z: float = 0.0, scale: float = 1.0,
              name: str | None = None, decimate: float | None = None) -> bpy.types.Object:
    """Import a Poly Haven glTF model under a single empty and return the empty."""
    folder = PH / "models" / asset_id
    gltf = next(folder.glob("*.gltf"))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(gltf))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(name or asset_id, None)
    link(root, col)
    for o in new:
        link(o, col)
        if o.parent is None:
            o.parent = root
        if decimate and o.type == "MESH":
            mod = o.modifiers.new("dec", "DECIMATE")
            mod.ratio = decimate
            apply_modifiers(o)
    root.location = loc
    root.rotation_euler.z = rot_z
    root.scale = (scale,) * 3
    root["kd_asset"] = asset_id
    return root


def instance_of(root: bpy.types.Object, col=None, loc=(0, 0, 0), rot_z: float = 0.0, name: str | None = None) -> bpy.types.Object:
    """Linked duplicate (shares mesh data -> one glTF mesh, many nodes)."""
    new_root = bpy.data.objects.new(name or root.name, None)
    link(new_root, col)
    for child in root.children:
        c = child.copy()
        link(c, col)
        c.parent = new_root
    new_root.location = loc
    new_root.rotation_euler.z = rot_z
    new_root.scale = root.scale
    return new_root


# --------------------------------------------------------------------- lighting

def point(name: str, loc, watts: float, colour=(1.0, 0.72, 0.42), radius: float = 0.05, col=None) -> bpy.types.Object:
    data = bpy.data.lights.new(name, "POINT")
    data.energy = watts
    data.color = colour
    data.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    return link(obj, col)


def area(name: str, loc, size, watts: float, colour=(1.0, 0.72, 0.42), rot=(0, 0, 0), col=None, spread: float = math.pi):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = watts
    data.color = colour
    data.shape = "RECTANGLE"
    data.size, data.size_y = size
    data.spread = spread
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, col)


def world_hdri(hdri_id: str, strength: float, rotation: float = 0.0) -> None:
    world = bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(next((PH / "hdris" / hdri_id).glob("*.hdr"))))
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[2] = rotation
    coord = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


# ---------------------------------------------------------------------- baking

def bake_lightmap(obj: bpy.types.Object, out: Path, size: int, samples: int = 256) -> Path:
    """Cycles irradiance bake (direct+indirect diffuse, no albedo) into the
    object's "Lightmap" UV layer. Writes a linear EXR."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    bake = scene.render.bake
    bake.use_pass_direct = True
    bake.use_pass_indirect = True
    bake.use_pass_color = False
    bake.margin = 6
    bake.margin_type = "EXTEND"
    img = bpy.data.images.new(out.stem, size, size, float_buffer=True, alpha=False)
    mesh = obj.data
    mesh.uv_layers.active = mesh.uv_layers["Lightmap"]
    added = []
    for mat in mesh.materials:
        if mat is None:
            continue
        n = mat.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = img
        n.name = "kd_bake_target"
        mat.node_tree.nodes.active = n
        added.append((mat, n))
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True, margin=6)
    for mat, n in added:
        mat.node_tree.nodes.remove(n)
    img.filepath_raw = str(out)
    img.file_format = "OPEN_EXR"
    img.save()
    mesh.uv_layers.active = mesh.uv_layers[0]
    return out


# ---------------------------------------------------------------------- export

def export_glb(path: Path, objects: list[bpy.types.Object] | None = None) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    if objects:
        for o in objects:
            o.select_set(True)
            for c in o.children_recursive:
                c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=bool(objects),
        export_apply=True, export_texcoords=True, export_normals=True,
        export_materials="EXPORT", export_image_format="AUTO", export_lights=False,
        export_cameras=False, export_extras=True, export_yup=True,
    )


def render_preview(path: Path, cam_loc, look_at, lens: float = 28, samples: int = 64, res=(1280, 800)) -> None:
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.get("PreviewCam") or bpy.data.cameras.new("PreviewCam")
    cam_data.lens = lens
    cam = bpy.data.objects.get("PreviewCam") or bpy.data.objects.new("PreviewCam", cam_data)
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    cam.location = cam_loc
    direction = Vector(look_at) - Vector(cam_loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.filepath = str(path)
    scene.render.image_settings.file_format = "JPEG"
    bpy.ops.render.render(write_still=True)


def save_blend(path: Path) -> None:
    """Save via a temp file and a retried rename: on this machine something
    (indexer/AV) briefly locks freshly written .blend files, which made
    Blender's in-place save fail with "file saved with @"."""
    import os
    import time
    path = Path(path)
    tmp = path.with_name(path.stem + ".saving.blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(tmp), copy=True)
    for attempt in range(20):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            time.sleep(.5 * (attempt + 1))
    raise RuntimeError(f"could not replace {path}")
