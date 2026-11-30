"""The title crow: an original vector silhouette, wings raised and fingered.

python tools/textures/make_crow_mask.py
  -> public/crow-mask.svg            (used as a CSS mask: the city shows through the crow)
  -> artifacts/visual-reviews/crow_mask_preview.png

Built from feather primitives rather than drawn freehand: each primary,
secondary, covert and tail feather is a tapered, slightly curved vane, so the
edge carries real plumage detail at full-screen size. The body is centred on
the viewBox centre, which is where the scroll zoom flies into the crow.
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
W, H = 2300, 1200
CX, CY = W / 2, H / 2  # body centre = zoom anchor
rng = random.Random(4)
shapes: list[list[tuple[float, float]]] = []


def feather(base, angle_deg, length, width, bend=0.0, blunt=3.0, notch=False):
    """Vane from base along angle. blunt: high = rounded tip, low = pointed.
    bend curves it sideways (+ = toward the vane's right)."""
    a = math.radians(angle_deg)
    d = (math.cos(a), -math.sin(a))  # screen y points down
    n = (-d[1], d[0])
    left, right = [], []
    steps = 28
    for i in range(steps + 1):
        t = i / steps
        prof = width * max(0.0, 1 - t ** blunt) ** .5 * (.72 + .28 * (1 - t))
        if notch and t > .45:  # emarginated primaries: the outer vane steps in
            prof *= .58 + .42 * max(0.0, 1 - (t - .45) / .2)
        off = bend * length * t * t
        cx = base[0] + d[0] * length * t + n[0] * off
        cy = base[1] + d[1] * length * t + n[1] * off
        left.append((cx + n[0] * prof / 2, cy + n[1] * prof / 2))
        right.append((cx - n[0] * prof / 2, cy - n[1] * prof / 2))
    shapes.append(left + right[::-1])


def bezier(p0, p1, p2, t):
    return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])


def wing(side: int):
    """side = -1 left wing, +1 right wing (mirror image)."""
    def P(x, y):
        return (CX + side * x, CY + y)

    def ang(deg):  # authored for the left wing (180 = straight out)
        return deg if side < 0 else 180 - deg

    shoulder, ctrl, wrist = P(70, -95), P(250, -360), P(455, -330)
    hand_tip = P(560, -300)
    # Leading edge: a thick arm band, rounded at the wrist.
    top, bot = [], []
    for i in range(41):
        t = i / 40
        x, y = bezier(shoulder, ctrl, wrist, t)
        thick = 120 * (1 - t) + 60 * t
        top.append((x, y - thick * .3))
        bot.append((x + side * 10 * t, y + thick * .7))
    shapes.append(top + bot[::-1])
    feather(wrist, ang(178), 120, 70, blunt=4)  # carpal joint and hand bones
    # Secondaries: broad, round-tipped, overlapping -> a scalloped trailing edge.
    for i in range(12):
        t = .02 + .93 * i / 11
        base = bezier(shoulder, ctrl, wrist, t)
        base = (base[0], base[1] + 30)
        length = 240 + 40 * math.sin(t * math.pi) + rng.uniform(-6, 6)
        feather(base, ang(252 - 34 * t), length, 96, bend=side * .03, blunt=7)
    # Two covert rows smooth the arm into the secondaries.
    for row, (ln, wd, drop) in enumerate(((165, 92, 20), (110, 84, 8))):
        for i in range(12):
            t = .02 + .93 * i / 11
            base = bezier(shoulder, ctrl, wrist, t)
            feather((base[0], base[1] + drop), ang(250 - 32 * t), ln + rng.uniform(-5, 5), wd, blunt=6)
    # Primaries: seven, fanned from the hand; the outer five part into fingers.
    for i in range(7):
        f = i / 6
        bx, by = bezier(wrist, P(510, -330), hand_tip, f)
        angle = ang(228 - 78 * f)
        length = 330 + 150 * math.sin(f * math.pi * .75) + rng.uniform(-6, 6)
        width = 78 - 18 * f
        feather((bx, by + 20 - 15 * f), angle, length, width, bend=side * (.04 + .03 * f), blunt=3.2, notch=i >= 2)


# Body: deep chest, broad at the shoulders, tapering to the vent.
body = []
for i in range(90):
    a = 2 * math.pi * i / 90
    s_ = math.sin(a)
    rx = 132 * (1 - .32 * max(0, s_)) * (1 + .12 * max(0, -s_))
    ry = 250 if s_ > 0 else 210
    body.append((CX + rx * math.cos(a), CY + 20 + ry * s_))
shapes.append(body)
# Head in profile, looking right: flat crown, steep forehead, heavy bill.
HEAD_UP = -125  # a raised head on a long neck clears the wings' leading edges
head = [(-82, -150), (-92, -200), (-74, -246), (-34, -272), (12, -276), (48, -262), (70, -244),
        (92, -238), (150, -224), (186, -206), (200, -192), (192, -187), (176, -189), (140, -184),
        (96, -184), (78, -172), (62, -150)]
def chaikin(poly, rounds=3):
    """Corner-cutting: turns the authored outline into a smooth curve."""
    for _ in range(rounds):
        out = []
        for i in range(len(poly)):
            (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
            out += [(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1), (.25 * x0 + .75 * x1, .25 * y0 + .75 * y1)]
        poly = out
    return poly


# Keep the bill tip sharp: smooth the head, then re-add the tip points.
shapes.append(chaikin([(CX + x, CY + y + HEAD_UP) for x, y in head]))
shapes.append([(CX + x, CY + y + HEAD_UP) for x, y in ((150, -224), (186, -206), (200, -192), (192, -187), (176, -189), (140, -186))])
# Neck: tapers from the nape and throat into broad shoulders.
shapes.append(chaikin([(CX - 70, CY - 205 + HEAD_UP), (CX + 40, CY - 205 + HEAD_UP), (CX + 78, CY - 160 + HEAD_UP),
                       (CX + 96, CY - 70), (CX + 130, CY - 10), (CX - 130, CY - 10), (CX - 100, CY - 80),
                       (CX - 88, CY - 160 + HEAD_UP)], 2))
# Throat hackles: shaggy points under the bill, a raven's tell.
for i in range(6):
    feather((CX + 70 - i * 13, CY - 165 + i * 4 + HEAD_UP), 255 + i * 5, 70 - i * 5, 28, blunt=1.6)
# Tail: graduated, round-ended fan.
for i in range(11):
    f = i / 10 - .5
    feather((CX + f * 70, CY + 180), 270 - f * 64, 290 - abs(f) * 70, 74, bend=f * .05, blunt=6)
wing(-1)
wing(1)

# ------------------------------------------------------------------ output
# One <path> per shape: in a single compound path, overlapping subpaths with
# opposite winding would cancel and cut slivers out of the silhouette.
paths = "".join('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y in poly) + 'Z"/>' for poly in shapes)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><g fill="#000">{paths}</g></svg>'
(ROOT / "public" / "crow-mask.svg").write_text(svg, encoding="utf-8")

img = Image.new("RGB", (W, H), (233, 224, 204))
dr = ImageDraw.Draw(img)
for poly in shapes:
    dr.polygon(poly, fill=(10, 10, 12))
img.save(ROOT / "artifacts" / "visual-reviews" / "crow_mask_preview.png")
print("crow mask", len(shapes), "shapes", len(svg) // 1024, "KB")
