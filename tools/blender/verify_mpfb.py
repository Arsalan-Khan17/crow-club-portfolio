"""Verify the vendored MPFB source in Blender background mode.

This creates one CC0 MakeHuman basemesh and a game-engine rig, then saves a
small verification blend. It deliberately avoids network access and UI state.
"""

from pathlib import Path
import importlib
import sys
import bpy

PROJECT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)

human_service_module = next(
    (name for name in sys.modules if name.endswith("mpfb.services.humanservice")),
    None,
)
if human_service_module is None:
    raise RuntimeError("MPFB extension is not enabled in this Blender user resource directory")
HumanService = getattr(importlib.import_module(human_service_module), "HumanService")
target_service_module = next(name for name in sys.modules if name.endswith("mpfb.services.targetservice"))
TargetService = getattr(importlib.import_module(target_service_module), "TargetService")

macro = TargetService.get_default_macro_info_dict()
macro.update({"gender": 0.05, "age": 0.48, "muscle": 0.58, "weight": 0.42})
macro["race"].update({"caucasian": 0.25, "african": 0.05, "asian": 0.70})

human = HumanService.create_human(
    mask_helpers=True,
    detailed_helpers=True,
    extra_vertex_groups=True,
    feet_on_ground=True,
    scale=0.1,
    macro_detail_dict=macro,
)
human.name = "Strategist_Basemesh_Verification"
HumanService.add_builtin_rig(human, "game_engine")

output = PROJECT / "artifacts" / "visual-reviews" / "mpfb-verification.blend"
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(output))
print(f"MPFB verification succeeded: {output}")
