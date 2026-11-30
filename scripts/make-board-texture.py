"""The notice board's wall for /brief: Poly Haven's old_wood_floor (CC0), its planks
turned to run up the wall, relief and crevices baked in from its normal and AO maps,
darkened and warmed to the room's smoke. -> public/textures/board_planks.webp (tiles).

    python scripts/make-board-texture.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "source" / "polyhaven" / "textures" / "old_wood_floor"
load = lambda name: np.asarray(Image.open(SRC / f"old_wood_floor_{name}_2k.jpg").convert("RGB"), dtype=np.float32) / 255
diff, ao, nor = load("diff"), load("ao")[..., :1], load("nor_gl")
# Light raking down from the lamp above (the board is lit from the top): relief from the normals.
n = nor * 2 - 1
light = np.array([0.0, .55, .83]); light /= np.linalg.norm(light)
shade = np.clip((n @ light), 0, 1)[..., None]
lum = diff.mean(axis=2, keepdims=True)
# Smoke-dark and warm: mostly the wood's own variation, pushed down; crevices near black.
colour = (lum ** 1.15) * np.array([.62, .42, .27]) * .9 + diff * .12
colour *= (.35 + .9 * shade) * (ao ** 1.6)
colour = np.clip(colour * .85, 0, 1)
img = Image.fromarray((colour * 255).astype(np.uint8)).rotate(90, expand=True).resize((1024, 1024), Image.LANCZOS)
out = ROOT / "public" / "textures" / "board_planks.webp"
img.save(out, "WEBP", quality=82, method=6)
print(out, out.stat().st_size // 1024, "KB")
