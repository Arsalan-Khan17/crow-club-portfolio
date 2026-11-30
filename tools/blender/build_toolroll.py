"""The thief's tool roll for the tavern table (/table): a worn leather roll,
unrolled, eight tools in its pockets, one per skill.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_toolroll.py -- [--preview]

Writes assets/build/toolroll-raw.glb (web copy: node scripts/build-web-assets.mjs toolroll) (the roll, and an empty Tool_i per tool whose
origin is the tool's handle end, so the page can lift it) and
src/data/toolroll.json (each tool's place, for the page's framing and tags).

Blender frame: x across the roll, y away from the viewer (the roll's far
edge at +y), z up; the table is z = 0. glTF turns +y into three.js -z.

Tools: Poly Haven CC0 models (ornate_medieval_dagger, fish_knife, crowbar_01,
flathead_screwdriver, cross_pein_hammer) and three modelled here: a stiletto,
a skeleton key and a bundle of lockpicks. Leather: Poly Haven brown_leather,
worked into a worn albedo below.
"""
from __future__ import annotations

import json
import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, str(Path(__file__).parent))
import kd_lib as kd  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
ROOT = kd.ROOT
OUT_GLB = ROOT / "assets" / "build" / "toolroll-raw.glb"  # then: node scripts/build-web-assets.mjs toolroll
OUT_JSON = ROOT / "src" / "data" / "toolroll.json"
WORK = ROOT / "assets" / "source" / "toolroll"
WORK.mkdir(parents=True, exist_ok=True)
RNG = random.Random(1867)

# The roll: .86 m across, .48 m deep. Pockets run across its far part; along the near edge,
# under each tool, a sewn flap over a hidden pocket (FLAP_*).
W = .86
X0, X1, Y0, Y1 = -W / 2, W / 2, -.26, .22
D = Y1 - Y0
POCKET_Y0, POCKET_Y1 = .085, .205      # pocket mouth (near) .. sewn edge (far)
TIP_Y = .19                             # every tool's tip, inside its pocket
BASE_T = .0035                          # leather thickness

# The tools, left to right: (key, slot width, length, blade/shaft thickness under the pocket).
TOOLS = [
    ("dagger", .125, .35, .007),
    ("stiletto", .085, .30, .007),
    ("fish_knife", .075, .216, .005),
    ("lockpicks", .085, .16, .004),
    ("crowbar", .12, .344, .012),         # its claw curves aside: a wider slot keeps it off the seam
    ("skeleton_key", .085, .16, .005),
    ("screwdriver", .08, .261, .006),
    ("hammer", .115, .30, .02),
]
MARGIN = (W - sum(t[1] for t in TOOLS)) / 2
SLOT_X = []
_x = X0 + MARGIN
for _, width, _, _ in TOOLS:
    SLOT_X.append(_x + width / 2)
    _x += width
SLOT_EDGES = [X0 + MARGIN + sum(t[1] for t in TOOLS[:k]) for k in range(len(TOOLS) + 1)]

# Under each tool, a flap of paler patch leather, sewn along its top edge (the hinge) and
# studded shut, its skill's mark burned into it; under it, a hidden pocket (the page tucks
# the skill's description into it). Its bottom edge curves: FLAP_LIP of its height shorter
# at the sides.
FLAP_W, FLAP_H, FLAP_LIP = .064, .074, .07
FLAP_TOP = Y0 + .016 + FLAP_H           # the hinge, just under the tools' handles
FLAP_T = .0016                          # its thickness: one layer of hide, skived
FLAP_CORNER = .007                      # its cut corners, rounded
# The hidden pocket's front: a strip of leather sewn on three sides over the bottom of the
# pocket, its mouth open at the top; the cloth tucks in behind it.
PANEL_H, PANEL_T = .012, .0016      # low: the cloth above it is what the page reads


def flap_bottom(x):
    """The flap's free edge, in its own coordinates (x across it, y down from the hinge): a
    shallow curve, the corners rounded off."""
    ax = np.abs(x)
    y = -FLAP_H * (1 - FLAP_LIP * (2 * ax / FLAP_W) ** 2)
    over = np.clip(ax - (FLAP_W / 2 - FLAP_CORNER), 0, FLAP_CORNER)
    return y + (FLAP_CORNER - np.sqrt(np.maximum(FLAP_CORNER ** 2 - over ** 2, 0)))


# The Crow Club's mark, burned in: (centre x, centre y, width), head to the far edge, in the
# clear leather under the lockpicks; the tied roll carries the brass badge (crow_badge).
BRAND = (-.0575, -.08, .075)
BRAND_OUTER = None
# Old damage, mended: a knife gash sewn shut with cross stitches, under the key.
GASH = ((.112, -.125), (.188, -.098))
PATCH = None

kd.reset()
scene = bpy.context.scene
col = kd.collection("ToolRoll")


# ------------------------------------------------------------------ the leather

_MASKS: dict[str, np.ndarray] = {}
# Each pocket's maker's mark (scripts/make-tool-marks.mjs): the skill's icon, name and
# discipline, burned into the pocket's face; centred on the pocket, this wide at most.
MARK_W = .046                           # each flap's mark, this wide


_SCANS: dict[str, np.ndarray] = {}


def leather_scan(kind: str) -> np.ndarray:
    """The Poly Haven leather scan (4k: 10 px/mm over its 40 cm tile): 'diff' or 'nor_gl'."""
    if kind not in _SCANS:
        res = kd.MANIFEST["brown_leather"]["resolution"]
        img = kd._image(kd.PH / "textures" / "brown_leather" / f"brown_leather_{kind}_{res}.jpg", kind == "diff")
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        _SCANS[kind] = px.reshape(h, w, 4)[:, :, :3].copy()
    return _SCANS[kind]


def save_data_image(name: str, array: np.ndarray, path: Path) -> Path:
    """Save a non-colour map (normal, roughness) as it is: no display transform."""
    h, w = array.shape[:2]
    out = np.ones((h, w, 4), dtype=np.float32)
    out[:, :, :3] = np.clip(array if array.ndim == 3 else array[:, :, None], 0, 1)
    image = bpy.data.images.new(name, w, h, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(out.ravel())
    image.filepath_raw = str(path)
    image.file_format = "JPEG"
    image.save()
    return path


def normal_from(scan_normal: np.ndarray, height: np.ndarray, px_w: float, px_h: float) -> np.ndarray:
    """The scan's normals with a height field pressed in (metres): its slopes tilt them."""
    n = scan_normal * 2 - 1
    gy, gx = np.gradient(height, px_h, px_w)
    n[:, :, 0] -= gx
    n[:, :, 1] -= gy
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * .5 + .5


def load_mask(path: Path) -> np.ndarray:
    """A white-on-black PNG as a 0..1 array, rows bottom (0) to top."""
    key = str(path)
    if key not in _MASKS:
        img = bpy.data.images.load(key)
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        _MASKS[key] = px.reshape(h, w, 4)[:, :, 0].copy()
        bpy.data.images.remove(img)
    return _MASKS[key]


def mask_at(X, Y, m: np.ndarray, cx: float, cy: float, bw: float) -> np.ndarray:
    """Sample mask m laid bw wide centred at (cx, cy), its top toward +y, at roll coordinates."""
    h, w = m.shape
    bh = bw * h / w
    X, Y = np.asarray(X, dtype=np.float32), np.asarray(Y, dtype=np.float32)
    col = (X - (cx - bw / 2)) / bw * (w - 1)
    row = (Y - (cy - bh / 2)) / bh * (h - 1)
    inside = (col >= 0) & (col <= w - 1) & (row >= 0) & (row <= h - 1)
    out = np.zeros(np.shape(X), dtype=np.float32)
    out[inside] = m[row[inside].astype(int), col[inside].astype(int)]
    return out


def crow_mask() -> np.ndarray:
    """The site's crow (public/crow-mask.svg, rasterised to crow_mask.png): rows run tail (0) to head.
    assets/source is not committed; make the mask with:
      node -e "require('sharp')('public/crow-mask.svg',{density:300}).resize(1150,600).ensureAlpha()
        .extractChannel('alpha').png().toFile('assets/source/toolroll/crow_mask.png')"
    """
    return load_mask(WORK / "crow_mask.png")


def brand_mask(X, Y, brand) -> np.ndarray:
    """1 inside the crow, 0 outside, for arrays (or scalars) of roll coordinates."""
    cx, cy, bw = brand
    return mask_at(X, Y, crow_mask(), cx, cy, bw)


def brand_oval(X, Y, brand):
    """The brand iron's face: an oval round the crow (1 at its rim, below 1 inside)."""
    cx, cy, bw = brand
    return np.sqrt(((np.asarray(X) - cx) / (bw * .56)) ** 2 + ((np.asarray(Y) - cy) / (bw * .335)) ** 2)


def gash_distance(X, Y):
    """Distance from the mended gash's line (and how far along it, 0..1)."""
    (ax, ay), (bx, by) = GASH
    dx, dy = bx - ax, by - ay
    length2 = dx * dx + dy * dy
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / length2, 0, 1)
    return np.hypot(X - (ax + t * dx), Y - (ay + t * dy)), t


def in_patch(x, y) -> float:
    if PATCH is None:
        return 0.0
    x0, x1, y0, y1 = PATCH
    return float(x0 < x < x1 and y0 < y < y1)


def box_blur(a: np.ndarray, r: int) -> np.ndarray:
    """A separable box blur (twice over, near enough Gaussian) for the brand's scorch."""
    for _ in range(2):
        for axis in (0, 1):
            pad = [(r + 1, r) if k == axis else (0, 0) for k in (0, 1)]
            c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
            n = c.shape[axis]
            a = (np.take(c, range(2 * r + 1, n), axis=axis) - np.take(c, range(0, n - 2 * r - 1), axis=axis)) / (2 * r + 1)
    return a

def leather_albedo(path: Path, size=(2048, 1024), outer: bool = False) -> Path:
    """A thief's roll, years on the road (UV 0..1 over its .86 x .44 m): the
    Poly Haven scan tiled at true scale, oil-dark and mottled, grime worked
    into it, burnished where hands go, knife scratches, water rings and a
    scorch, smoke-black edges, the Crow Club's mark burned in, and stitch
    holes where the thread runs. The inside (outer=False) has the pocket
    band, its seams, the mended gash and the patch; the outside of the roll
    (outer=True, seen rolled up) has the mark on top and the border only."""
    leather = leather_scan("diff")
    sh, sw = leather.shape[:2]
    tw, th = kd.tex_size("brown_leather")
    w, h = size
    u = (np.arange(w) + .5) / w
    v = (np.arange(h) + .5) / h
    xs = X0 + u * W                       # metres across
    ys = Y0 + v * D                       # metres deep (image row 0 = near edge, v up)
    X, Y = np.meshgrid(xs, ys)
    tx = ((X / tw) % 1 * (sw - 1)).astype(int)
    ty = ((Y / th) % 1 * (sh - 1)).astype(int)
    img = leather[ty, tx] * np.array([.58, .415, .29], dtype=np.float32)
    img = img * .8 + img.mean(axis=2, keepdims=True) * .2   # oiled leather loses its colour

    def smooth_noise(cells_x, cells_y, seed):
        rng = np.random.default_rng(seed)
        grid = rng.random((cells_y + 2, cells_x + 2)).astype(np.float32)
        gx = u * cells_x
        gy = v * cells_y
        ix, iy = gx.astype(int), gy.astype(int)
        fx, fy = (gx - ix)[None, :], (gy - iy)[:, None]
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a = grid[iy][:, ix]; b = grid[iy][:, ix + 1]; c = grid[iy + 1][:, ix]; d = grid[iy + 1][:, ix + 1]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

    seed = 10 if outer else 0
    mottle = .74 + .36 * smooth_noise(9, 5, 1 + seed) + .18 * (smooth_noise(40, 20, 2 + seed) - .5)
    img *= mottle[:, :, None]
    # Grime and lamp oil worked into it, in blotches.
    grime = np.clip(smooth_noise(14, 7, 5 + seed) - .42, 0, 1) * 1.3 + np.clip(smooth_noise(30, 15, 6 + seed) - .6, 0, 1)
    img *= (1 - .36 * np.clip(grime, 0, 1))[:, :, None]
    # Burnished where hands have worked it, and a few lighter scuffs.
    burnish = np.clip(smooth_noise(6, 3, 3 + seed) - .55, 0, 1) * .7
    img *= (1 + burnish)[:, :, None]
    # Knife scratches: fine cuts through the finish, showing the paler flesh beneath.
    flesh = np.array([.36, .27, .19], dtype=np.float32)
    for _ in range(150):
        cx, cy = RNG.uniform(X0, X1), RNG.uniform(Y0, Y1)
        ang, length = RNG.uniform(0, math.pi), RNG.uniform(.006, .045)
        x0, x1 = max(int((cx - length - X0) / W * w) - 4, 0), min(int((cx + length - X0) / W * w) + 4, w)
        y0, y1 = max(int((cy - length - Y0) / D * h) - 4, 0), min(int((cy + length - Y0) / D * h) + 4, h)
        if x1 <= x0 or y1 <= y0:
            continue
        dx, dy = X[y0:y1, x0:x1] - cx, Y[y0:y1, x0:x1] - cy
        along = dx * math.cos(ang) + dy * math.sin(ang)
        across = -dx * math.sin(ang) + dy * math.cos(ang)
        cut = np.exp(-(across / RNG.uniform(.00025, .0006)) ** 2) * (np.abs(along) < length) * (1 - np.clip(np.abs(along) / length, 0, 1) ** 4)
        cut *= RNG.uniform(.35, .8)
        window = img[y0:y1, x0:x1]
        img[y0:y1, x0:x1] = window * (1 - cut[:, :, None]) + flesh * cut[:, :, None]
    # Water rings (a tankard set on it) and a scorch from a candle.
    for k in range(3):
        cx, cy, rr = RNG.uniform(X0 + .08, X1 - .08), RNG.uniform(Y0 + .05, Y1 - .05), RNG.uniform(.028, .042)
        r = np.hypot(X - cx, Y - cy)
        ring = np.exp(-((r - rr) / .0016) ** 2) * (.6 + .4 * smooth_noise(50, 25, 9 + k + seed))
        img *= (1 - .3 * ring)[:, :, None]
    sx, sy = (X0 + .07, Y1 - .05) if outer else (X0 + .05, Y0 + .035)
    scorch = np.exp(-(np.hypot(X - sx, (Y - sy) * 1.4) / .03) ** 2) * (.7 + .3 * smooth_noise(60, 30, 11))
    img *= (1 - .7 * scorch)[:, :, None]
    for _ in range(46):
        cx, cy = RNG.uniform(X0, X1), RNG.uniform(Y0, Y1)
        ang, length = RNG.uniform(0, math.pi), RNG.uniform(.01, .05)
        dx, dy = X - cx, Y - cy
        along = dx * math.cos(ang) + dy * math.sin(ang)
        across = -dx * math.sin(ang) + dy * math.cos(ang)
        streak = np.exp(-(across / .0012) ** 2) * (np.abs(along) < length)
        img *= (1 + .35 * streak)[:, :, None]
    # Smoke-dark, oil-dark edges.
    edge = np.minimum.reduce([X - X0, X1 - X, Y - Y0, Y1 - Y])
    img *= (1 - .62 * np.exp(-edge / .016))[:, :, None]
    if not outer:
        # The pocket band: a shade darker, its seams and mouth in shadow.
        in_band = (Y > POCKET_Y0) & (Y < POCKET_Y1)
        img[in_band] *= .84
        shade = np.ones_like(X)
        for ex in SLOT_EDGES[1:-1]:
            shade *= 1 - .45 * np.exp(-((X - ex) / .002) ** 2) * in_band
        shade *= 1 - .55 * np.exp(-((Y - POCKET_Y0 + .002) / .0028) ** 2) * ((X > X0 + .01) & (X < X1 - .01))
        img *= shade[:, :, None]
        # Each hidden pocket, under its flap: a darker, worn-in mouth of leather, its seam shadowed.
        for sx in SLOT_X:
            px0, px1, py0, py1 = hidden_pocket(sx)
            inside = (X > px0) & (X < px1) & (Y > py0) & (Y < py1)
            img[inside] *= (.42 + .12 * smooth_noise(60, 30, 23))[inside][:, None]
            rim = np.minimum.reduce([np.abs(X - px0), np.abs(X - px1), np.abs(Y - py0)])
            near = (X > px0 - .003) & (X < px1 + .003) & (Y > py0 - .003) & (Y < py1)
            img *= (1 - .45 * np.exp(-(rim / .0016) ** 2) * near)[:, :, None]
        # The gash: a dark split with paler, pulled lips, sewn shut (the thread is geometry).
        dist, t = gash_distance(X, Y)
        taper = np.sin(np.pi * t) ** .5
        img *= (1 - .85 * np.exp(-(dist / (.0007 * taper + 1e-5)) ** 2))[:, :, None]
        lips = np.exp(-((dist - .0018) / .0011) ** 2) * taper * .45
        img = img * (1 - lips[:, :, None]) + flesh * lips[:, :, None]
    # A mark, burned in, as a brand iron leaves it: the leather pressed and burnished paler in
    # an oval, a scorched ring round it, and the mark charred black, its char broken.
    def burn(m: np.ndarray, cx: float, cy: float, bw: float, rx: float, ry: float, seed: int) -> None:
        bx0, bx1 = max(int((cx - rx * 1.2 - X0) / W * w), 0), min(int((cx + rx * 1.2 - X0) / W * w), w)
        by0, by1 = max(int((cy - ry * 1.2 - Y0) / D * h), 0), min(int((cy + ry * 1.2 - Y0) / D * h), h)
        Xb, Yb = X[by0:by1, bx0:bx1], Y[by0:by1, bx0:bx1]
        mark = mask_at(Xb, Yb, m, cx, cy, bw)
        halo = box_blur(mark, max(int(.0014 / (W / w)), 1))
        char = mark * (.88 + .12 * np.clip(smooth_noise(120, 60, 17 + seed)[by0:by1, bx0:bx1] * 1.4, 0, 1))
        window = img[by0:by1, bx0:bx1]
        oval = np.sqrt(((Xb - cx) / rx) ** 2 + ((Yb - cy) / ry) ** 2)
        face = np.clip((1 - oval) / .05, 0, 1)[:, :, None]
        field = np.array([.3, .225, .155], dtype=np.float32) * (.85 + .3 * smooth_noise(80, 40, 21 + seed)[by0:by1, bx0:bx1])[:, :, None]
        window[:] = window * (1 - .7 * face) + field * .7 * face
        ring = np.exp(-((oval - 1) * min(rx, ry) / .0017) ** 2) + .7 * np.exp(-((oval - .9) * min(rx, ry) / .0007) ** 2)
        window *= (1 - .85 * np.clip(ring, 0, 1) * (.8 + .2 * smooth_noise(90, 45, 19 + seed)[by0:by1, bx0:bx1]))[:, :, None]
        window *= (1 - .3 * np.clip(halo * 1.4, 0, 1))[:, :, None]
        burnt = np.array([.018, .012, .008], dtype=np.float32)
        img[by0:by1, bx0:bx1] = window * (1 - char[:, :, None]) + burnt * char[:, :, None]

    if not outer:
        # The Crow Club's mark, in the clear leather.
        cx, cy, bw = BRAND
        burn(crow_mask(), cx, cy, bw, bw * .56, bw * .335, 0)
        # Its relief, unique over the whole roll at the albedo's resolution: the scan's grain at
        # true scale, the brand pressed in (its oval face a little, the crow deeper), the gash.
        nscan = leather_scan("nor_gl")
        nh, nw = nscan.shape[:2]
        scan_n = nscan[((Y / th) % 1 * (nh - 1)).astype(int), ((X / tw) % 1 * (nw - 1)).astype(int)]
        height = np.zeros_like(X)
        bx0, bx1 = max(int((cx - bw * .8 - X0) / W * w), 0), min(int((cx + bw * .8 - X0) / W * w), w)
        by0, by1 = max(int((cy - bw * .5 - Y0) / D * h), 0), min(int((cy + bw * .5 - Y0) / D * h), h)
        Xb, Yb = X[by0:by1, bx0:bx1], Y[by0:by1, bx0:bx1]
        crow = box_blur(brand_mask(Xb, Yb, BRAND), 2)
        face = np.clip((1 - brand_oval(Xb, Yb, BRAND)) / .04, 0, 1)
        height[by0:by1, bx0:bx1] -= .0006 * crow + .00025 * box_blur(face, 2)
        dist, t = gash_distance(X, Y)
        height -= .0005 * np.exp(-(dist / .0008) ** 2) * np.sin(np.pi * t) ** .5
        save_data_image("ToolRoll_Leather_Normal", normal_from(scan_n, height, W / w, D / h), WORK / "toolroll_leather_nor.jpg")
        # Its sheen: oiled and polished where hands go, dry and matte in the grime, the char dull.
        rough = .7 - .55 * np.clip(burnish, 0, .5) + .14 * np.clip(grime, 0, 1)
        rough[by0:by1, bx0:bx1] = np.maximum(rough[by0:by1, bx0:bx1], .9 * crow)
        save_data_image("ToolRoll_Leather_Rough", np.clip(rough, .3, .92)[::2, ::2], WORK / "toolroll_leather_rough.jpg")
    return finish_albedo(img, path, outer, w, h, X, Y)


def finish_albedo(img, path: Path, outer: bool, w: int, h: int, X, Y) -> Path:
    # Stitch holes (the thread itself is geometry).
    # Each hole touches only a few pixels: stamp it in its own small window.
    px_w, px_h = W / w, D / h
    for (sx, sy, _) in stitch_points(outer):
        cx, cy = int((sx - X0) / px_w), int((sy - Y0) / px_h)
        r = 6
        x0, x1, y0, y1 = max(cx - r, 0), min(cx + r + 1, w), max(cy - r, 0), min(cy + r + 1, h)
        hole = np.exp(-(((X[y0:y1, x0:x1] - sx) / .0011) ** 2 + ((Y[y0:y1, x0:x1] - sy) / .0011) ** 2))
        img[y0:y1, x0:x1] *= (1 - .55 * hole)[:, :, None]
    out = np.ones((h, w, 4), dtype=np.float32)
    out[:, :, :3] = np.clip(img, 0, 1)
    image = bpy.data.images.new("ToolRoll_Leather_Outer" if outer else "ToolRoll_Leather", w, h, alpha=False)
    image.pixels.foreach_set(out.ravel())
    image.filepath_raw = str(path)
    image.file_format = "JPEG"
    image.save()
    return path


def stitch_points(outer: bool = False, pitch: float = .008):
    """Every stitch, hand-sewn and uneven: (x, y, runs along x). The border (inset 12 mm);
    inside, the pocket mouth, the pocket seams and round the patch."""
    rng = random.Random(77)
    pts = []

    def run(ax, ay, bx, by, step):
        n = max(int(math.hypot(bx - ax, by - ay) / step), 1)
        along_x = abs(bx - ax) > abs(by - ay)
        for k in range(n):
            t = (k + rng.uniform(-.18, .18)) / n
            wander = rng.uniform(-.0007, .0007)
            x, y = ax + (bx - ax) * t, ay + (by - ay) * t
            pts.append((x, y + wander, True) if along_x else (x + wander, y, False))

    inset = .012
    corners = [(X0 + inset, Y0 + inset), (X1 - inset, Y0 + inset), (X1 - inset, Y1 - inset), (X0 + inset, Y1 - inset)]
    for (ax, ay), (bx, by) in zip(corners, corners[1:] + corners[:1]):
        run(ax, ay, bx, by, pitch)
    if outer:
        return pts
    run(X0 + inset, POCKET_Y0 + .004, X1 - inset, POCKET_Y0 + .004, pitch)
    for ex in SLOT_EDGES[1:-1]:
        run(ex, POCKET_Y0, ex, POCKET_Y1, pitch)
    return pts


def hidden_pocket(sx: float):
    """The hidden pocket under a flap (x0, x1, y0, y1): inside the flap's shortest reach."""
    return (sx - FLAP_W / 2 + .006, sx + FLAP_W / 2 - .006, FLAP_TOP - FLAP_H * (1 - FLAP_LIP) + .005, FLAP_TOP - .005)


def leather_material(albedo: Path, name: str = "ToolRoll_Leather", normal: Path | None = None, rough: Path | None = None) -> bpy.types.Material:
    """Leather: its albedo; its own normal and roughness maps where given (in its UVs), else
    the scan's relief tiled at true scale."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    base = nt.nodes.new("ShaderNodeTexImage")
    base.name = "Albedo"
    base.image = bpy.data.images.load(str(albedo))
    nt.links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
    if rough:
        r = nt.nodes.new("ShaderNodeTexImage")
        r.image = bpy.data.images.load(str(rough))
        r.image.colorspace_settings.name = "Non-Color"
        nt.links.new(r.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = .58
    if normal:
        nor = nt.nodes.new("ShaderNodeTexImage")
        nor.image = bpy.data.images.load(str(normal))
        nor.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 1.0
        nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        return mat
    # The scan's relief, tiled at true scale over the roll (exported as a texture transform).
    tw, th = kd.tex_size("brown_leather")
    res = kd.MANIFEST["brown_leather"]["resolution"]
    uv = nt.nodes.new("ShaderNodeUVMap")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (W / tw, D / th, 1)
    nt.links.new(uv.outputs["UV"], mapping.inputs["Vector"])
    nor = nt.nodes.new("ShaderNodeTexImage")
    nor.image = kd._image(kd.PH / "textures" / "brown_leather" / f"brown_leather_nor_gl_{res}.jpg", False)
    nt.links.new(mapping.outputs["Vector"], nor.inputs["Vector"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 1.4
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def surface_z(x: float, y: float) -> float:
    """The roll's lie on the table: small wrinkles, a couple of long creases, edges that curl."""
    p = Vector((x, y, 0))
    z = BASE_T
    # Pressed flat under the flaps (their pockets lie there), easing out above them.
    calm = 1 - .9 * min(max((FLAP_TOP + .02 - y) / .02, 0), 1)
    z += .0016 * noise.noise(p * 22) * calm
    z += .0032 * max(0.0, noise.noise(p * 4 + Vector((3.1, 7.2, 0)))) * calm
    for cx, ang, depth in ((-.12, .35, .0016), (.21, -.2, .0013)):
        d = (x - cx) * math.cos(ang) - y * math.sin(ang)
        z -= depth * math.exp(-(d / .004) ** 2) * calm
    edge = min(x - X0, X1 - x, y - Y0, Y1 - y)
    z += .0045 * math.exp(-edge / .012) * (.6 + .4 * noise.noise(p * 9))
    z -= .0007 * float(brand_mask(x, y, BRAND))   # the mark sits a little below the grain,
    z -= .0004 * float(brand_oval(x, y, BRAND) < 1)  # in the iron's pressed face
    z += .0013 * in_patch(x, y)                   # the patch, a second layer of hide
    return z


def grid_mesh(name: str, nx: int, ny: int, xr, yr, zfunc, jitter_edges: float = 0.0) -> bpy.types.Object:
    """A heightfield sheet over x in xr, y in yr, UVs in roll space (0..1 over the whole roll)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x = xr[0] + (xr[1] - xr[0]) * i / nx
            y = yr[0] + (yr[1] - yr[0]) * j / ny
            if jitter_edges and (i in (0, nx) or j in (0, ny)):
                # A worn cut edge: nicks and waves in the outline.
                n = noise.noise(Vector((x * 30, y * 30, 1.7)))
                if i in (0, nx):
                    x += jitter_edges * n
                if j in (0, ny):
                    y += jitter_edges * n
            row.append(bm.verts.new((x, y, zfunc(x, y))))
        rows.append(row)
    for j in range(ny):
        for i in range(nx):
            face = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x - X0) / W, (co.y - Y0) / D)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    kd.link(obj, col)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def solidify(obj: bpy.types.Object, thickness: float) -> None:
    mod = obj.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = -1
    kd.apply_modifiers(obj)


# Each pocket's bulge (height over the base, half width): a first guess from TOOLS, then
# measured from the tool laid in it (fit_pockets), so nothing pokes through the leather.
POCKET_FIT = [(t[3], t[1] * .2) for t in TOOLS]
# ...and how high it must stand along its depth (y bins over the band), so it hugs a thin blade
# deep in and rises over a grip at the mouth.
PROFILE_BINS = 24
POCKET_PROFILE: list[list[float] | None] = [None] * len(TOOLS)
# ...and a floor under that shape, across the slot as well as along it (a claw that curves
# aside, a guard): the tool's own height map, so the leather never dips into it anywhere.
FLOOR_X = 20
POCKET_FLOOR: list[list[list[float]] | None] = [None] * len(TOOLS)


def pocket_floor(i: int, x: float, y: float) -> float:
    grid = POCKET_FLOOR[i]
    width = TOOLS[i][1]
    if grid is None or abs(x - SLOT_X[i]) > width / 2:
        return 0.0
    fy = min(max((y - POCKET_Y0) / (POCKET_Y1 - POCKET_Y0) * PROFILE_BINS - .5, 0), PROFILE_BINS - 1)
    fx = min(max((x - (SLOT_X[i] - width / 2)) / width * FLOOR_X - .5, 0), FLOOR_X - 1)
    ky, kx = int(fy), int(fx)
    ky1, kx1 = min(ky + 1, PROFILE_BINS - 1), min(kx + 1, FLOOR_X - 1)
    ty, tx = fy - ky, fx - kx
    top = grid[ky][kx] * (1 - tx) + grid[ky][kx1] * tx
    bottom = grid[ky1][kx] * (1 - tx) + grid[ky1][kx1] * tx
    return top * (1 - ty) + bottom * ty


def pocket_height(i: int, y: float) -> float:
    prof = POCKET_PROFILE[i]
    if prof is None:
        return POCKET_FIT[i][0]
    # Bin k covers [k, k+1) / PROFILE_BINS of the band: sample between bin centres.
    f = min(max((y - POCKET_Y0) / (POCKET_Y1 - POCKET_Y0) * PROFILE_BINS - .5, 0), PROFILE_BINS - 1)
    k = int(f)
    return prof[k] + (prof[min(k + 1, PROFILE_BINS - 1)] - prof[k]) * (f - k)



def pocket_z(x: float, y: float) -> float:
    """The pocket layer: over the base, bulging over what is in each pocket, sewn down at the seams."""
    z = surface_z(x, y) + .0015
    for i, (sx, (_, half)) in enumerate(zip(SLOT_X, POCKET_FIT)):
        z += pocket_height(i, y) * math.exp(-((x - sx) / half) ** 4)
    # Pinched flat where it is stitched (seams, the far edge) and lifted a little at the open mouth.
    for ex in SLOT_EDGES:
        z -= .004 * math.exp(-((x - ex) / .004) ** 2)
    z += .0025 * math.exp(-((y - POCKET_Y0) / .01) ** 2)
    floor = max((pocket_floor(i, x, y) for i in range(len(TOOLS))), default=0.0)
    if floor > 0:
        z = max(z, surface_z(x, y) + floor + .0015)
    return max(z, surface_z(x, y) + .0008)


def ribbon(name: str, path_pts, width: float, thickness: float, mat, up=(0, 0, 1)) -> bpy.types.Object:
    """A flat strip (strap, the rolled end) along a polyline."""
    bm = bmesh.new()
    left, right = [], []
    for k, p in enumerate(path_pts):
        p = Vector(p)
        a = Vector(path_pts[max(k - 1, 0)])
        b = Vector(path_pts[min(k + 1, len(path_pts) - 1)])
        tangent = (b - a).normalized()
        side = tangent.cross(Vector(up)).normalized() * (width / 2)
        left.append(bm.verts.new(p + side))
        right.append(bm.verts.new(p - side))
    for k in range(len(path_pts) - 1):
        bm.faces.new((left[k], left[k + 1], right[k + 1], right[k]))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[uv_layer].uv = ((co.x - X0) / W, (co.y - Y0) / D + co.z * 2)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    solidify(obj, thickness)
    return obj


def rolled_end(mat) -> bpy.types.Object:
    """The roll's far-left end, still rolled: a spiral of leather the depth of the roll."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    turns, steps = 2.4, 140
    cz, r0, r1 = .032, .032, .011
    cx = X0
    profile = []
    for k in range(steps + 1):
        t = k / steps
        a = -math.pi / 2 - t * turns * 2 * math.pi
        r = r0 + (r1 - r0) * t
        profile.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    rows = []
    ny = 24
    for j in range(ny + 1):
        y = Y0 + .006 + (D - .012) * j / ny
        sag = .002 * noise.noise(Vector((0, y * 12, 4.4)))
        rows.append([bm.verts.new((px, y, pz + sag)) for px, pz in profile])
    # Each corner its own place along the spiral (a face-wide u smeared the texture into stripes).
    along = {v: k for row in rows for k, v in enumerate(row)}
    for j in range(ny):
        for k in range(steps):
            face = bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((along[loop.vert] / steps) * .35, (co.y - Y0) / D)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roll_End")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_End", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    solidify(obj, BASE_T)
    return obj


def dash(bm, x, y, z, length, width, angle, height=.0009):
    """One stitch of thread: a flat bar lying on the leather, turned to angle."""
    c, s_ = math.cos(angle), math.sin(angle)
    for v in bmesh.ops.create_cube(bm, size=1)["verts"]:
        lx, ly = v.co.x * length, v.co.y * width
        v.co = Vector((x + lx * c - ly * s_, y + lx * s_ + ly * c, z + v.co.z * height))


def stitches(mat) -> bpy.types.Object:
    """Tarred thread, hand-sewn: uneven dashes, a few long gone (their holes stay), and
    the gash pulled shut with crude cross stitches."""
    bm = bmesh.new()
    rng = random.Random(31)
    for (x, y, along_x) in stitch_points():
        if rng.random() < .07:
            continue
        on_pocket = POCKET_Y0 - .002 < y < POCKET_Y1 + .001 and any(abs(x - ex) < .002 for ex in SLOT_EDGES[1:-1])
        z = (pocket_z(x, y) if on_pocket or abs(y - (POCKET_Y0 + .004)) < .002 else surface_z(x, y)) + .0004
        angle = (0 if along_x else math.pi / 2) + rng.uniform(-.12, .12)
        dash(bm, x, y, z, rng.uniform(.0036, .0052), .0013, angle)
    (ax, ay), (bx, by) = GASH
    line = math.atan2(by - ay, bx - ax)
    n = int(math.hypot(bx - ax, by - ay) / .009)
    for k in range(1, n):
        t = k / n
        x, y = ax + (bx - ax) * t, ay + (by - ay) * t
        z = surface_z(x, y) + .0005
        for turn in (math.pi / 4, -math.pi / 4):
            dash(bm, x, y, z, .0085, .0014, line + math.pi / 2 + turn + rng.uniform(-.15, .15), .0011)
    mesh = bpy.data.meshes.new("Roll_Stitches")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_Stitches", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    return obj


# ------------------------------------------------------------------- the tools

steel = kd.pbr("Tool_Steel", colour=(.56, .57, .58), roughness=.32, metallic=.92)
dark_iron = kd.pbr("Tool_DarkIron", colour=(.16, .15, .14), roughness=.48, metallic=.85)
brass = kd.pbr("Tool_Brass", colour=(.62, .46, .23), roughness=.36, metallic=.95)
twine = kd.pbr("Tool_Twine", colour=(.6, .5, .34), roughness=.9)
grip = kd.pbr("Tool_Grip", "brown_leather", tint=(.35, .26, .2))


def lay_flat(root: bpy.types.Object, length: float, extra_roll: float = 0.0, flip: bool = False) -> None:
    """Poly Haven tools stand on end: lay one down along +y, flat side up, at true length."""
    bpy.context.view_layer.update()
    root.rotation_euler = (-math.pi / 2, extra_roll, math.pi if flip else 0)
    bpy.context.view_layer.update()
    lo, hi = bbox(root)
    s = length / (hi.y - lo.y)
    root.scale = (s, s, s)
    bpy.context.view_layer.update()


def bbox(obj: bpy.types.Object):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in [obj, *obj.children_recursive]:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            p = o.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


def part(kind: str, name: str, size, loc, mat, rot=(0, 0, 0)) -> bpy.types.Object:
    if kind == "box":
        obj = kd.box(name, size, (0, 0, 0), mat, col, bevel=min(size) * .3)
        # kd.box puts its origin at the bottom corner: centre it.
        obj.data.transform(Matrix.Translation(Vector((-size[0] / 2, -size[1] / 2, -size[2] / 2))))
    elif kind == "cyl":
        obj = kd.cylinder(name, size[0], size[1], (0, 0, 0), mat, col, verts=16)
        obj.data.transform(Matrix.Translation(Vector((0, 0, -size[1] / 2))))
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=size[2], radius1=size[0], radius2=0, depth=size[1])
        obj = bpy.context.active_object
        kd.link(obj, col)
        obj.data.materials.append(mat)
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=size[0])
        obj = bpy.context.active_object
        kd.link(obj, col)
        obj.data.materials.append(mat)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=size[0], minor_radius=size[1], major_segments=32, minor_segments=10)
        obj = bpy.context.active_object
        kd.link(obj, col)
        obj.data.materials.append(mat)
    obj.name = name
    obj.location = loc
    obj.rotation_euler = rot
    return obj


def loft(name: str, sections, mat, cap: bool = True) -> bpy.types.Object:
    """A solid along +y through cross-sections [(y, [(x, z), ...]), ...] (same vertex count each; a
    section of one point closes to a tip)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for x, z in pts] for y, pts in sections]
    for a, b in zip(rings, rings[1:]):
        if len(b) == 1:
            for i in range(len(a)):
                bm.faces.new((a[i], a[(i + 1) % len(a)], b[0]))
        elif len(a) == 1:
            for i in range(len(b)):
                bm.faces.new((a[0], b[(i + 1) % len(b)], b[i]))
        else:
            for i in range(len(a)):
                bm.faces.new((a[i], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i]))
    if cap:
        for ring in (rings[0], rings[-1]):
            if len(ring) > 2:
                bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    return obj


def rhombus(width: float, thick: float):
    return [(width / 2, 0), (0, thick / 2), (-width / 2, 0), (0, -thick / 2)]


def rect(width: float, thick: float):
    return [(width / 2, -thick / 2), (width / 2, thick / 2), (-width / 2, thick / 2), (-width / 2, -thick / 2)]


def parented(root: bpy.types.Object, *objs) -> None:
    for o in objs:
        o.parent = root


def stiletto() -> bpy.types.Object:
    """A thief's stiletto: faceted pommel, wire-bound grip between brass ferrules, a bar guard with
    ball ends, and a long diamond-section blade."""
    root = bpy.data.objects.new("stiletto_model", None)
    kd.link(root, col)
    pommel = part("sphere", "pommel", (.0105,), (0, .009, 0), dark_iron)
    cap = part("cyl", "pommel_cap", (.005, .006), (0, .0, 0), brass, rot=(math.pi / 2, 0, 0))
    core = part("cyl", "grip", (.0074, .082), (0, .056, 0), grip, rot=(math.pi / 2, 0, 0))
    ferrules = [part("torus", f"ferrule_{k}", (.0079, .0017), (0, y, 0), brass, rot=(math.pi / 2, 0, 0)) for k, y in enumerate((.016, .097))]
    # Wire binding: tight rings, each tipped a little, read as a helix at this size.
    wire = [part("torus", f"wire_{k}", (.0078, .00085), (0, .02 + k * .0029, 0), brass, rot=(math.pi / 2 + .06, 0, 0)) for k in range(26)]
    guard_bar = part("cyl", "guard", (.0031, .058), (0, .101, 0), dark_iron, rot=(0, math.pi / 2, 0))
    guard_balls = [part("sphere", f"guard_ball_{s}", (.0046,), (s * .03, .101, 0), dark_iron) for s in (-1, 1)]
    ricasso = loft("ricasso", [(.104, rect(.0095, .0048)), (.114, rect(.009, .0046))], steel)
    blade = loft("blade", [(.114, rhombus(.0092, .0052)), (.16, rhombus(.0078, .0044)), (.24, rhombus(.0052, .0031)), (.29, rhombus(.0022, .0015)), (.302, [(0, 0)])], steel)
    parented(root, pommel, cap, core, *ferrules, *wire, guard_bar, *guard_balls, ricasso, blade)
    return root


def skeleton_key() -> bpy.types.Object:
    """A big iron skeleton key: a trefoil bow, collars either side of the shaft, a toothed bit."""
    root = bpy.data.objects.new("key_model", None)
    kd.link(root, col)
    bow = part("torus", "bow", (.0155, .0033), (0, .021, 0), dark_iron)
    lobes = [part("torus", f"bow_lobe_{k}", (.0068, .0024), (x, y, 0), dark_iron) for k, (x, y) in enumerate(((-.019, .016), (.019, .016), (0, .0035)))]
    neck = part("cyl", "neck", (.0042, .012), (0, .042, 0), dark_iron, rot=(math.pi / 2, 0, 0))
    collars = [part("torus", f"collar_{k}", (.0047, .0021), (0, y, 0), dark_iron, rot=(math.pi / 2, 0, 0)) for k, y in enumerate((.049, .054, .118))]
    shaft = part("cyl", "shaft", (.0034, .1), (0, .1, 0), dark_iron, rot=(math.pi / 2, 0, 0))
    teeth = [part("box", f"bit_{k}", (w, .0062, .0046), (.0035 + w / 2, y, 0), dark_iron) for k, (w, y) in enumerate(((.02, .127), (.013, .134), (.021, .141), (.016, .148)))]
    tip = part("sphere", "key_tip", (.0037,), (0, .151, 0), dark_iron)
    parented(root, bow, *lobes, neck, *collars, shaft, *teeth, tip)
    return root


def lockpicks() -> bpy.types.Object:
    """Four picks (hook, rake, half-diamond, ball) on wooden handles with brass ferrules, fanned a
    little and bound at the handles with a leather thong."""
    root = bpy.data.objects.new("picks_model", None)
    kd.link(root, col)
    wood = kd.pbr("Tool_PickWood", "rosewood_veneer1", tint=(.26, .17, .12))
    for k in range(4):
        pick = bpy.data.objects.new(f"pick_{k}", None)
        kd.link(pick, col)
        pick.parent = root
        pick.rotation_euler = (0, 0, (k - 1.5) * .045)
        pick.location = ((k - 1.5) * .0085, 0, (k % 2) * .0012)
        handle = part("cyl", f"pick_{k}_handle", (.0042, .048), (0, .024, 0), wood, rot=(math.pi / 2, 0, 0))
        ferrule = part("cyl", f"pick_{k}_ferrule", (.0034, .008), (0, .052, 0), brass, rot=(math.pi / 2, 0, 0))
        shaft = loft(f"pick_{k}_shaft", [(.055, rect(.0026, .001)), (.14, rect(.0018, .0009))], steel)
        if k == 0:
            tip = loft("pick_hook", [(.14, rect(.0018, .0009)), (.146, [(x + .0012, z) for x, z in rect(.0017, .0009)]), (.149, [(x + .003, z) for x, z in rect(.0015, .0009)])], steel)
        elif k == 1:
            tip = loft("pick_rake", [(.14, rect(.0018, .0009)), (.143, [(x + .0014, z) for x, z in rect(.0017, .0009)]), (.146, [(x - .0006, z) for x, z in rect(.0017, .0009)]), (.149, [(x + .0014, z) for x, z in rect(.0016, .0009)]), (.152, [(x - .0004, z) for x, z in rect(.0015, .0009)])], steel)
        elif k == 2:
            tip = loft("pick_diamond", [(.14, rect(.0018, .0009)), (.144, [(.0004, -.00045), (.0034, 0), (.0004, .00045), (-.0009, 0)]), (.15, [(0, 0)])], steel)
        else:
            tip = part("sphere", "pick_ball", (.0021,), (0, .1425, 0), steel)
        parented(pick, handle, ferrule, shaft, tip)
    thong = part("torus", "picks_thong", (.019, .0021), (0, .03, .002), grip, rot=(math.pi / 2, 0, 0))
    thong.scale = (1, .32, 1)
    thong.parent = root
    return root


def rivets(mat) -> bpy.types.Object:
    """Iron rivets where the pocket seams meet the mouth, as on a working roll: domes, a little proud."""
    bm = bmesh.new()
    for ex in SLOT_EDGES:
        x = min(max(ex, X0 + .012), X1 - .012)
        y = POCKET_Y0 + .009
        z = pocket_z(x, y) + .0002
        for v in bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=.0034)["verts"]:
            v.co = Vector((x + v.co.x, y + v.co.y, z + max(v.co.z, -.0004) * .5))
    mesh = bpy.data.meshes.new("Roll_Rivets")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_Rivets", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def binding(mat) -> bpy.types.Object:
    """A folded leather binding round the roll's edge: a round tube following the (worn) outline."""
    inset = .0012
    pts = []
    corners = [(X0 + inset, Y0 + inset), (X1 - inset, Y0 + inset), (X1 - inset, Y1 - inset), (X0 + inset, Y1 - inset)]
    for (ax, ay), (bx, by) in zip(corners, corners[1:] + corners[:1]):
        n = int(math.hypot(bx - ax, by - ay) / .006)
        pts += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(n)]
    curve = bpy.data.curves.new("Roll_Binding", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = .0024
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(pts) - 1)
    for p, (x, y) in zip(spline.points, pts):
        p.co = (x, y, surface_z(x, y) - BASE_T / 2 + .0004, 1)
    spline.use_cyclic_u = True
    obj = bpy.data.objects.new("Roll_Binding", curve)
    kd.link(obj, col)
    curve.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


R_CLOSED = .05


def closed_roll(mat, tie_mat) -> bpy.types.Object:
    """The whole roll, rolled up and tied: a tight spiral the depth of the roll, two straps round it.
    Its origin is the roll's axis; the page sets it rolling (story KIT) and hides it on the table."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    turns, steps = 4.6, 300
    profile = []
    for k in range(steps + 1):
        t = k / steps
        a = -math.pi / 2 - t * turns * 2 * math.pi
        r = R_CLOSED - (R_CLOSED - .014) * t
        profile.append((r * math.cos(a), r * math.sin(a)))
    # True-scale UVs along the spiral, on the outside's own texture: the mark (BRAND_OUTER,
    # at u .5) lands on top of the outer turn, which is half a turn in from the start.
    arc = [0.0]
    for k in range(1, len(profile)):
        arc.append(arc[-1] + math.dist(profile[k], profile[k - 1]))
    s_top = arc[round(.5 / turns * steps)]
    rows = []
    ny = 30
    for j in range(ny + 1):
        y = Y0 + .004 + (D - .008) * j / ny
        sag = .0015 * noise.noise(Vector((0, y * 14, 2.2)))
        rows.append([bm.verts.new((px * (1 + sag * 8), y, pz * (1 + sag * 8))) for px, pz in profile])
    along = {v: k for row in rows for k, v in enumerate(row)}
    for j in range(ny):
        for k in range(steps):
            face = bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (.5 + (arc[along[loop.vert]] - s_top) / W, (co.y - Y0) / D)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roll_Closed")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_Closed", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    solidify(obj, BASE_T)
    for k, y in enumerate((-.11, .11)):
        strap = part("cyl", f"Roll_Closed_Strap_{k}", (R_CLOSED + .0035, .017), (0, y, 0), tie_mat, rot=(math.pi / 2, 0, 0))
        strap.parent = obj
    buckle = part("box", "Roll_Closed_Buckle", (.022, .026, .004), (0, -.11, R_CLOSED + .006),
                  kd.pbr("Roll_BuckleIron", colour=(.07, .065, .06), roughness=.62, metallic=.7))
    buckle.parent = obj
    crow_badge(obj)
    obj.location = (X1, 0, R_CLOSED)
    return obj

def fit_pockets(holders) -> None:
    """Measure each laid tool where the pocket covers it (its height over the base, how far it
    spreads across the slot) and size that pocket's bulge to clear it."""
    deps = bpy.context.evaluated_depsgraph_get()
    for i, holder in enumerate(holders):
        top, half = 0.0, 0.0
        bins = [0.0] * PROFILE_BINS
        grid = [[0.0] * FLOOR_X for _ in range(PROFILE_BINS)]
        width = TOOLS[i][1]
        for o in holder.children_recursive:
            if o.type != "MESH":
                continue
            mw = o.matrix_world
            for v in o.evaluated_get(deps).data.vertices:
                w = mw @ v.co
                if POCKET_Y0 - .004 < w.y < POCKET_Y1 - .002:
                    rise = w.z - surface_z(w.x, w.y)
                    top = max(top, rise)
                    half = max(half, abs(w.x - SLOT_X[i]))
                    k = min(max(int((w.y - POCKET_Y0) / (POCKET_Y1 - POCKET_Y0) * PROFILE_BINS), 0), PROFILE_BINS - 1)
                    bins[k] = max(bins[k], rise)
                    kx = min(max(int((w.x - (SLOT_X[i] - width / 2)) / width * FLOOR_X), 0), FLOOR_X - 1)
                    grid[k][kx] = max(grid[k][kx], rise)
        if top > 0:
            # The floor: what is deeper in stands under the leather nearer the mouth too (a tool
            # slides out toward the mouth), spread a bin each way, as the leather cannot fold tighter.
            for ky in range(PROFILE_BINS - 2, -1, -1):
                grid[ky] = [max(a_, b_) for a_, b_ in zip(grid[ky], grid[ky + 1])]
            POCKET_FLOOR[i] = [[max(grid[ky2][kx2] for ky2 in range(max(ky - 1, 0), min(ky + 2, PROFILE_BINS))
                                    for kx2 in range(max(kx - 1, 0), min(kx + 2, FLOOR_X)))
                                for kx in range(FLOOR_X)] for ky in range(PROFILE_BINS)]
            POCKET_FIT[i] = (top + .0018, min(max(width * .2, half * 1.2), width * .45))
            # Leather over a tool stands as high as the tallest part still deeper in (it cannot
            # dip between), then lies down past the tip; smoothed, as a hide drapes.
            deeper = [max(bins[k:]) for k in range(PROFILE_BINS)]
            raw = [d + .0018 if d > 0 else .003 for d in deeper]
            r = 2
            smooth = [sum(raw[max(k - r, 0):k + r + 1]) / len(raw[max(k - r, 0):k + r + 1]) for k in range(PROFILE_BINS)]
            POCKET_PROFILE[i] = [max(a_, b_) if d > 0 else a_ for a_, b_, d in zip(smooth, raw, deeper)]
        print("KD pocket", TOOLS[i][0], "tool top %.4f half %.4f -> bulge %.4f half %.4f" % (top, half, *POCKET_FIT[i]))


def crow_badge(parent: bpy.types.Object) -> bpy.types.Object:
    """A brass badge riveted to the tied roll between its straps: an oval plate, the crow etched
    into it and darkened in the cut, a border line; domed a little and bent to the roll."""
    a, b, t = .03, .02, .0016                     # half width (round the roll), half length (along it), plate
    # Its face: brass with a worn polish, the crow and the border cut in and filled with patina.
    size = (768, 512)
    u = (np.arange(size[0]) + .5) / size[0]
    v = (np.arange(size[1]) + .5) / size[1]
    U, V = np.meshgrid(u, v)
    X, Y = (U - .5) * 2 * a, (V - .5) * 2 * b
    oval = np.sqrt((X / a) ** 2 + (Y / b) ** 2)
    rng = np.random.default_rng(5)
    grain = rng.random((size[1], size[0])).astype(np.float32)
    brass_rgb = np.array([.74, .55, .27], dtype=np.float32)
    img = brass_rgb * (.9 + .12 * grain)[:, :, None] * (1 - .35 * np.clip(oval - .55, 0, 1))[:, :, None]
    cut = np.clip(brand_mask(X, Y, (0, -.001, a * 1.55)) + np.exp(-((oval - .86) / .02) ** 2), 0, 1)
    patina = np.array([.06, .05, .03], dtype=np.float32)
    img = img * (1 - cut[:, :, None]) + patina * cut[:, :, None]
    out = np.ones((size[1], size[0], 4), dtype=np.float32)
    out[:, :, :3] = np.clip(img, 0, 1)
    image = bpy.data.images.new("Roll_Badge", *size, alpha=False)
    image.pixels.foreach_set(out.ravel())
    image.filepath_raw = str(WORK / "roll_badge.jpg")
    image.file_format = "JPEG"
    image.save()
    mat = bpy.data.materials.new("Roll_Badge")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(WORK / "roll_badge.jpg"))
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = .9
    bsdf.inputs["Roughness"].default_value = .34
    # The plate: an elliptical disc in (x round the roll, y along it), domed, then bent onto the roll.
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings, segs = 10, 48
    centre = bm.verts.new((0, 0, t + .0009))
    grid = []
    for r in range(1, rings + 1):
        k = r / rings
        grid.append([bm.verts.new((a * k * math.cos(2 * math.pi * s_ / segs), b * k * math.sin(2 * math.pi * s_ / segs),
                                   t + .0009 * (1 - k * k))) for s_ in range(segs)])
    rim = [bm.verts.new((v_.co.x, v_.co.y, 0)) for v_ in grid[-1]]
    faces = [bm.faces.new((centre, grid[0][s_], grid[0][(s_ + 1) % segs])) for s_ in range(segs)]
    for r in range(rings - 1):
        faces += [bm.faces.new((grid[r][s_], grid[r + 1][s_], grid[r + 1][(s_ + 1) % segs], grid[r][(s_ + 1) % segs])) for s_ in range(segs)]
    faces += [bm.faces.new((grid[-1][s_], rim[s_], rim[(s_ + 1) % segs], grid[-1][(s_ + 1) % segs])) for s_ in range(segs)]
    for face in faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x / (2 * a) + .5, co.y / (2 * b) + .5)
    # Bend: x becomes an angle round the roll's axis (y), from the top.
    for v_ in bm.verts:
        ang, rad = v_.co.x / R_CLOSED, R_CLOSED + .0004 + v_.co.z
        v_.co = Vector((rad * math.sin(ang), v_.co.y, rad * math.cos(ang)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roll_Closed_Badge")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_Closed_Badge", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj.parent = parent
    # Two rivets holding it on, at its ends along the roll.
    for k, y in enumerate((-b * .78, b * .78)):
        rivet = part("sphere", f"Roll_Closed_Badge_Rivet_{k}", (.0021,), (0, y, R_CLOSED + t + .0002), brass)
        rivet.scale = (1, 1, .5)
        rivet.parent = parent
    return obj


def flap_atlas(path: Path) -> Path:
    """The flaps' faces, one 512 px cell each in a row: paler patch leather (the scan, tanned
    lighter), worn dark at the edges, a painted run of stitches round it, and the skill's
    mark burned in: icon, name, discipline (scripts/make-tool-marks.mjs)."""
    scan = leather_scan("diff")
    nscan = leather_scan("nor_gl")
    sh, sw = scan.shape[:2]
    tw, th = kd.tex_size("brown_leather")
    cw = ch = 512
    atlas = np.ones((ch, cw * len(TOOLS), 4), dtype=np.float32)
    normals = np.ones((ch, cw * len(TOOLS), 3), dtype=np.float32)
    u = (np.arange(cw) + .5) / cw
    v = (np.arange(ch) + .5) / ch
    U, V = np.meshgrid(u, v)
    X, Y = (U - .5) * FLAP_W, -FLAP_H + V * FLAP_H          # flap coordinates (rows bottom up)
    rng = np.random.default_rng(9)
    for i in range(len(TOOLS)):
        tx = (((X + i * .137) / tw) % 1 * (sw - 1)).astype(int)
        ty = (((Y + i * .071) / th) % 1 * (sh - 1)).astype(int)
        img = scan[ty, tx] * np.array([.9, .67, .46], dtype=np.float32)
        img = img * .85 + img.mean(axis=2, keepdims=True) * .15
        blot = rng.random((6, 6)).astype(np.float32)
        gy, gx = (V * 5).astype(int), (U * 5).astype(int)
        img *= (.82 + .3 * blot[gy, gx])[:, :, None]
        # Worn dark toward every edge, the free edge most (handled).
        bottom = flap_bottom(X)
        dist = np.minimum.reduce([X + FLAP_W / 2, FLAP_W / 2 - X, -Y, Y - bottom])
        img *= (1 - .6 * np.exp(-np.maximum(dist, 0) / .0045))[:, :, None]
        img *= (1 - .25 * np.exp(-np.maximum(Y - bottom, 0) / .009))[:, :, None]
        # The stitch run, 3.5 mm in, painted: dark holes, pale thread between.
        inset = .0035
        along = np.minimum.reduce([np.abs(X + FLAP_W / 2 - inset), np.abs(FLAP_W / 2 - inset - X), np.abs(-inset - Y), np.abs(Y - bottom - inset)])
        on_line = (dist > inset * .4)
        phase = ((X + Y * 1.3) / .006) % 1
        thread = np.exp(-(along / .0006) ** 2) * (phase < .55) * on_line
        img = img * (1 - .8 * thread[:, :, None]) + np.array([.27, .18, .1], dtype=np.float32) * .8 * thread[:, :, None]
        # The mark, burned: charred core, a scorched halo, the char broken.
        m = load_mask(WORK / "marks" / f"{i}.png")
        bh = MARK_W * m.shape[0] / m.shape[1]
        mark = mask_at(X, Y, m, 0, -FLAP_H * .47, MARK_W)
        halo = box_blur(mark, 3)
        img *= (1 - .35 * np.clip(halo * 1.5, 0, 1))[:, :, None]
        char = mark * (.85 + .15 * rng.random(mark.shape).astype(np.float32))
        img = img * (1 - char[:, :, None]) + np.array([.03, .02, .012], dtype=np.float32) * char[:, :, None]
        atlas[:, i * cw:(i + 1) * cw, :3] = np.clip(img, 0, 1)
        # The relief: the grain, the mark pressed half a millimetre in, the thread standing proud.
        relief = -.0005 * box_blur(mark, 2) + .00025 * thread
        normals[:, i * cw:(i + 1) * cw] = normal_from(nscan[ty, tx], relief, FLAP_W / cw, FLAP_H / ch)
    save_data_image("ToolRoll_Flaps_Normal", normals, WORK / "toolroll_flaps_nor.jpg")
    image = bpy.data.images.new("ToolRoll_Flaps", cw * len(TOOLS), ch, alpha=False)
    image.pixels.foreach_set(atlas.ravel())
    image.filepath_raw = str(path)
    image.file_format = "JPEG"
    image.save()
    return path


def flap(i: int, face, back, z: float) -> bpy.types.Object:
    """Flap i: its origin on the hinge line (the page turns it open about its x axis), the
    face lying back down the slot toward the near edge, its free edge lifting a hair."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, ny = 22, 18
    rows = []
    for j in range(ny + 1):
        t = j / ny                                    # 0 at the free edge, 1 at the hinge
        row = []
        for k in range(nx + 1):
            x = (k / nx - .5) * FLAP_W
            y = float(flap_bottom(x)) * (1 - t)
            # Cut by hand: the edge wanders a little.
            if k in (0, nx):
                x += .0005 * noise.noise(Vector((i * 3.1, y * 90, 1.7)))
            if j == 0:
                y += .0005 * noise.noise(Vector((x * 90, i * 2.3, 4.1)))
            lift = .0009 * (1 - t) ** 3 + .0002 * noise.noise(Vector((x * 60 + i, y * 60, 3.3)))
            row.append(bm.verts.new((x, y, lift)))
        rows.append(row)
    for j in range(ny):
        for k in range(nx):
            f = bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((i + co.x / FLAP_W + .5) / len(TOOLS), (co.y + FLAP_H) / FLAP_H)
    mesh = bpy.data.meshes.new(f"Flap_{i}")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"Flap_{i}", mesh)
    kd.link(obj, col)
    mesh.materials.append(face)
    mesh.materials.append(back)
    for poly in mesh.polygons:
        poly.use_smooth = True
    mod = obj.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = FLAP_T
    mod.offset = -1
    mod.material_offset = 1
    mod.material_offset_rim = 1
    kd.apply_modifiers(obj)
    obj.location = (SLOT_X[i], FLAP_TOP, z)
    # The stud that holds it shut, near its free edge.
    stud = part("sphere", f"Flap_{i}_Stud", (.0026,), (0, float(flap_bottom(0)) + .008, .0006), brass)
    stud.scale = (1, 1, .55)
    stud.parent = obj
    return obj


FRONT_CELL = (256, 128)


def front_atlas(path: Path, nor_path: Path) -> tuple[Path, Path]:
    """The pocket fronts' leather, one cell each in a row (their UVs): the same tanned patch
    hide as the flaps, a shade darker, worn at the edges; its own relief from the scan."""
    scan, nscan = leather_scan("diff"), leather_scan("nor_gl")
    sh, sw = scan.shape[:2]
    tw, th = kd.tex_size("brown_leather")
    cw, ch = FRONT_CELL
    fw, fh = FLAP_W - .004, PANEL_H + .006
    atlas = np.ones((ch, cw * len(TOOLS), 4), dtype=np.float32)
    normals = np.ones((ch, cw * len(TOOLS), 3), dtype=np.float32)
    U, V = np.meshgrid((np.arange(cw) + .5) / cw, (np.arange(ch) + .5) / ch)
    X, Y = (U - .5) * fw, V * fh
    rng = np.random.default_rng(13)
    for i in range(len(TOOLS)):
        tx = (((X + i * .211 + .3) / tw) % 1 * (sw - 1)).astype(int)
        ty = (((Y + i * .093 + .2) / th) % 1 * (sh - 1)).astype(int)
        img = scan[ty, tx] * np.array([.72, .53, .37], dtype=np.float32)
        img = img * .85 + img.mean(axis=2, keepdims=True) * .15
        img *= (.85 + .25 * rng.random((1, 1)).astype(np.float32))[:, :, None]
        dist = np.minimum.reduce([X + fw / 2, fw / 2 - X, Y, fh - Y])
        img *= (1 - .55 * np.exp(-np.maximum(dist, 0) / .003))[:, :, None]
        # The mouth's edge, handled: darker, a little burnished.
        img *= (1 - .3 * np.exp(-np.maximum(fh - Y, 0) / .002))[:, :, None]
        atlas[:, i * cw:(i + 1) * cw, :3] = np.clip(img, 0, 1)
        normals[:, i * cw:(i + 1) * cw] = normal_from(nscan[ty, tx], np.zeros_like(X), fw / cw, fh / ch)
    image = bpy.data.images.new("ToolRoll_Fronts", cw * len(TOOLS), ch, alpha=False)
    image.pixels.foreach_set(atlas.ravel())
    image.filepath_raw = str(path)
    image.file_format = "JPEG"
    image.save()
    save_data_image("ToolRoll_Fronts_Normal", normals, nor_path)
    return path, nor_path


def pocket_front(i: int, mat, z: float) -> bpy.types.Object:
    """Hidden pocket i's front: a strip of leather over the pocket's lower part, sewn down on
    its sides and bottom, a little full across, its mouth (top edge) lifted open."""
    px0, px1, py0, py1 = hidden_pocket(SLOT_X[i])
    x0, x1, y0, y1 = px0 - .004, px1 + .004, py0 - .006, py0 + PANEL_H
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, ny = 16, 8
    rows = []
    for j in range(ny + 1):
        t = j / ny
        row = []
        for k in range(nx + 1):
            u = k / nx
            x, y = x0 + (x1 - x0) * u, y0 + (y1 - y0) * t
            full = math.sin(math.pi * u) ** .7 * (.0007 + .0005 * t)
            row.append(bm.verts.new((x, y, z + full + .0004 * t ** 3)))
        rows.append(row)
    for j in range(ny):
        for k in range(nx):
            f = bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
            for loop in f.loops:
                co = loop.vert.co
                # Its cell in the fronts' atlas.
                loop[uv_layer].uv = ((i + (co.x - x0) / (x1 - x0)) / len(TOOLS), (co.y - y0) / (y1 - y0))
    mesh = bpy.data.meshes.new(f"Roll_PocketFront_{i}")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"Roll_PocketFront_{i}", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    solidify(obj, PANEL_T)
    return obj


def front_stitches(mat, z_top: float) -> bpy.types.Object:
    """The pocket fronts' seams: down each side and along the bottom, on top of the leather."""
    bm = bmesh.new()
    rng = random.Random(53)
    for sx in SLOT_X:
        px0, px1, py0, py1 = hidden_pocket(sx)
        x0, x1, y0, y1 = px0 - .0015, px1 + .0015, py0 - .0035, py0 + PANEL_H - .002
        for (ax, ay), (bx, by) in (((x0, y1), (x0, y0)), ((x0, y0), (x1, y0)), ((x1, y0), (x1, y1))):
            n = max(int(math.hypot(bx - ax, by - ay) / .0055), 1)
            for k in range(n):
                tt = (k + .5 + rng.uniform(-.15, .15)) / n
                x, y = ax + (bx - ax) * tt, ay + (by - ay) * tt
                angle = math.atan2(by - ay, bx - ax) + rng.uniform(-.12, .12)
                dash(bm, x, y, z_top + .0003, rng.uniform(.0028, .0036), .0011, angle)
    mesh = bpy.data.meshes.new("Roll_FrontStitches")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Roll_FrontStitches", mesh)
    kd.link(obj, col)
    mesh.materials.append(mat)
    return obj


def bake_ao(obj: bpy.types.Object, size=(2048, 1024), distance: float = .03) -> np.ndarray:
    """Ambient occlusion baked in obj's UVs (Cycles): the creases, the pocket mouths, the
    ground under the tools. Rows bottom up, as the albedo is laid out."""
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = distance
    image = bpy.data.images.new(f"AO_{obj.name}", size[0], size[1], alpha=False, float_buffer=True)
    original = [slot.material for slot in obj.material_slots]
    temp = []
    for slot in obj.material_slots:
        m = slot.material.copy()
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
        slot.material = m
        temp.append(m)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="AO", margin=8, use_clear=True)
    px = np.empty(size[0] * size[1] * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    for slot, m in zip(obj.material_slots, original):
        slot.material = m
    for m in temp:
        bpy.data.materials.remove(m)
    bpy.data.images.remove(image)
    return px.reshape(size[1], size[0], 4)[:, :, 0].copy()


def place_tool(index: int, model: bpy.types.Object) -> bpy.types.Object:
    """Under an empty at the slot, the tool's handle end at the empty's origin, tip toward the far edge."""
    key, width, length, _ = TOOLS[index]
    bpy.context.view_layer.update()
    lo, hi = bbox(model)
    holder = bpy.data.objects.new(f"Tool_{index}", None)
    kd.link(holder, col)
    handle_y = TIP_Y - length
    holder.location = (SLOT_X[index], handle_y, 0)
    holder["kd_tool"] = key
    bpy.context.view_layer.update()
    # Rest it on the leather: centred across its slot, handle end at the origin.
    lift = surface_z(SLOT_X[index], handle_y + length / 2) + .0005
    model.location += Vector((SLOT_X[index] - (lo.x + hi.x) / 2, handle_y - lo.y, lift - lo.z))
    bpy.context.view_layer.update()
    world = model.matrix_world.copy()
    model.parent = holder
    model.matrix_world = world
    return holder


def ph_tool(asset: str, length: float, extra_roll: float = 0.0, flip: bool = False, drop: str = "") -> bpy.types.Object:
    root = kd.import_ph(asset, col)
    # Some models come with extras (the dagger's scabbard): leave them out.
    for o in list(root.children_recursive):
        if drop and drop in o.name.lower():
            bpy.data.objects.remove(o)
    lay_flat(root, length, extra_roll, flip)
    return root


# ---------------------------------------------------------------------- build

albedo = leather_albedo(WORK / "toolroll_leather.jpg", size=(4096, 2048))
leather = leather_material(albedo, normal=WORK / "toolroll_leather_nor.jpg", rough=WORK / "toolroll_leather_rough.jpg")
outer_leather = leather_material(leather_albedo(WORK / "toolroll_leather_outer.jpg", size=(2048, 1024), outer=True), "ToolRoll_Leather_Outer")
thread = kd.pbr("Roll_Thread", colour=(.13, .09, .06), roughness=.55)   # tarred linen
tie_leather = kd.pbr("Roll_TieLeather", "brown_leather", tint=(.22, .15, .1))
# The flesh side of the hide, under a flap: suede, pale and dry.
suede = kd.pbr("Roll_Suede", "brown_leather", tint=(.4, .3, .22), roughness=1.0, normal_strength=.25)

base = grid_mesh("Roll_Base", 258, 132, (X0, X1), (Y0, Y1), surface_z, jitter_edges=.0025)
base.data.materials.append(leather)
solidify(base, BASE_T)
end = rolled_end(outer_leather)   # the outside leather: no pocket marks on the rolled end
tie_path = [(X0 - .02, .06 + .03 * math.sin(k * .5), .0015) for k in range(1)]
tie_path = [(X0 - .015 - k * .012, .05 + .025 * math.sin(k * .45) - k * .003, .0016) for k in range(16)]
tie = ribbon("Roll_Tie", tie_path, .016, .003, tie_leather)
tie2 = ribbon("Roll_Tie2", [(X0 - .015 - k * .011, -.04 - .02 * math.sin(k * .4 + 1) + k * .002, .0016) for k in range(13)], .016, .003, tie_leather)
buckle = part("torus", "Roll_Buckle", (.012, .0022), (tie_path[-1][0] - .008, tie_path[-1][1], .004), dark_iron)
buckle.scale = (1.0, .75, 1.0)
edge = binding(leather)
rolled = closed_roll(outer_leather, tie_leather)

models = [
    ph_tool("ornate_medieval_dagger", TOOLS[0][2], drop="scabbard"),
    stiletto(),
    ph_tool("fish_knife", TOOLS[2][2]),
    lockpicks(),
    ph_tool("crowbar_01", TOOLS[4][2], extra_roll=math.pi / 2),
    skeleton_key(),
    ph_tool("flathead_screwdriver", TOOLS[6][2]),
    # Handle first into its pocket, the head out by its tag (as a hammer goes in a roll).
    ph_tool("cross_pein_hammer", TOOLS[7][2], flip=True),
]
# Flip any Poly Haven tool whose handle ended up at the tip end (set after the first preview).
FLIP = set(json.loads((WORK / "flip.json").read_text())) if (WORK / "flip.json").exists() else set()
for index in FLIP:
    m = models[index]
    m.rotation_euler.z += math.pi
holders = [place_tool(i, m) for i, m in enumerate(models)]
fit_pockets(holders)
pocket = grid_mesh("Roll_Pocket", 258, 46, (X0 + .004, X1 - .004), (POCKET_Y0, POCKET_Y1), pocket_z, jitter_edges=.0015)
pocket.data.materials.append(leather)
solidify(pocket, .003)
sew = stitches(thread)
studs = rivets(dark_iron)
# The flaps: over the flattened strip, clear of its highest point; the page lays each
# pocket's slip at SLIP_Z, under its flap.
strip_top = max(surface_z(x, y) for x in np.linspace(X0 + .02, X1 - .02, 120) for y in np.linspace(FLAP_TOP - FLAP_H, FLAP_TOP, 16))
# Layered up from the leather: the cloth (laid by the page), the pocket front, the flap.
SLIP_Z = strip_top + .0008
FRONT_Z = SLIP_Z + .0011
FRONT_TOP = FRONT_Z + PANEL_T + .0012
FLAP_Z = FRONT_TOP + .0007 + FLAP_T
front_albedo, front_normal = front_atlas(WORK / "toolroll_fronts.jpg", WORK / "toolroll_fronts_nor.jpg")
front_leather = leather_material(front_albedo, "ToolRoll_Fronts", normal=front_normal)
front_leather.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .6
fronts = [pocket_front(i, front_leather, FRONT_Z) for i in range(len(TOOLS))]
front_sew = front_stitches(thread, FRONT_TOP)
flap_face = leather_material(flap_atlas(WORK / "toolroll_flaps.jpg"), "ToolRoll_Flaps", normal=WORK / "toolroll_flaps_nor.jpg")
flap_face.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .62
flaps = [flap(i, flap_face, suede, FLAP_Z) for i in range(len(TOOLS))]

# Shadow where light cannot reach: baked into the leather's albedo (with the flaps out of the
# way, as they are when one is opened). The base and the pocket band share the albedo's UVs:
# each is baked alone, the band's own shadow kept where the band lies.
kd.use_gpu()
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
for f in flaps:
    f.hide_render = True
ao_base = bake_ao(base)
ao_band = bake_ao(pocket)
for f in flaps:
    f.hide_render = False
ao = ao_base.copy()
bh, bw_ = ao.shape
yy = (np.arange(bh) + .5) / bh * D + Y0
xx = (np.arange(bw_) + .5) / bw_ * W + X0
band = ((yy > POCKET_Y0) & (yy < POCKET_Y1))[:, None] & ((xx > X0 + .004) & (xx < X1 - .004))[None, :]
ao[band] = ao_band[band]
ao = np.repeat(np.repeat(ao, 2, axis=0), 2, axis=1)
albedo_image = leather.node_tree.nodes["Albedo"].image
aw, ah = albedo_image.size
apx = np.empty(aw * ah * 4, dtype=np.float32)
albedo_image.pixels.foreach_get(apx)
apx = apx.reshape(ah, aw, 4)
apx[:, :, :3] *= (.3 + .7 * np.clip(ao[:ah, :aw], 0, 1) ** .9)[:, :, None]
albedo_image.pixels.foreach_set(apx.ravel())
albedo_image.filepath_raw = str(albedo)
albedo_image.file_format = "JPEG"
albedo_image.save()

roll = bpy.data.objects.new("ToolRoll", None)
kd.link(roll, col)
for o in [base, pocket, end, sew, studs, tie, tie2, buckle, edge, rolled, *holders, *fronts, front_sew, *flaps]:
    o.parent = roll

OUT_JSON.write_text(json.dumps({
    "size": [W, D], "pocket": [POCKET_Y0, POCKET_Y1],
    # The flaps (Flap_i, origin on the hinge) and their hidden pockets: the page opens a flap and
    # lays the skill's slip in its pocket. markY: the flap's middle, which the table frames.
    "flap": {"w": FLAP_W, "h": FLAP_H, "lip": FLAP_LIP, "top": round(FLAP_TOP, 4), "slipZ": round(SLIP_Z, 4),
             "pocket": [round(v, 4) for v in hidden_pocket(0)[2:]],
             # The pocket front: from below the pocket to its mouth (y), its top (z); the cloth tucks under it.
             "front": [round(hidden_pocket(0)[2] - .006, 4), round(hidden_pocket(0)[2] + PANEL_H, 4)], "frontZ": round(FRONT_Z, 4),
             # Where the table's camera looks once a flap is open: the middle of the cloth that shows.
             "focusY": round((hidden_pocket(0)[3] + hidden_pocket(0)[2] + PANEL_H) / 2, 4)},
    "markY": round(FLAP_TOP - FLAP_H * .5, 4),
    "tools": [{"key": TOOLS[i][0], "x": round(SLOT_X[i], 4), "handleY": round(TIP_Y - TOOLS[i][2], 4), "width": TOOLS[i][1], "length": TOOLS[i][2]} for i in range(len(TOOLS))],
}, indent=2))

if PREVIEW:
    kd.use_gpu()
    scene.render.engine = "CYCLES"
    kd.world_hdri("warm_bar", .8)
    table = kd.box("Preview_Table", (1.4, .9, .02), (-.7, -.45, -.02), kd.pbr("Preview_Wood", "wood_table_worn", tint=(.5, .4, .32)), col)
    kd.area("Key", (0, -.1, 1.2), (.6, .6), 60, (1, .8, .6))
    kd.render_preview(WORK / "preview_top.jpg", cam_loc=(0, -.05, 1.05), look_at=(0, 0, 0), lens=42, samples=48, res=(1600, 900))
    kd.render_preview(WORK / "preview_angle.jpg", cam_loc=(.15, -.75, .45), look_at=(0, .02, 0), lens=40, samples=48, res=(1600, 900))
    # The flaps up close, one opened.
    flaps[3].rotation_euler.x = -2.2   # open: the free edge lifts up and over toward the tool
    kd.render_preview(WORK / "preview_flaps.jpg", cam_loc=(SLOT_X[3], FLAP_TOP - .2, .24), look_at=(SLOT_X[3], FLAP_TOP - .04, 0), lens=45, samples=48, res=(1600, 900))
    flaps[3].rotation_euler.x = 0
    # The hammer close (it is the thickest tool: where it meets the leather).
    kd.render_preview(WORK / "preview_hammer.jpg", cam_loc=(SLOT_X[7] - .2, -.32, .16), look_at=(SLOT_X[7], -.02, .005), lens=50, samples=48, res=(1600, 900))
    # The crowbar's claw, the tallest thing under a pocket.
    kd.render_preview(WORK / "preview_crowbar.jpg", cam_loc=(SLOT_X[4] + .12, -.12, .2), look_at=(SLOT_X[4], .14, .01), lens=50, samples=48, res=(1600, 900))
    kd.render_preview(WORK / "preview_crowbar_side.jpg", cam_loc=(SLOT_X[4] - .25, .16, .06), look_at=(SLOT_X[4], .15, .012), lens=50, samples=48, res=(1600, 900))
    # The tied roll on its own (set down at the start of the story): the mark on top.
    flat = [base, pocket, end, sew, studs, tie, tie2, buckle, edge, *holders, *fronts, front_sew, *flaps]
    for o in flat:
        o.hide_render = True
    kd.render_preview(WORK / "preview_closed.jpg", cam_loc=(X1 + .18, -.3, .34), look_at=(X1, 0, .04), lens=45, samples=48, res=(1600, 900))
    for o in flat:
        o.hide_render = False
    table.select_set(False)
    bpy.data.objects.remove(table)

kd.export_glb(OUT_GLB, [roll])
print("KD wrote", OUT_GLB, OUT_JSON)
