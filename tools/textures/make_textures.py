"""Generate the few bespoke textures the photographic library cannot supply.

python tools/textures/make_textures.py
  -> assets/build/tex/window_lit_atlas.png   (4x2 lit interiors, emissive)
  -> assets/build/tex/crow_club_sign.png     (hanging sign board)
  -> public/textures/chip_*.png              (poker chip face + edge)
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "assets" / "build" / "tex"
PUBLIC = ROOT / "public" / "textures"
BUILD.mkdir(parents=True, exist_ok=True)
PUBLIC.mkdir(parents=True, exist_ok=True)


def lit_window_atlas() -> None:
    cw, ch, cols, rows = 256, 384, 4, 2
    atlas = Image.new("RGB", (cw * cols, ch * rows))
    rng = random.Random(7)
    for i in range(cols * rows):
        cell = Image.new("RGB", (cw, ch))
        px = cell.load()
        # Warm interior lit by a lamp at a random spot; colour temperature varies.
        lx, ly = rng.uniform(.2, .8) * cw, rng.uniform(.25, .7) * ch
        warmth = rng.uniform(0, 1)
        base = (1.0, .62 + .1 * warmth, .30 + .12 * warmth)
        level = rng.uniform(.55, 1.0)
        for y in range(ch):
            for x in range(cw):
                d = math.hypot((x - lx) / cw, (y - ly) / ch)
                k = level * (0.22 + 0.9 * math.exp(-d * d * 7.5))
                px[x, y] = tuple(int(min(255, 255 * c * k)) for c in base)
        draw = ImageDraw.Draw(cell, "RGBA")
        # Interior silhouettes: a shelf, a picture frame or a hanging lamp.
        kind = i % 4
        if kind == 0:
            for s in range(4):
                yy = int(ch * (.35 + s * .14))
                draw.rectangle((int(cw * .55), yy, cw, yy + 6), fill=(30, 16, 8, 200))
        elif kind == 1:
            draw.rectangle((int(cw * .2), int(ch * .22), int(cw * .55), int(ch * .45)), outline=(40, 22, 10, 210), width=7)
        elif kind == 2:
            draw.line((int(lx), 0, int(lx), int(ly) - 20), fill=(25, 14, 8, 220), width=3)
            draw.ellipse((int(lx) - 26, int(ly) - 24, int(lx) + 26, int(ly) + 6), fill=(255, 214, 150, 255))
        else:
            draw.rectangle((0, int(ch * .78), cw, ch), fill=(28, 15, 8, 190))
        # Curtains: one or both sides, deep red/ochre folds, drawn to varying widths.
        curtain = rng.choice([(92, 26, 22), (110, 70, 28), (60, 40, 30), (120, 96, 70)])
        for side in (0, 1):
            if rng.random() < .25:
                continue
            width = int(cw * rng.uniform(.18, .38))
            for x in range(width):
                fold = .55 + .45 * math.sin(x / width * math.pi * rng.uniform(3, 6)) ** 2
                c = tuple(int(v * fold * level * 1.1) + 8 for v in curtain)
                xx = x if side == 0 else cw - 1 - x
                draw.line((xx, 0, xx, ch), fill=c + (235,))
        cell = cell.filter(ImageFilter.GaussianBlur(1.2))
        # Glazing bars: small Georgian panes (the frame's mullion and rails are
        # modelled; these subdivide each sash into a 4 x 6 grid of crown glass).
        bars = ImageDraw.Draw(cell)
        for k in (1, 3):
            x = int(cw * k / 4)
            bars.line((x, 0, x, ch), fill=(18, 12, 8), width=5)
        for k in range(1, 6):
            y = int(ch * k / 6)
            bars.line((0, y, cw, y), fill=(18, 12, 8), width=5)
        atlas.paste(cell, ((i % cols) * cw, (i // cols) * ch))
    atlas.save(BUILD / "window_lit_atlas.png")


def _font(size: int, bold=False):
    for name in ("georgiab.ttf" if bold else "georgia.ttf", "times.ttf", "DejaVuSerif.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def crow_sign() -> None:
    w, h = 1024, 512
    rng = random.Random(3)
    img = Image.new("RGB", (w, h), (34, 22, 14))
    d = ImageDraw.Draw(img)
    for y in range(h):  # wood grain
        g = int(10 * math.sin(y * .09 + math.sin(y * .013) * 4) + rng.uniform(-4, 4))
        d.line((0, y, w, y), fill=(34 + g, 22 + g // 2, 14 + g // 3))
    d.rectangle((18, 18, w - 18, h - 18), outline=(150, 118, 62), width=10)
    d.rectangle((40, 40, w - 40, h - 40), outline=(110, 84, 44), width=3)
    gold = (196, 158, 86)
    # Perched crow in profile, drawn as a single heraldic silhouette.
    crow = [(1.0, .30), (.87, .21), (.80, .12), (.72, .11), (.65, .17), (.60, .27), (.47, .31),
            (.33, .37), (.20, .46), (.0, .64), (.05, .69), (.24, .60), (.36, .63), (.50, .66),
            (.62, .64), (.71, .52), (.78, .38), (.86, .31)]
    ox, oy, sw, sh = w / 2 - 150, 70, 300, 230
    d.polygon([(ox + x * sw, oy + y * sh) for x, y in crow], fill=gold)
    for lx in (.55, .61):
        d.line((ox + lx * sw, oy + .64 * sh, ox + (lx + .01) * sw, oy + .86 * sh), fill=gold, width=7)
    d.line((ox + .38 * sw, oy + .86 * sh, ox + .80 * sw, oy + .86 * sh), fill=gold, width=9)
    d.ellipse((ox + .74 * sw - 6, oy + .19 * sh - 6, ox + .74 * sw + 6, oy + .19 * sh + 6), fill=(34, 22, 14))
    font = _font(92, bold=True)
    text = "THE CROW CLUB"
    tw = d.textlength(text, font=font)
    d.text(((w - tw) / 2, 330), text, font=font, fill=gold)
    img = img.filter(ImageFilter.GaussianBlur(.6))
    img.save(BUILD / "crow_club_sign.png")


def chips() -> None:
    palette = {"red": (128, 24, 30), "black": (22, 22, 24), "ivory": (214, 204, 182), "green": (24, 76, 52)}
    for name, c in palette.items():
        face = Image.new("RGB", (256, 256), c)
        d = ImageDraw.Draw(face)
        accent = (230, 222, 200) if name != "ivory" else (120, 26, 32)
        for k in range(8):  # edge spots seen on the face rim
            a = k * math.pi / 4
            x, y = 128 + 112 * math.cos(a), 128 + 112 * math.sin(a)
            d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=accent)
        d.ellipse((52, 52, 204, 204), outline=accent, width=4)
        d.ellipse((70, 70, 186, 186), fill=tuple(int(v * .86) for v in c))
        face.filter(ImageFilter.GaussianBlur(.7)).save(PUBLIC / f"chip_{name}_face.png")
        edge = Image.new("RGB", (512, 16), c)
        d = ImageDraw.Draw(edge)
        for k in range(8):
            x = k * 64 + 20
            d.rectangle((x, 0, x + 24, 16), fill=accent)
        edge.save(PUBLIC / f"chip_{name}_edge.png")


def water_normal() -> None:
    """Tileable ripple normal map: sum of sine waves whose wave vectors are
    integer multiples of the tile, so the pattern repeats seamlessly."""
    n = 512
    rng = random.Random(11)
    waves = []
    for _ in range(28):
        kx, ky = rng.randint(-9, 9), rng.randint(-9, 9)
        if kx == 0 and ky == 0:
            continue
        k = math.hypot(kx, ky)
        waves.append((kx, ky, rng.uniform(0, math.tau), .9 / k ** 1.25))
    img = Image.new("RGB", (n, n))
    px = img.load()
    for y in range(n):
        for x in range(n):
            u, v = x / n * math.tau, y / n * math.tau
            dx = dy = 0.0
            for kx, ky, ph, amp in waves:
                c = math.cos(kx * u + ky * v + ph) * amp
                dx += c * kx
                dy += c * ky
            nx_, ny_, nz_ = -dx * .05, -dy * .05, 1.0
            ln = math.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_)
            px[x, y] = tuple(int((c / ln * .5 + .5) * 255) for c in (nx_, ny_, nz_))
    img.save(PUBLIC / "water_normal.png")


if __name__ == "__main__":
    lit_window_atlas()
    crow_sign()
    chips()
    water_normal()
    print("textures written")
