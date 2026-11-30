"""Aged letterpress posters for the Crow Club room walls (original artwork).

python tools/textures/make_posters.py   (after tools/blender/render_crow_silhouette.py)
  -> assets/build/tex/poster_{wanted,club,motto,harbour}.png   RGBA, torn edges in alpha

Paper: layered value noise, foxing stains, edge darkening, fold creases.
Ink: system faces (Playbill, Elephant, Engravers MT, Baskerville, Rockwell
Condensed) printed with uneven pressure and slight mis-registration.
"""

from __future__ import annotations

import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
TEX = ROOT / "assets" / "build" / "tex"
FONTS = Path("C:/Windows/Fonts")
W, H = 1024, 1448  # ~1:1.414 (A-series)


def font(file: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(str(FONTS / file), size)
    except OSError:
        return ImageFont.truetype("georgia.ttf", size)


def noise(rng: np.random.Generator, w: int, h: int, octaves=(4, 16, 64, 256)) -> np.ndarray:
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    for o in octaves:
        small = rng.random((max(2, h * o // w), o)).astype(np.float32)
        layer = np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
        out += layer * amp
        total += amp
        amp *= .55
    return out / total


def paper(seed: int, tone=(214, 200, 166)) -> tuple[Image.Image, np.ndarray]:
    rng = np.random.default_rng(seed)
    n = noise(rng, W, H)
    fine = rng.random((H, W)).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    edge = np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]) / 90
    vign = np.clip(edge, 0, 1) ** .5
    shade = (.72 + .28 * n) * (.62 + .38 * vign) * (.96 + .04 * fine)
    # Foxing: scattered brown spots and a couple of water-stain tide lines.
    stains = np.ones((H, W), np.float32)
    for _ in range(rng.integers(12, 26)):
        cx, cy, r = rng.random() * W, rng.random() * H, rng.uniform(2, 9)
        stains *= 1 - .35 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r))
    for _ in range(2):
        cx, cy, r = rng.random() * W, rng.random() * H, rng.uniform(120, 300)
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
        stains *= 1 - .09 * np.exp(-((d - 1) ** 2) / .002) - .03 * (d < 1)
    rgb = np.stack([tone[0] * shade * stains, tone[1] * shade * stains ** 1.2, tone[2] * shade * stains ** 1.6], -1)
    # Fold creases: one horizontal, one vertical, light on one side, dark on the other.
    for axis, pos in ((0, H * rng.uniform(.45, .55)), (1, W * rng.uniform(.47, .53))):
        coord = yy if axis == 0 else xx
        d = coord - pos
        rgb *= (1 - .16 * np.exp(-(d / 2.2) ** 2) + .05 * np.exp(-((d - 4) / 3) ** 2))[..., None]
    # Torn, nibbled edge in alpha.
    rough = noise(rng, W, H, (32, 128, 512))
    alpha = np.clip((edge * 90 - 4 - rough * 22) / 3, 0, 1)
    corner = rng.integers(0, 4)  # one corner torn away
    cx, cy = [(0, 0), (W, 0), (0, H), (W, H)][corner]
    tear = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) - (rng.uniform(60, 140) + rough * 40)
    alpha *= np.clip(tear / 3, 0, 1)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    img.putalpha(Image.fromarray((alpha * 255).astype(np.uint8)))
    return img, n


class Press:
    """Print onto paper: draw on an ink mask, then multiply with uneven pressure."""

    def __init__(self, seed: int):
        self.mask = Image.new("L", (W, H), 0)
        self.d = ImageDraw.Draw(self.mask)
        self.rng = np.random.default_rng(seed + 1)

    def text(self, y: float, s: str, f: ImageFont.FreeTypeFont, tracking: float = 0, x: float | None = None) -> float:
        if tracking:
            widths = [self.d.textlength(ch, font=f) + tracking for ch in s]
            total = sum(widths) - tracking
            cx = (W - total) / 2 if x is None else x
            for ch, wd in zip(s, widths):
                self.d.text((cx, y), ch, font=f, fill=255)
                cx += wd
        else:
            tw = self.d.textlength(s, font=f)
            self.d.text(((W - tw) / 2 if x is None else x, y), s, font=f, fill=255)
        box = self.d.textbbox((0, y), s, font=f)
        return box[3]

    def rule(self, y: float, x0=90, x1=W - 90, width=4) -> None:
        self.d.rectangle((x0, y, x1, y + width), fill=255)

    def image(self, path: Path, box: tuple[int, int, int, int]) -> None:
        sil = Image.open(path).getchannel("A")
        sil = sil.crop(sil.getbbox())
        bw, bh = box[2] - box[0], box[3] - box[1]
        s = min(bw / sil.width, bh / sil.height)
        sil = sil.resize((int(sil.width * s), int(sil.height * s)), Image.LANCZOS)
        self.mask.paste(255, (box[0] + (bw - sil.width) // 2, box[1] + (bh - sil.height) // 2), sil)

    def onto(self, sheet: Image.Image, ink=(22, 17, 14), second: tuple | None = None) -> Image.Image:
        pressure = noise(self.rng, W, H, (8, 64, 256))
        speck = self.rng.random((H, W)).astype(np.float32)
        m = np.asarray(self.mask.filter(ImageFilter.GaussianBlur(.9)), np.float32) / 255
        m *= np.clip(.55 + .7 * pressure, 0, 1) * (speck > .06)
        rgb = np.asarray(sheet.convert("RGB"), np.float32)
        ink_arr = np.array(second or ink, np.float32)
        out = rgb * (1 - m[..., None] * .92) + ink_arr * m[..., None] * .92
        res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
        res.putalpha(sheet.getchannel("A"))
        return res


def wanted() -> None:
    sheet, _ = paper(11)
    p = Press(11)
    y = p.text(70, "BY ORDER OF THE MERCHANT COUNCIL", font("ENGR.TTF", 30), tracking=3)
    p.rule(y + 18, width=3)
    y = p.text(y + 20, "WANTED", font("PLAYBILL.TTF", 300), tracking=8)
    p.rule(y + 6, width=6)
    p.rule(y + 16, width=2)
    p.image(TEX / "crow_silhouette_side.png", (280, y + 44, 744, y + 384))
    p.d.rectangle((240, y + 30, 784, y + 400), outline=255, width=5)
    y += 430
    y = p.text(y, "THE THIEF CALLED", font("BASKVILL.TTF", 44), tracking=4)
    y = p.text(y + 6, "“THE CROW”", font("ELEPHNT.TTF", 104))
    y = p.text(y + 20, "for burglary, forgery & insolence", font("BASKVILL.TTF", 40))
    y = p.text(y + 4, "against the houses of the Geldstraat", font("BASKVILL.TTF", 40))
    p.rule(y + 30, x0=300, x1=W - 300, width=3)
    y = p.text(y + 40, "REWARD", font("PLAYBILL.TTF", 140), tracking=10)
    y = p.text(y + 6, "10,000 KRUGE", font("ROCCB___.TTF", 96), tracking=2)
    p.text(y + 30, "Information to the Stadwatch, Fifth Harbour", font("BASKVILL.TTF", 32))
    p.onto(sheet).save(TEX / "poster_wanted.png")


def club() -> None:
    sheet, _ = paper(23, tone=(206, 186, 150))
    p = Press(23)
    oxblood = Press(24)
    y = p.text(80, "EAST STAVE  -  KETTERDAM", font("ENGR.TTF", 32), tracking=5)
    y = p.text(y + 26, "THE", font("BASKVILL.TTF", 64), tracking=20)
    y = oxblood.text(y - 6, "CROW", font("ELEPHNT.TTF", 200), tracking=6)
    y = oxblood.text(y - 10, "CLUB", font("ELEPHNT.TTF", 200), tracking=24)
    p.rule(y + 26, width=3)
    p.image(TEX / "crow_silhouette_fly.png", (220, y + 46, 804, y + 290))
    y += 320
    p.rule(y, width=3)
    for line in ("MAKKER'S WHEEL", "THREE MEN TWIST", "HIGH-STAKES BRAG"):
        y = p.text(y + 22, line, font("ROCC____.TTF", 76), tracking=4)
    y = p.text(y + 34, "Fair odds. Long nights. No questions.", font("BASKVILL.TTF", 42))
    p.text(y + 30, "OPEN FROM DUSK", font("ENGR.TTF", 40), tracking=6)
    img = p.onto(sheet)
    img = oxblood.onto(img, second=(108, 22, 20))
    img.save(TEX / "poster_club.png")


def motto() -> None:
    sheet, _ = paper(37, tone=(196, 182, 150))
    p = Press(37)
    p.image(TEX / "crow_silhouette_side.png", (320, 110, 704, 470))
    y = p.text(520, "NO", font("PLAYBILL.TTF", 200), tracking=10)
    y = p.text(y - 6, "MOURNERS", font("PLAYBILL.TTF", 200), tracking=6)
    p.rule(y + 26, x0=200, x1=W - 200, width=5)
    y = p.text(y + 50, "NO", font("PLAYBILL.TTF", 200), tracking=10)
    p.text(y - 6, "FUNERALS", font("PLAYBILL.TTF", 200), tracking=6)
    p.onto(sheet, ink=(14, 12, 11)).save(TEX / "poster_motto.png")


def harbour() -> None:
    sheet, _ = paper(41, tone=(218, 206, 176))
    p = Press(41)
    y = p.text(70, "HARBOUR NOTICE", font("ROCCB___.TTF", 110), tracking=4)
    y = p.text(y + 10, "Sailings from the First & Fifth Harbours", font("BASKVILL.TTF", 44))
    p.rule(y + 24, width=4)
    p.rule(y + 34, width=2)
    y += 70
    rows = [("THE WRAITH", "Novyi Zem", "Fifth", "tide, 2nd bell"),
            ("FEROLIND", "Djerholm", "First", "dawn"),
            ("KAREVA", "Os Alta", "First", "noon"),
            ("THE VERHAAG", "Belendt", "Fifth", "dusk"),
            ("SILVER HERON", "Cofton", "First", "tide, 4th bell"),
            ("GULL'S WAGER", "Shriftport", "Fifth", "midnight")]
    hf, rf = font("ENGR.TTF", 24), font("BASKVILL.TTF", 36)
    for x, label in ((80, "VESSEL"), (330, "BOUND FOR"), (640, "BERTH"), (800, "SAILS")):
        p.text(y, label, hf, x=x)
    y += 50
    for vessel, dest, harbour_, when in rows:
        p.text(y, vessel, font("ROCC____.TTF", 44), x=80)
        p.text(y + 4, dest, rf, x=330)
        p.text(y + 4, harbour_, rf, x=640)
        p.text(y + 6, when, font("BASKVILL.TTF", 30), x=800)
        y += 84
        p.rule(y - 8, width=1)
    y += 30
    for line in ("Passage by contract only. Cargo to be declared",
                 "at the Customs House before the second bell.",
                 "Stowaways will be handed to the Stadwatch."):
        y = p.text(y, line, font("BASKVILL.TTF", 40)) + 12
    p.text(H - 170, "— BY AUTHORITY OF THE HARBOURMASTER —", font("ENGR.TTF", 26), tracking=2)
    p.onto(sheet).save(TEX / "poster_harbour.png")


if __name__ == "__main__":
    random.seed(1)
    for fn in (wanted, club, motto, harbour):
        fn()
        print("poster", fn.__name__)
