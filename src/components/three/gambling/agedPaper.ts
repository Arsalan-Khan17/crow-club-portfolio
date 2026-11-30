import { canvas } from "./dossierTextures";

/**
 * Age for canvas paper (the ledger's pages, the blueprints): foxing, tide
 * marks, fibres, browned edges and worn folds on the sheet, and ink that has
 * sat on rough paper a long time (wornInk): lines that wander a little, specks
 * gone from the strokes, a soft bleed into the fibres. Deterministic per seed.
 */

/** A small seeded generator, 0..1. */
export function seeded(seed: number) {
  let state = (seed * 9301 + 49297) % 233280;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

type RGB = readonly [number, number, number];
const rgba = ([r, g, b]: RGB, a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;

/** Foxing: small rust-brown spots, a few with a darker heart. */
export function foxing(c: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, colour: RGB = [120, 74, 30]) {
  const r = seeded(seed);
  for (let i = 0; i < count; i += 1) {
    const x = r() * w, y = r() * h, rad = 1.5 + r() * r() * 9;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(colour, .28 + r() * .3));
    g.addColorStop(1, rgba(colour, 0));
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** Tide marks: a spill dried in a ring, darker at its rim, a touch paler inside. */
export function tideMarks(c: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, rim: RGB, inside: RGB, insideAlpha = .05) {
  const r = seeded(seed);
  for (let i = 0; i < count; i += 1) {
    const x = w * (.1 + r() * .8), y = h * (.1 + r() * .8), rad = Math.min(w, h) * (.06 + r() * .12);
    c.fillStyle = rgba(inside, insideAlpha);
    c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
    // The rim: uneven, and broken where the spill dried thin.
    c.lineWidth = 1.2 + r() * 2;
    const squash = .75 + r() * .4, start = r() * Math.PI * 2;
    for (let k = 0; k < 72; k += 1) {
      if (r() < .3) continue;
      c.strokeStyle = rgba(rim, (.08 + r() * .14));
      c.beginPath();
      for (const t of [k, k + 1]) {
        const a = start + t / 72 * Math.PI * 2, wob = 1 + Math.sin(a * 5 + i) * .05 + Math.sin(a * 13 + i * 2) * .025;
        const px = x + Math.cos(a) * rad * wob, py = y + Math.sin(a) * rad * wob * squash;
        if (t === k) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    }
  }
}

/** Fibres: short faint strokes in the sheet. */
export function fibres(c: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, colour: RGB, alpha = .08) {
  const r = seeded(seed);
  c.lineWidth = 1;
  for (let i = 0; i < count; i += 1) {
    const x = r() * w, y = r() * h, a = r() * Math.PI, len = 4 + r() * 14;
    c.strokeStyle = rgba(colour, alpha * (.4 + r()));
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * len * .5 + (r() - .5) * 4, y + Math.sin(a) * len * .5, x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
  }
}

/** Browned, handled edges: an uneven band darkening in from every side, worst at the corners. */
export function burnEdges(c: CanvasRenderingContext2D, w: number, h: number, seed: number, colour: RGB, depth: number, strength = .5) {
  const r = seeded(seed);
  for (const [x0, y0, x1, y1] of [[0, 0, 0, h], [w, 0, w, h], [0, 0, w, 0], [0, h, w, h]]) {
    const n = 26;
    for (let k = 0; k <= n; k += 1) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, rad = depth * (.6 + r() * .9);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(colour, strength * (.5 + r() * .5)));
      g.addColorStop(1, rgba(colour, 0));
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const rad = depth * 2.2, g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(colour, strength));
    g.addColorStop(1, rgba(colour, 0));
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** A fold, worn: a pale scuffed line where the surface rubbed away, a thin shadow beside it. */
export function fold(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, worn: RGB, shadow: RGB) {
  const r = seeded(seed);
  const n = 60, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
  for (const [offset, width, colour, alpha] of [[0, 7, worn, .16], [0, 2.5, worn, .22], [3.5, 1.2, shadow, .3]] as const) {
    c.strokeStyle = rgba(colour, alpha);
    c.lineWidth = width;
    c.beginPath();
    for (let k = 0; k <= n; k += 1) {
      const t = k / n, j = (r() - .5) * 1.6;
      const px = x0 + dx * t + nx * (offset + j), py = y0 + dy * t + ny * (offset + j);
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
  }
}

/** A ruled line drawn by hand: it wanders a little along its length. */
export function handLine(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, amp = 1) {
  const r = seeded(seed), phase = r() * 6;
  const n = Math.max(8, Math.round(Math.hypot(x1 - x0, y1 - y0) / 24));
  const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  c.beginPath();
  for (let k = 0; k <= n; k += 1) {
    const t = k / n, off = (Math.sin(t * 7 + phase) * .6 + (r() - .5) * .5) * amp;
    const px = x0 + (x1 - x0) * t + nx * off, py = y0 + (y1 - y0) * t + ny * off;
    if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke();
}

/**
 * Ink that has lived on paper: the layer (drawn on transparent) wanders a
 * little (rows, then columns, shifted by a slow wave: no line stays machine
 * straight), loses specks from its strokes, and bleeds softly into the sheet.
 */
export function wornInk(layer: HTMLCanvasElement, seed: number, { wobble = 1, erode = 1, bleed = .7 } = {}) {
  const w = layer.width, h = layer.height, r = seeded(seed), phase = r() * 10, strip = 4;
  const [rows, cr] = canvas(w, h);
  for (let y = 0; y < h; y += strip) {
    const dx = (Math.sin(y / 97 + phase) + Math.sin(y / 31 + phase * 2) * .35) * wobble;
    cr.drawImage(layer, 0, y, w, strip, dx, y, w, strip);
  }
  const [cols, cc] = canvas(w, h);
  for (let x = 0; x < w; x += strip) {
    const dy = (Math.sin(x / 113 + phase) + Math.sin(x / 29 + phase * 3) * .35) * wobble;
    cc.drawImage(rows, x, 0, strip, h, x, dy, strip, h);
  }
  cc.globalCompositeOperation = "destination-out";
  cc.fillStyle = "#000";
  const specks = Math.round(w * h * erode / 700);
  for (let i = 0; i < specks; i += 1) {
    cc.globalAlpha = .2 + r() * .65;
    cc.beginPath(); cc.arc(r() * w, r() * h, .4 + r() * r() * 2.2, 0, Math.PI * 2); cc.fill();
  }
  cc.globalAlpha = 1;
  cc.globalCompositeOperation = "source-over";
  const [out, co] = canvas(w, h);
  co.filter = `blur(${bleed}px)`;
  co.drawImage(cols, 0, 0);
  co.filter = "none";
  co.globalAlpha = .82;
  co.drawImage(cols, 0, 0);
  co.globalAlpha = 1;
  return out;
}

/**
 * Dried blood on a corner: an irregular blot darker at its rim (it dried from
 * the edge), a smear dragged off it, a spatter of drops, and the ridges of a
 * thumb that pressed into it. Multiplied into the sheet.
 */
export function bloodstain(c: CanvasRenderingContext2D, x: number, y: number, size: number, seed: number, toward = 0) {
  const r = seeded(seed);
  c.save();
  c.globalCompositeOperation = "multiply";
  const a1 = r() * 6, a2 = r() * 6, n = 56;
  const blot = Array.from({ length: n }, (_, k) => {
    const t = k / n * Math.PI * 2, rr = size * (1 + .22 * Math.sin(3 * t + a1) + .12 * Math.sin(7 * t + a2) + (r() - .5) * .1);
    return [x + Math.cos(t) * rr, y + Math.sin(t) * rr * .85] as const;
  });
  const trace = () => { c.beginPath(); blot.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };
  const g = c.createRadialGradient(x, y, 0, x, y, size * 1.25);
  g.addColorStop(0, "rgba(160, 52, 34, .5)");
  g.addColorStop(.75, "rgba(118, 28, 18, .66)");
  g.addColorStop(1, "rgba(86, 16, 10, .78)");
  c.fillStyle = g;
  trace(); c.fill();
  c.strokeStyle = "rgba(70, 12, 8, .55)";
  c.lineWidth = 2.4;
  trace(); c.stroke();
  // A smear, dragged off toward the page's middle and thinning out.
  c.lineCap = "round";
  for (let i = 0; i < 4; i += 1) {
    const len = size * (1.4 + i * .5), wob = (r() - .5) * .5;
    c.strokeStyle = `rgba(120, 30, 18, ${.22 - i * .045})`;
    c.lineWidth = size * (.42 - i * .08);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(toward + wob) * len, y + Math.sin(toward + wob) * len); c.stroke();
  }
  // Spatter.
  for (let i = 0; i < 14; i += 1) {
    const a = r() * Math.PI * 2, d = size * (1.3 + r() * 1.8), rad = 1 + r() * r() * size * .14;
    c.fillStyle = `rgba(110, 24, 15, ${.45 + r() * .3})`;
    c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rad, 0, Math.PI * 2); c.fill();
  }
  // A thumb pressed into it: ridges, broken.
  const tx = x - Math.cos(toward) * size * 1.6, ty = y - Math.sin(toward) * size * 1.6, tilt = toward + 1.1;
  c.strokeStyle = "rgba(105, 22, 14, .32)";
  c.lineWidth = 1.5;
  for (let k = 1; k <= 9; k += 1) {
    const rx = size * .09 * k, ry = rx * 1.35;
    for (let seg = 0; seg < 10; seg += 1) {
      if (r() < .3) continue;
      const s0 = seg / 10 * Math.PI * 2, s1 = s0 + Math.PI * 2 / 10 * .8;
      c.beginPath(); c.ellipse(tx, ty, rx, ry, tilt, s0, s1); c.stroke();
    }
  }
  c.restore();
}
