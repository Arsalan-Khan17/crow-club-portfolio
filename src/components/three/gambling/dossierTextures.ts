import * as THREE from "three";
import { contact, education, experience, languages } from "@/data/dossier";
import { family, finish } from "./cardTexture";
import { bloodstain, burnEdges, fibres, foxing, handLine, seeded, wornInk } from "./agedPaper";
import { profile } from "@/data/profile";

/**
 * Canvas artwork for the physical ledger and the visiting card (Ledger3D,
 * VisitingCard3D). Everything is drawn from src/data/dossier.ts, so the CV is
 * the single source; the web fonts are read from the page (next/font).
 */

export const PAGE_W = 900, PAGE_H = 1200;
export const CARD_W = 1024, CARD_H = 680;
const INK = "#1e160e", BROWN = "#7a5a30", GOLD = "#c9a45c";
/** The ledger's inks: iron-gall brown-black, a faded brown for headings, red for the clerk's marks. */
const GALL = "#2b1a0b", SEPIA = "#6b4520", RED_INK = "#93301c";

let crow: Promise<HTMLImageElement> | null = null;
/** The title-card crow (public/crow-mask.svg), for emblems. */
export function crowEmblem() {
  crow ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = "/crow-mask.svg";
  });
  return crow;
}

export function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return [element, element.getContext("2d")!] as const;
}

const GRAIN_TILE = 256;
const grainTiles = new Map<number, [HTMLCanvasElement, HTMLCanvasElement]>();
/**
 * Two noise tiles for an amount: one of lights (to add), one of darks (to multiply), made
 * once per amount from the same seeded sequence the per-pixel version used.
 */
function grainTiles_(amount: number) {
  let tiles = grainTiles.get(amount);
  if (tiles) return tiles;
  const [light, l] = canvas(GRAIN_TILE, GRAIN_TILE), [dark, d] = canvas(GRAIN_TILE, GRAIN_TILE);
  const up = l.createImageData(GRAIN_TILE, GRAIN_TILE), down = d.createImageData(GRAIN_TILE, GRAIN_TILE);
  let state = amount * 9301 + 49297;
  for (let i = 0; i < up.data.length; i += 4) {
    state = (state * 9301 + 49297) % 233280;
    const n = (state / 233280 - .5) * amount;
    // Lights: added as they are ("lighter"). Darks: multiplied, 1 - n/255 on a mid tone.
    up.data[i] = up.data[i + 1] = Math.max(n, 0); up.data[i + 2] = Math.max(n, 0) * .8; up.data[i + 3] = 255;
    const m = Math.max(-n, 0) * 255 / 140;
    down.data[i] = down.data[i + 1] = 255 - m; down.data[i + 2] = 255 - m * .8; down.data[i + 3] = 255;
  }
  l.putImageData(up, 0, 0);
  d.putImageData(down, 0, 0);
  tiles = [light, dark];
  grainTiles.set(amount, tiles);
  return tiles;
}

/**
 * Deterministic noise so pages and leather look made, not flat: a tiled noise pattern laid on
 * in two composited fills (the canvas does it on the GPU), rather than reading back and
 * rewriting every pixel, which held the main thread for seconds across the table's papers.
 * Assumes an opaque canvas (every caller fills it first).
 */
export function grain(context: CanvasRenderingContext2D, width: number, height: number, amount: number, seed: number) {
  const [light, dark] = grainTiles_(amount);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  // The seed shifts the tile, so neighbouring papers do not share a grain.
  const shift = (seed * 7919) % GRAIN_TILE;
  context.translate(-shift, -((seed * 104729) % GRAIN_TILE));
  for (const [tile, mode] of [[light, "lighter"], [dark, "multiply"]] as const) {
    context.globalCompositeOperation = mode;
    context.fillStyle = context.createPattern(tile, "repeat")!;
    context.fillRect(0, 0, width + GRAIN_TILE, height + GRAIN_TILE);
  }
  context.restore();
}

/** Emblem tinted to a colour (the SVG is black on transparent). */
function emblem(context: CanvasRenderingContext2D, image: HTMLImageElement | null, x: number, y: number, width: number, colour: string) {
  if (!image) return;
  const height = width * 1200 / 2300;
  const [tmp, t] = canvas(Math.ceil(width), Math.ceil(height));
  t.drawImage(image, 0, 0, width, height);
  t.globalCompositeOperation = "source-in";
  t.fillStyle = colour;
  t.fillRect(0, 0, width, height);
  context.drawImage(tmp, x, y);
}

export function wrap(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number) {
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (context.measureText(test).width > width && line) {
      context.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else line = test;
  }
  if (line) context.fillText(line, x, y);
  return y + lineHeight;
}

export function tracked(context: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  for (const ch of text) {
    context.fillText(ch, x, y);
    x += context.measureText(ch).width + spacing;
  }
}

/**
 * A ledger leaf, old: yellowed and foxed, a tide mark or two, fibres, edges
 * browned by hands, ruled by hand in faded ink with a double red margin. The
 * page functions write on the ink layer returned here; bound() lays it into
 * the paper (wornInk: wandering, specked, bled) and returns the texture.
 */
const leaves = new WeakMap<HTMLCanvasElement, { paper: HTMLCanvasElement; seed: number }>();
/** Each leaf's aged paper, made once per seed (the ledger is rebuilt as fonts and the crow load). */
const sheets = new Map<number, HTMLCanvasElement>();
function agedLeaf(seed: number) {
  const [sheet, p] = canvas(PAGE_W, PAGE_H);
  const g = p.createLinearGradient(0, 0, PAGE_W * .4, PAGE_H);
  g.addColorStop(0, "#e9d6a8");
  g.addColorStop(.55, "#dcc290");
  g.addColorStop(1, "#cdae78");
  p.fillStyle = g;
  p.fillRect(0, 0, PAGE_W, PAGE_H);
  // Uneven tone, as old rag paper has.
  const r = seeded(seed);
  for (let i = 0; i < 14; i += 1) {
    const x = r() * PAGE_W, y = r() * PAGE_H, rad = 120 + r() * 260, tone = r() < .5 ? "120, 80, 30" : "245, 232, 200";
    const blot = p.createRadialGradient(x, y, 0, x, y, rad);
    blot.addColorStop(0, `rgba(${tone}, ${.05 + r() * .07})`);
    blot.addColorStop(1, `rgba(${tone}, 0)`);
    p.fillStyle = blot;
    p.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  fibres(p, PAGE_W, PAGE_H, seed + 1, 900, [90, 60, 25], .1);
  foxing(p, PAGE_W, PAGE_H, seed + 3, 70);
  // Ruled by hand: faded lines that wander a little, a double rule under the head, a double red margin.
  p.strokeStyle = "rgba(110, 70, 45, .2)";
  p.lineWidth = 1.4;
  for (let y = 170, k = 0; y < PAGE_H - 60; y += 52, k += 1) handLine(p, 40, y, PAGE_W - 40, y, seed * 31 + k, .9);
  p.strokeStyle = "rgba(110, 70, 45, .32)";
  handLine(p, 40, 132, PAGE_W - 40, 132, seed * 7, .7);
  handLine(p, 40, 138, PAGE_W - 40, 138, seed * 7 + 1, .7);
  p.strokeStyle = "rgba(150, 52, 35, .42)";
  p.lineWidth = 1.8;
  handLine(p, 96, 40, 96, PAGE_H - 40, seed * 13, 1);
  handLine(p, 103, 40, 103, PAGE_H - 40, seed * 13 + 1, 1);
  grain(p, PAGE_W, PAGE_H, 16, seed);
  return sheet;
}
function paper(seed: number) {
  if (!sheets.has(seed)) sheets.set(seed, agedLeaf(seed));
  const [sheet, p] = canvas(PAGE_W, PAGE_H);
  p.drawImage(sheets.get(seed)!, 0, 0);
  const [element, c] = canvas(PAGE_W, PAGE_H);
  leaves.set(element, { paper: sheet, seed });
  return [element, c] as const;
}

/** Lay a page's ink into its paper, age the whole, and make the texture. */
function bound(ink: HTMLCanvasElement) {
  const leaf = leaves.get(ink);
  if (!leaf) return finish(ink);
  const p = leaf.paper.getContext("2d")!;
  p.globalCompositeOperation = "multiply";
  p.drawImage(wornInk(ink, leaf.seed, { wobble: .9, erode: 1.4, bleed: .6 }), 0, 0);
  p.globalCompositeOperation = "source-over";
  // Blood dried on a corner of a leaf or two: someone turned these pages with cut hands.
  if (leaf.seed === 3) bloodstain(p, PAGE_W - 120, PAGE_H - 130, 34, 51, Math.PI * 1.15);
  if (leaf.seed === 13) bloodstain(p, PAGE_W - 110, 118, 26, 57, Math.PI * .8);
  burnEdges(p, PAGE_W, PAGE_H, leaf.seed + 5, [95, 55, 18], 60, .42);
  // Gutter shadow along the spine edge (left), as in a bound book.
  const shade = p.createLinearGradient(0, 0, 90, 0);
  shade.addColorStop(0, "rgba(60, 35, 10, .38)");
  shade.addColorStop(1, "rgba(60, 35, 10, 0)");
  p.fillStyle = shade;
  p.fillRect(0, 0, 90, PAGE_H);
  return finish(leaf.paper);
}

/** A clerk's asterisk in red ink: three crossed strokes. */
function asterisk(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.lineWidth = 3;
  c.lineCap = "round";
  for (let k = 0; k < 3; k += 1) {
    const a = k * Math.PI / 3 + .2;
    c.beginPath(); c.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size); c.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size); c.stroke();
  }
}

const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
const NUMBER = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight"];

/** Index of the ledger: every house, and the schooling folio; `current` marked. */
export function contentsPage(current: number) {
  const [element, c] = paper(3);
  const text = family("--font-sans"), display = family("--font-display");
  c.fillStyle = SEPIA;
  c.font = `600 24px ${text}`;
  tracked(c, "FOLIO III", 130, 110, 8);
  c.fillStyle = GALL;
  c.font = `92px ${display}`;
  c.fillText("Jobs taken", 126, 205);
  const rows = [...experience.map((e) => [e.years, e.mark]), [education[0]?.years ?? "", "Schooling"]];
  rows.forEach(([years, mark], index) => {
    const y = 330 + index * 118;
    c.fillStyle = index === current ? GALL : "#4e3b24";
    c.font = `italic 26px ${text}`;
    c.fillText(years, 140, y - 30);
    c.font = `50px ${display}`;
    c.fillText(mark, 140, y + 24);
    if (index < current) {
      // A house already read: ticked off in the clerk's red, just past its name.
      const x = 140 + c.measureText(mark).width + 26;
      c.strokeStyle = RED_INK;
      c.lineWidth = 3.2;
      c.lineCap = "round";
      handLine(c, x, y + 4, x + 12, y + 20, 90 + index, .8);
      handLine(c, x + 12, y + 20, x + 38, y - 22, 95 + index, 1.1);
    }
    if (index === current) {
      // The clerk's mark against the open house: a red asterisk in the margin, the name underscored.
      c.strokeStyle = RED_INK;
      asterisk(c, 66, y + 8, 13);
      c.lineWidth = 2.6;
      handLine(c, 136, y + 38, 140 + c.measureText(mark).width + 10, y + 36, 70 + index, 1.6);
    }
  });
  c.fillStyle = SEPIA;
  c.font = `italic 30px ${text}`;
  c.fillText("Five years, four houses.", 130, PAGE_H - 90);
  return bound(element);
}

/** One house per page. */
export function jobPage(index: number) {
  const entry = experience[index];
  const [element, c] = paper(11 + index);
  const text = family("--font-sans"), display = family("--font-display");
  c.fillStyle = SEPIA;
  c.font = `italic 28px ${text}`;
  c.fillText(`The ${ORDINAL[index] ?? index + 1} house of ${NUMBER[experience.length] ?? experience.length}`, 130, 110);
  c.font = `italic 34px ${text}`;
  c.fillText(entry.years, 130, 200);
  c.fillStyle = GALL;
  c.font = `96px ${display}`;
  let y = wrap(c, entry.mark, 126, 300, PAGE_W - 200, 96);
  c.fillStyle = "#4a3a26";
  c.font = `italic 36px ${text}`;
  y = wrap(c, entry.role, 130, y - 20, PAGE_W - 200, 46);
  // A rule under the house, drawn by hand, with a flourish at its end.
  c.strokeStyle = "rgba(60, 38, 16, .6)";
  c.lineWidth = 2;
  handLine(c, 130, y, PAGE_W - 120, y, 90 + index, 1.2);
  c.beginPath();
  c.moveTo(PAGE_W - 120, y);
  c.bezierCurveTo(PAGE_W - 92, y - 22, PAGE_W - 70, y + 12, PAGE_W - 96, y + 14);
  c.stroke();
  c.fillStyle = GALL;
  c.font = `36px ${text}`;
  wrap(c, entry.take, 130, y + 70, PAGE_W - 200, 54);
  return bound(element);
}

/** The schooling folio, with the tongues spoken. */
export function schoolPage() {
  const [element, c] = paper(29);
  const text = family("--font-sans"), display = family("--font-display");
  const entry = education[0];
  c.fillStyle = SEPIA;
  c.font = `600 24px ${text}`;
  tracked(c, "FOLIO IV", 130, 110, 8);
  c.fillStyle = INK;
  c.font = `76px ${display}`;
  let y = wrap(c, "Where the trade was learned", 126, 210, PAGE_W - 190, 80);
  c.fillStyle = BROWN;
  c.font = `italic 34px ${text}`;
  c.fillText(entry?.years ?? "", 130, y + 30);
  c.fillStyle = INK;
  c.font = `66px ${display}`;
  y = wrap(c, entry?.school ?? "", 126, y + 120, PAGE_W - 190, 70);
  c.fillStyle = "#4a3a26";
  c.font = `italic 40px ${text}`;
  c.fillText(entry?.award ?? "", 130, y);
  c.fillStyle = BROWN;
  c.font = `600 24px ${text}`;
  tracked(c, "TONGUES", 130, y + 160, 8);
  c.fillStyle = GALL;
  c.font = `36px ${text}`;
  languages.forEach((language, i) => c.fillText(language, 130, y + 220 + i * 54));
  return bound(element);
}

/**
 * A crow feather, tooled into leather or drawn: the vane as a long leaf, the
 * shaft down it, barbs raking back. Pointing along +x from (x, y), rotated.
 */
function feather(c: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number) {
  const width = len * .2;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(len * .14, 0);
  c.quadraticCurveTo(len * .5, -width * 1.15, len, -width * .1);
  c.quadraticCurveTo(len * .55, width * 1.05, len * .14, 0);
  c.stroke();
  c.beginPath(); c.moveTo(0, 0); c.lineTo(len * .98, 0); c.stroke();
  c.beginPath();
  for (let t = .22; t < .92; t += .09) {
    const bx = len * t, h = width * Math.sin(Math.PI * (t - .14) / .86) * .85;
    c.moveTo(bx, 0); c.lineTo(bx + len * .09, -h);
    c.moveTo(bx, 0); c.lineTo(bx + len * .09, h);
  }
  c.stroke();
  c.restore();
}

/** Blind tooling: the impression pressed dark, its far edge catching a little light. */
function tooled(c: CanvasRenderingContext2D, draw: () => void) {
  c.save();
  c.lineWidth = 2.2;
  c.strokeStyle = "rgba(0, 0, 0, .6)";
  c.translate(1.6, 1.8);
  draw();
  c.translate(-2.4, -2.6);
  c.lineWidth = 1.2;
  c.strokeStyle = "rgba(255, 214, 150, .16)";
  draw();
  c.restore();
}

/** Letters round a circle, centred on its top (or, upright, on its bottom). */
function arcText(c: CanvasRenderingContext2D, label: string, cx: number, cy: number, radius: number, spacing: number, bottom = false) {
  const widths = [...label].map((ch) => c.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w + spacing, -spacing) / radius;
  let a = bottom ? Math.PI / 2 + total / 2 : -Math.PI / 2 - total / 2;
  [...label].forEach((ch, i) => {
    const half = widths[i] / 2 / radius;
    a += bottom ? -half : half;
    c.save();
    c.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    c.rotate(bottom ? a - Math.PI / 2 : a + Math.PI / 2);
    c.fillText(ch, -widths[i] / 2, 0);
    c.restore();
    a += bottom ? -(half + spacing / radius) : half + spacing / radius;
  });
}

/**
 * The ledger's cover, the Crow Club's own: black-brown hide, scuffed; a border
 * of crow feathers blind-tooled between gilt rules, a gilt crow in each corner;
 * the great crow in a gilt roundel lettered with the club's words; the title.
 */
export function coverTexture(image: HTMLImageElement | null) {
  const [element, c] = canvas(PAGE_W, PAGE_H);
  const display = family("--font-display"), text = family("--font-sans");
  const g = c.createRadialGradient(PAGE_W * .45, PAGE_H * .4, 80, PAGE_W * .5, PAGE_H * .5, PAGE_H * .78);
  g.addColorStop(0, "#3b2316");
  g.addColorStop(1, "#150a05");
  c.fillStyle = g;
  c.fillRect(0, 0, PAGE_W, PAGE_H);
  grain(c, PAGE_W, PAGE_H, 30, 5);
  fibres(c, PAGE_W, PAGE_H, 9, 420, [210, 170, 120], .07);   // scuffs
  // Gilt rules: outer pair, inner rule; the feather band between.
  c.strokeStyle = GOLD;
  c.lineWidth = 4;
  c.strokeRect(40, 40, PAGE_W - 80, PAGE_H - 80);
  c.lineWidth = 1.5;
  c.strokeRect(52, 52, PAGE_W - 104, PAGE_H - 104);
  c.strokeRect(124, 124, PAGE_W - 248, PAGE_H - 248);
  const band = 88, len = 58;
  tooled(c, () => {
    for (let x = 150; x < PAGE_W - 150; x += 52) { feather(c, x, band, len, -.12); feather(c, PAGE_W - x, PAGE_H - band, len, Math.PI - .12); }
    for (let y = 150; y < PAGE_H - 150; y += 52) { feather(c, PAGE_W - band, y, len, Math.PI / 2 - .12); feather(c, band, PAGE_H - y, len, -Math.PI / 2 - .12); }
  });
  // A gilt crow in each corner square.
  for (const [x, y] of [[88, 88], [PAGE_W - 88, 88], [88, PAGE_H - 88], [PAGE_W - 88, PAGE_H - 88]]) emblem(c, image, x - 34, y - 18, 68, GOLD);
  // The roundel: the great crow in a double gilt ring, the club's words round it.
  const cx = PAGE_W / 2, cy = 470;
  c.strokeStyle = GOLD;
  c.lineWidth = 3;
  c.beginPath(); c.arc(cx, cy, 262, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1.2;
  c.beginPath(); c.arc(cx, cy, 250, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(cx, cy, 300, 0, Math.PI * 2); c.stroke();
  c.fillStyle = GOLD;
  c.font = `600 26px ${text}`;
  arcText(c, "NO MOURNERS  ·  NO FUNERALS", cx, cy, 272, 5);
  arcText(c, "THE CROW CLUB  ·  KETTERDAM", cx, cy, 290, 5, true);
  tooled(c, () => { for (let k = 0; k < 12; k += 1) feather(c, cx + Math.cos(k * Math.PI / 6) * 214, cy + Math.sin(k * Math.PI / 6) * 214, 34, k * Math.PI / 6 + Math.PI / 2); });
  emblem(c, image, cx - 200, cy - 112, 400, GOLD);
  // The title, in foil.
  c.textAlign = "center";
  c.fillStyle = GOLD;
  c.font = `128px ${display}`;
  foil(c, "Ledger", cx, 900);
  c.font = `italic 34px ${text}`;
  c.fillText("of jobs taken, and the houses that paid", cx, 958);
  c.font = `600 22px ${text}`;
  c.fillText("EAST STAVE", cx, 1040);
  c.textAlign = "left";
  return finish(element);
}

/** Ornamental gold frame: double rule with flourished, diamond-tipped corners. */
function ornateFrame(c: CanvasRenderingContext2D, width: number, height: number, inset: number, colour: string) {
  c.strokeStyle = colour;
  c.lineWidth = 3;
  c.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  c.lineWidth = 1.2;
  c.strokeRect(inset + 12, inset + 12, width - (inset + 12) * 2, height - (inset + 12) * 2);
  for (const [x, y, sx, sy] of [[inset, inset, 1, 1], [width - inset, inset, -1, 1], [inset, height - inset, 1, -1], [width - inset, height - inset, -1, -1]]) {
    c.save();
    c.translate(x, y);
    c.scale(sx, sy);
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 44, 0, Math.PI / 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 30, 0, Math.PI / 2);
    c.stroke();
    c.fillStyle = colour;
    c.translate(22, 22);
    c.beginPath();
    c.moveTo(0, -9); c.lineTo(9, 0); c.lineTo(0, 9); c.lineTo(-9, 0); c.closePath();
    c.fill();
    c.restore();
  }
}

/** Rule with a diamond at its centre. */
function divider(c: CanvasRenderingContext2D, cx: number, y: number, half: number, colour: string) {
  c.strokeStyle = colour;
  c.fillStyle = colour;
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(cx - half, y); c.lineTo(cx - 14, y); c.moveTo(cx + 14, y); c.lineTo(cx + half, y); c.stroke();
  c.beginPath(); c.moveTo(cx, y - 7); c.lineTo(cx + 8, y); c.lineTo(cx, y + 7); c.lineTo(cx - 8, y); c.closePath(); c.fill();
}

/** Foil text: a dark under-print and a light top edge read as pressed gold. */
function foil(c: CanvasRenderingContext2D, text: string, x: number, y: number) {
  const fill = c.fillStyle;
  c.fillStyle = "rgba(0, 0, 0, .7)";
  c.fillText(text, x + 2, y + 3);
  c.fillStyle = "#f3dc9e";
  c.fillText(text, x - 1, y - 1);
  c.fillStyle = fill;
  c.fillText(text, x, y);
}

function centred(c: CanvasRenderingContext2D, text: string, y: number, spacing = 0) {
  if (!spacing) {
    c.fillText(text, (CARD_W - c.measureText(text).width) / 2, y);
    return;
  }
  const width = [...text].reduce((sum, ch) => sum + c.measureText(ch).width + spacing, -spacing);
  tracked(c, text, (CARD_W - width) / 2, y, spacing);
}

/** Black card stock with a linen grain and a soft vignette. */
const CARD_SCALE = 2; // card art is drawn in CARD_W x CARD_H units at twice the pixels
function cardStock(seed: number) {
  const [element, c] = canvas(CARD_W * CARD_SCALE, CARD_H * CARD_SCALE);
  c.scale(CARD_SCALE, CARD_SCALE);
  const g = c.createRadialGradient(CARD_W / 2, CARD_H * .45, 60, CARD_W / 2, CARD_H / 2, CARD_W * .7);
  g.addColorStop(0, "#1a1612");
  g.addColorStop(1, "#080706");
  c.fillStyle = g;
  c.fillRect(0, 0, CARD_W, CARD_H);
  c.strokeStyle = "rgba(255, 240, 210, .025)";
  for (let y = 0; y < CARD_H; y += 3) { c.beginPath(); c.moveTo(0, y); c.lineTo(CARD_W, y); c.stroke(); }
  grain(c, CARD_W * CARD_SCALE, CARD_H * CARD_SCALE, 7, seed);
  return [element, c] as const;
}

/** The download line sits after the contact rows. */
const DOSSIER_ROW = { label: "Dossier", value: "the full CV, as a PDF", href: profile.cv.href };
/** Row layout on the card face (canvas px), shared with the click handler. */
export const CARD_ROWS = [...contact.filter((line) => !line.href.includes("google.com/maps")), DOSSIER_ROW]
  .map((line, i) => ({ ...line, top: 424 + i * 58, bottom: 424 + i * 58 + 50 }));

/** Visiting card, face: black stock, gold foil, the crow crest, gothic letters. */
export function cardFront(image: HTMLImageElement | null) {
  const [element, c] = cardStock(7);
  const display = family("--font-display"), text = family("--font-sans");
  ornateFrame(c, CARD_W, CARD_H, 22, GOLD);
  emblem(c, image, CARD_W / 2 - 90, 50, 180, GOLD);
  c.fillStyle = "#c2a266";
  c.font = `600 20px ${text}`;
  centred(c, "THE CROW CLUB  ·  EAST STAVE  ·  KETTERDAM", 168, 5);
  c.fillStyle = GOLD;
  c.font = `118px ${display}`;
  const name = profile.name;
  foil(c, name, (CARD_W - c.measureText(name).width) / 2, 280);
  c.fillStyle = "#efe2c2";
  c.font = `italic 34px ${text}`;
  centred(c, profile.role, 332);
  c.font = `28px ${display}`;
  c.fillStyle = "#c2a266";
  centred(c, profile.base.replace(" · ", "  ·  "), 372);
  divider(c, CARD_W / 2, 400, 320, GOLD);
  for (const row of CARD_ROWS) {
    c.fillStyle = GOLD;
    c.font = `40px ${display}`;
    c.fillText(row.label, 290 - c.measureText(row.label).width, row.top + 38);
    const dossier = row.label === "Dossier";
    c.fillStyle = dossier ? "#f6e2ad" : "#f4ead3";
    c.font = dossier ? `italic 38px ${text}` : `38px ${text}`;
    c.fillText(row.value, 316, row.top + 38);
  }
  return finish(element);
}

/** Visiting card, back: the crest large, and the motto. */
/**
 * The card's back. With a hand (a font family), as on the tavern table (/table):
 * the crest smaller, and a note in his own hand under it, in a pale ink on the black.
 */
export function cardBack(image: HTMLImageElement | null, hand?: string) {
  const [element, c] = cardStock(9);
  const display = family("--font-display"), text = family("--font-sans");
  ornateFrame(c, CARD_W, CARD_H, 22, GOLD);
  if (hand) {
    emblem(c, image, CARD_W / 2 - 150, 66, 300, GOLD);
    c.fillStyle = GOLD;
    c.font = `50px ${display}`;
    const motto = "No mourners. No funerals.";
    foil(c, motto, (CARD_W - c.measureText(motto).width) / 2, 290);
    c.fillStyle = "#a88a52";
    c.font = `600 16px ${text}`;
    centred(c, "THE CROW CLUB", 334, 8);
    divider(c, CARD_W / 2, 372, 150, "rgba(201, 164, 92, .55)");
    // Written across the card a little aslant, the second line set in from the first.
    c.save();
    c.translate(CARD_W / 2, 470);
    c.rotate(-.035);
    c.fillStyle = "rgba(232, 222, 200, .86)";
    c.font = `italic 50px ${hand}`;
    c.textAlign = "center";
    c.fillText("Ask for me at the Crow Club.", -10, 0);
    c.fillText("Bring a job worth the risk.", 22, 66);
    c.font = `italic 40px ${hand}`;
    c.textAlign = "right";
    c.fillText("A. K.", 330, 134);
    c.restore();
    return finish(element);
  }
  emblem(c, image, CARD_W / 2 - 230, 110, 460, GOLD);
  c.fillStyle = GOLD;
  c.font = `64px ${display}`;
  const motto = "No mourners. No funerals.";
  foil(c, motto, (CARD_W - c.measureText(motto).width) / 2, 540);
  c.fillStyle = "#a88a52";
  c.font = `600 18px ${text}`;
  centred(c, "THE CROW CLUB", 600, 8);
  return finish(element);
}

export const ENVELOPE_W = 1024, ENVELOPE_H = 700;
/** Where the flap meets: the wax seal (WaxSeal3D) is set here, in 3D. */
export const ENVELOPE_SEAL = { x: ENVELOPE_W / 2, y: 300 };
/** The dossier: a parchment envelope, its flap meeting where the seal goes (the seal itself is 3D: WaxSeal3D). */
export function envelopeTexture() {
  const [element, c] = canvas(ENVELOPE_W, ENVELOPE_H);
  const display = family("--font-display"), text = family("--font-sans");
  const g = c.createLinearGradient(0, 0, ENVELOPE_W, ENVELOPE_H);
  g.addColorStop(0, "#e9dab6");
  g.addColorStop(1, "#cdb68a");
  c.fillStyle = g;
  c.fillRect(0, 0, ENVELOPE_W, ENVELOPE_H);
  grain(c, ENVELOPE_W, ENVELOPE_H, 14, 21);
  // The flap: a shaded V from the top corners to the seal.
  const seal = ENVELOPE_SEAL;
  c.fillStyle = "rgba(90, 60, 25, .14)";
  c.beginPath(); c.moveTo(0, 0); c.lineTo(ENVELOPE_W, 0); c.lineTo(seal.x, seal.y + 20); c.closePath(); c.fill();
  c.strokeStyle = "rgba(90, 60, 25, .45)";
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(6, 6); c.lineTo(seal.x, seal.y + 20); c.lineTo(ENVELOPE_W - 6, 6); c.stroke();
  c.strokeStyle = "rgba(90, 60, 25, .3)";
  c.strokeRect(4, 4, ENVELOPE_W - 8, ENVELOPE_H - 8);
  c.fillStyle = INK;
  c.font = `78px ${display}`;
  const title = "The full dossier";
  c.fillText(title, (ENVELOPE_W - c.measureText(title).width) / 2, 500);
  c.fillStyle = BROWN;
  c.font = `italic 30px ${text}`;
  const sub = `${profile.name} · curriculum vitae · take it`;
  c.fillText(sub, (ENVELOPE_W - c.measureText(sub).width) / 2, 560);
  return finish(element);
}

export function disposeAll(textures: (THREE.Texture | null | undefined)[]) {
  for (const texture of textures) texture?.dispose();
}
