import * as THREE from "three";
import { SHEETS, panels } from "@/data/plans";
import { family, finish } from "./cardTexture";
import { canvas, grain, tracked, wrap } from "./dossierTextures";
import { bloodstain, burnEdges, fibres, fold, foxing, seeded, wornInk } from "./agedPaper";
import { profile } from "@/data/profile";

/**
 * Canvas artwork for the plans (Blueprint3D; "blueprints" in the code): sheets
 * of old paper with one plan per project from src/data/plans.ts, drawn by
 * hand in sepia ink like a heist crew's survey of a building (walls hatched,
 * a compass rose), the first project's inside as its own sheet, plus the red wax-pencil
 * ring the hero marks each plan with. Folded and carried: worn at the folds,
 * foxed, a corner bloodied, the edges browned.
 */

export const SHEET_W = 2048, SHEET_H = 1067;
/** The notes under the title block that turn to the sheet before and after: [x0, y0, x1, y1], sheet px. */
export const TURN_NOTES = { prev: [1480, 206, 1640, 254], next: [1650, 206, 1968, 254] } as const;
const LINE = "#2c1a0b", FAINT = "rgba(44, 26, 11, .62)";
/** Walls: a band of hatching (set per sheet: a pattern belongs to a context). */
let WALL: string | CanvasPattern = LINE;
function hatch(c: CanvasRenderingContext2D) {
  const [tile, t] = canvas(12, 12);
  t.strokeStyle = LINE;
  t.lineWidth = 1.7;
  t.beginPath(); t.moveTo(-3, 15); t.lineTo(15, -3); t.moveTo(-3, 3); t.lineTo(3, -3); t.moveTo(9, 15); t.lineTo(15, 9); t.stroke();
  return c.createPattern(tile, "repeat") ?? LINE;
}

/** A compass rose, as a surveyor inks one: eight points, half of each filled, a ring, N. */
function compass(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, text: string) {
  c.save();
  c.translate(cx, cy);
  c.strokeStyle = LINE;
  c.fillStyle = LINE;
  c.lineWidth = 1.6;
  c.beginPath(); c.arc(0, 0, r * .7, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(0, 0, r * .6, 0, Math.PI * 2); c.stroke();
  for (let k = 0; k < 8; k += 1) {
    const a = k * Math.PI / 4 - Math.PI / 2, len = k % 2 ? r * .58 : r, half = k % 2 ? r * .08 : r * .14;
    const tip = [Math.cos(a) * len, Math.sin(a) * len], left = [Math.cos(a - Math.PI / 2) * half, Math.sin(a - Math.PI / 2) * half], right = [-left[0], -left[1]];
    c.beginPath(); c.moveTo(0, 0); c.lineTo(left[0], left[1]); c.lineTo(tip[0], tip[1]); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, 0); c.lineTo(right[0], right[1]); c.lineTo(tip[0], tip[1]); c.closePath(); c.stroke();
  }
  c.font = `600 34px ${text}`;
  c.textAlign = "center";
  c.fillText("N", 0, -r - 10);
  c.restore();
}

/** The rooms each plan surveys (by project name): the parts of the system, left to right, and the vault below. */
const SURVEYS: Record<string, { rooms: string[]; vault: string }> = {
  "Lantern": { rooms: ["Documents", "Index", "Answers"], vault: "RabbitMQ" },
  "Lantern Console": { rooms: ["Services", "Alerts", "On call"], vault: "Lantern search" },
  "Tidewater Clinic": { rooms: ["Patients", "API", "Staff"], vault: "Records" },
  "Atlas Travel": { rooms: ["Visitors", "Forms", "Admin · CMS"], vault: "MySQL" },
};
/** One plan: three rooms on a corridor, doors between them, a vault beneath. */
function survey(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rooms: string[], vault: string, text: string) {
  const wall = 7, roomW = (w - 40) / rooms.length, roomH = h * .56;
  c.strokeStyle = WALL;
  c.lineWidth = wall + 6;
  c.strokeRect(x, y, w, roomH);
  for (let i = 1; i < rooms.length; i += 1) {
    const wx = x + i * roomW + 20;
    // Wall with a doorway, and the door's swing.
    c.strokeStyle = WALL;
    c.lineWidth = wall + 6;
    c.beginPath(); c.moveTo(wx, y); c.lineTo(wx, y + roomH * .3); c.moveTo(wx, y + roomH * .62); c.lineTo(wx, y + roomH); c.stroke();
    c.strokeStyle = LINE;
    c.lineWidth = 2;
    c.beginPath(); c.arc(wx, y + roomH * .3, roomH * .32, Math.PI / 2, Math.PI / 2 + Math.PI / 2 * .9); c.stroke();
  }
  c.strokeStyle = LINE;
  // Vault under the middle room, reached by a stair.
  const vx = x + roomW * .75 + 20, vw = roomW * 1.5 - 40, vy = y + roomH + 46, vh = h - roomH - 46;
  c.setLineDash([16, 10]);
  c.lineWidth = 3;
  c.strokeRect(vx, vy, vw, vh);
  c.setLineDash([]);
  for (let s = 0; s < 6; s += 1) {
    c.beginPath(); c.moveTo(x + w / 2 - 30, y + roomH + 6 + s * 7); c.lineTo(x + w / 2 + 30, y + roomH + 6 + s * 7); c.stroke();
  }
  // The route: a dashed line with arrowheads from the street door through every room.
  c.setLineDash([10, 9]);
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(x - 30, y + roomH * .46);
  c.lineTo(x + w - roomW / 2, y + roomH * .46);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = LINE;
  for (let i = 0; i < rooms.length; i += 1) {
    const ax = x + (i + .5) * roomW + 10, ay = y + roomH * .46;
    c.beginPath(); c.moveTo(ax + 12, ay); c.lineTo(ax - 6, ay - 9); c.lineTo(ax - 6, ay + 9); c.closePath(); c.fill();
  }
  // Labels.
  c.font = `600 24px ${text}`;
  rooms.forEach((room, i) => {
    const label = room.toUpperCase();
    tracked(c, label, x + i * roomW + 20 + (roomW - 20 - c.measureText(label).width - label.length * 3) / 2, y + roomH * .24, 3);
  });
  const vaultLabel = vault.toUpperCase();
  tracked(c, vaultLabel, vx + (vw - c.measureText(vaultLabel).width - vaultLabel.length * 3) / 2, vy + vh / 2 + 9, 3);
}

/** Tracked capitals centred on cx (the current font). */
function centred(c: CanvasRenderingContext2D, label: string, cx: number, y: number, spacing: number) {
  tracked(c, label, cx - (c.measureText(label).width + label.length * spacing) / 2, y, spacing);
}

/** A room outline with doorways (gaps) centred on `door` in its left and/or right walls. */
function hall(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, door: number, left: boolean, right: boolean) {
  c.beginPath();
  c.moveTo(x, y); c.lineTo(x + w, y);
  c.moveTo(x, y + h); c.lineTo(x + w, y + h);
  for (const [wx, open] of [[x, left], [x + w, right]] as const) {
    c.moveTo(wx, y);
    if (open) { c.lineTo(wx, door - 34); c.moveTo(wx, door + 34); }
    c.lineTo(wx, y + h);
  }
  c.stroke();
}

/** the first project's inside, left plan: the street, the Keycloak gatehouse, the Angular front hall. */
function gate(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string) {
  const mid = y + h / 2;
  // The street: hatched cobbles down the left edge.
  c.save();
  c.beginPath(); c.rect(x, y, 110, h); c.clip();
  c.strokeStyle = FAINT;
  c.lineWidth = 1.5;
  for (let i = -h; i < 110; i += 14) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); c.stroke(); }
  c.restore();
  c.save();
  c.translate(x + 64, y + h - 16);
  c.rotate(-Math.PI / 2);
  c.fillStyle = LINE;
  c.font = `600 20px ${text}`;
  tracked(c, "THE STREET", 0, 0, 3);
  c.restore();
  // The gatehouse: towers at the corners, a portcullis in each gate.
  const gx = x + 160, gw = 220, gy = y + 28, gh = h - 56;
  c.strokeStyle = WALL;
  c.lineWidth = 13;
  hall(c, gx, gy, gw, gh, mid, true, true);
  c.strokeStyle = LINE;
  c.lineWidth = 4;
  for (const [tx, ty] of [[gx, gy], [gx + gw, gy], [gx, gy + gh], [gx + gw, gy + gh]]) c.strokeRect(tx - 16, ty - 16, 32, 32);
  c.lineWidth = 3;
  for (const px of [gx, gx + gw]) for (let k = -28; k <= 28; k += 8) { c.beginPath(); c.moveTo(px - 8, mid + k); c.lineTo(px + 8, mid + k); c.stroke(); }
  c.fillStyle = LINE;
  c.font = `600 24px ${text}`;
  centred(c, "KEYCLOAK", gx + gw / 2, gy + 56, 3);
  c.font = `600 18px ${text}`;
  centred(c, "SSO · RBAC", gx + gw / 2, gy + 86, 3);
  c.fillStyle = FAINT;
  centred(c, "EVERY DOOR ASKS", gx + gw / 2, gy + gh - 26, 2);
  // The front hall, open at the far end onto the rooms (the next plan).
  const hx = x + 460, hw = w - 460;
  c.strokeStyle = WALL;
  c.lineWidth = 13;
  hall(c, hx, gy, hw, gh, mid, true, true);
  c.strokeStyle = LINE;
  c.lineWidth = 2;
  for (let k = 0; k < 3; k += 1) for (const cy of [gy + 34, gy + gh - 34]) { c.beginPath(); c.arc(hx + 70 + k * 80, cy, 7, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = LINE;
  c.font = `600 24px ${text}`;
  centred(c, "FRONT HALL", hx + hw / 2, gy + 74, 3);
  c.font = `600 18px ${text}`;
  centred(c, "ANGULAR", hx + hw / 2, gy + gh - 52, 3);
  // The way in: street, gate, hall, and on to the rooms.
  c.setLineDash([10, 9]);
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x + 24, mid); c.lineTo(x + w + 36, mid); c.stroke();
  c.setLineDash([]);
  for (const ax of [x + 126, gx + gw / 2, hx + hw / 2, x + w + 36]) {
    c.beginPath(); c.moveTo(ax + 12, mid); c.lineTo(ax - 6, mid - 9); c.lineTo(ax - 6, mid + 9); c.closePath(); c.fill();
  }
}

/** the first project's inside, right plan: the service rooms, RabbitMQ tunnels, the AI pipeline vault and the report. */
function rooms(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string) {
  // The canal along the top: the public profiles come in by water.
  c.strokeStyle = FAINT;
  c.lineWidth = 2;
  for (const wy of [y + 6, y + 18]) {
    c.beginPath();
    for (let i = 0; i <= 180; i += 4) { const px = x + i, py = wy + Math.sin(i / 9) * 3; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
    c.stroke();
  }
  c.fillStyle = FAINT;
  c.font = `600 18px ${text}`;
  tracked(c, "BY WATER: DOCUMENTS", x + 196, y + 20, 3);
  // Twenty-two rooms, two rows of eleven, a water gate into the first.
  const cols = 11, rw = 470 / cols, rh = 55, ry = y + 40;
  c.strokeStyle = LINE;
  c.lineWidth = 2.5;
  for (let col = 1; col < cols; col += 1) { c.beginPath(); c.moveTo(x + col * rw, ry); c.lineTo(x + col * rw, ry + rh * 2); c.stroke(); }
  c.beginPath(); c.moveTo(x, ry + rh); c.lineTo(x + 470, ry + rh); c.stroke();
  c.strokeStyle = WALL;
  c.lineWidth = 11;
  c.strokeRect(x, ry, 470, rh * 2);
  c.strokeStyle = LINE;
  c.fillStyle = LINE;
  c.beginPath(); c.moveTo(x + rw / 2, ry + 12); c.lineTo(x + rw / 2 - 8, ry - 2); c.lineTo(x + rw / 2 + 8, ry - 2); c.closePath(); c.fill();
  // The tunnels: shafts down from the rooms to one passage into the vault.
  const ty = y + 180, vx = x + 530, vw = 150, vy = ry, vh = 150;
  c.setLineDash([8, 7]);
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x + 10, ty); c.lineTo(vx, ty); c.stroke();
  for (let col = 0; col < cols; col += 2) { c.beginPath(); c.moveTo(x + (col + .5) * rw, ry + rh * 2); c.lineTo(x + (col + .5) * rw, ty); c.stroke(); }
  // The vault: the AI pipeline.
  c.lineWidth = 3;
  c.strokeRect(vx, vy, vw, vh);
  c.setLineDash([]);
  c.beginPath(); c.moveTo(vx - 12, ty); c.lineTo(vx - 26, ty - 9); c.lineTo(vx - 26, ty + 9); c.closePath(); c.fill();
  c.font = `600 22px ${text}`;
  centred(c, "SEARCH", vx + vw / 2, vy + 62, 3);
  centred(c, "INDEX", vx + vw / 2, vy + 92, 3);
  // Out through the far wall: the report.
  const ey = vy + vh / 2;
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(vx + vw, ey); c.lineTo(x + w + 30, ey); c.stroke();
  c.beginPath(); c.moveTo(x + w + 42, ey); c.lineTo(x + w + 24, ey - 9); c.lineTo(x + w + 24, ey + 9); c.closePath(); c.fill();
  c.font = `600 16px ${text}`;
  centred(c, "ANSWERS", (vx + vw + x + w + 42) / 2, ey - 16, 3);
  c.font = `600 18px ${text}`;
  c.fillStyle = FAINT;
  tracked(c, "THE TUNNELS: RABBITMQ", x, y + 208, 3);
  c.fillStyle = LINE;
  tracked(c, "THE ROOMS: LARAVEL · DJANGO · DOCKER", x, y + 238, 3);
}

/** Each sheet's paper (before the drawing), made once (the sheets are rebuilt as fonts load). */
const prints = new Map<number, HTMLCanvasElement>();
function agedPrint(sheet: number) {
  // Heavy old paper, yellowed unevenly.
  const [print, b] = canvas(SHEET_W, SHEET_H);
  const g = b.createLinearGradient(0, 0, SHEET_W * .5, SHEET_H);
  g.addColorStop(0, "#e7d2a2");
  g.addColorStop(.55, "#d9bf8a");
  g.addColorStop(1, "#c8a970");
  b.fillStyle = g;
  b.fillRect(0, 0, SHEET_W, SHEET_H);
  const r = seeded(71 + sheet * 13);
  for (let i = 0; i < 22; i += 1) {
    const x = r() * SHEET_W, y = r() * SHEET_H, rad = 160 + r() * 420, tone = r() < .55 ? "120, 80, 30" : "246, 234, 205";
    const patch = b.createRadialGradient(x, y, 0, x, y, rad);
    patch.addColorStop(0, `rgba(${tone}, ${.05 + r() * .08})`);
    patch.addColorStop(1, `rgba(${tone}, 0)`);
    b.fillStyle = patch;
    b.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  fibres(b, SHEET_W, SHEET_H, 5 + sheet, 2600, [90, 60, 25], .1);
  grain(b, SHEET_W, SHEET_H, 18, 31 + sheet);
  return print;
}

/** One sheet of plans. */
export function blueprintTexture(sheet: number) {
  if (!prints.has(sheet)) prints.set(sheet, agedPrint(sheet));
  const [element, b] = canvas(SHEET_W, SHEET_H);
  b.drawImage(prints.get(sheet)!, 0, 0);
  const display = family("--font-display"), text = family("--font-sans");
  // The drawing goes on its own layer, worn before it is laid on the paper.
  const [layer, c] = canvas(SHEET_W, SHEET_H);
  WALL = hatch(c);
  compass(c, 1360, 138, 56, text);
  c.strokeStyle = LINE;
  c.lineWidth = 4;
  c.strokeRect(30, 30, SHEET_W - 60, SHEET_H - 60);
  c.lineWidth = 1.5;
  c.strokeRect(44, 44, SHEET_W - 88, SHEET_H - 88);
  // Title, and an engineer's title block in the corner.
  c.fillStyle = LINE;
  c.font = `96px ${display}`;
  c.fillText(SHEETS[sheet].title, 80, 150);
  c.fillStyle = FAINT;
  c.font = `italic 32px ${text}`;
  c.fillText(SHEETS[sheet].subtitle, 82, 202);
  c.strokeStyle = LINE;
  c.lineWidth = 2;
  c.strokeRect(1480, 70, 488, 140);
  c.beginPath(); c.moveTo(1480, 140); c.lineTo(1968, 140); c.moveTo(1724, 140); c.lineTo(1724, 210); c.stroke();
  c.fillStyle = LINE;
  c.font = `600 22px ${text}`;
  tracked(c, "SURVEYED AND DRAWN BY", 1500, 96, 3);
  c.font = `36px ${display}`;
  c.fillText(profile.name, 1500, 131);
  c.font = `600 20px ${text}`;
  tracked(c, `SHEET ${sheet + 1} OF ${SHEETS.length}`, 1500, 182, 3);
  tracked(c, "KETTERDAM", 1744, 182, 3);
  // As on any set of drawings: where the set goes on, under the title block (on the table, a click turns to it).
  c.font = `30px ${display}`;
  for (const [to, label, x, align] of [[sheet - 1, `←  sheet ${sheet}`, TURN_NOTES.prev[0], "left"], [sheet + 1, `continued on sheet ${sheet + 2}  →`, TURN_NOTES.next[2], "right"]] as const) {
    if (to < 0 || to >= SHEETS.length) continue;
    c.textAlign = align;
    c.fillText(label, x, 240);
    const width = c.measureText(label).width;
    c.fillRect(align === "left" ? x : x - width, 246, width, 2);
  }
  c.textAlign = "left";

  const inside = SHEETS[sheet].kind === "inside";
  panels(sheet).forEach((panel, index) => {
    const { x, y, w } = panel;
    const survey_ = SURVEYS[panel.name] ?? { rooms: ["Front", "Engine", "Back office"], vault: "Data" };
    c.strokeStyle = FAINT;
    c.lineWidth = 2;
    c.strokeRect(x, y, w, panel.h);
    c.fillStyle = FAINT;
    c.font = `600 22px ${text}`;
    tracked(c, panel.kicker, x + 36, y + 52, 4);
    c.fillStyle = LINE;
    c.font = `76px ${display}`;
    c.fillText(panel.name, x + 34, y + 128);
    c.font = `italic 30px ${text}`;
    c.fillStyle = FAINT;
    c.fillText([panel.client, panel.when].filter(Boolean).join("  ·  "), x + 36, y + 172);
    c.fillStyle = LINE;
    c.font = `28px ${text}`;
    c.fillText(panel.brief, x + 36, y + 214);
    if (!inside) survey(c, x + 70, y + 246, w - 140, 244, survey_.rooms, survey_.vault, text);
    else if (index === 0) gate(c, x + 70, y + 246, w - 140, 244, text);
    else rooms(c, x + 70, y + 246, w - 140, 244, text);
    c.font = `28px ${text}`;
    let ny = y + 548;
    for (const note of panel.notes) {
      c.fillText("—", x + 36, ny);
      ny = wrap(c, note, x + 78, ny, w - 120, 37);
    }
    if (!panel.stack || !panel.site) return; // the inside plans have no address
    c.fillStyle = FAINT;
    // Stack line, shrunk to fit the panel if it runs long.
    const stack = panel.stack.join("  ·  ").toUpperCase();
    let size = 22;
    do { c.font = `600 ${size}px ${text}`; size -= 1; } while (size > 14 && c.measureText(stack).width + stack.length * 3 > w - 72);
    tracked(c, stack, x + 36, y + panel.h - 76, 3);
    // The address, as a link: underlined, with an arrow off the sheet.
    c.fillStyle = LINE;
    c.font = `34px ${display}`;
    const site = `${panel.site}  →`;
    const sw = c.measureText(site).width;
    c.fillText(site, x + 36, y + panel.h - 26);
    c.fillRect(x + 36, y + panel.h - 18, sw, 2);
    if (panel.locked) {
      // A private house: the address opens on its sign-in page only.
      c.fillStyle = FAINT;
      c.font = `italic 26px ${text}`;
      c.fillText("sign-in only · walkthrough in person", x + 36 + sw + 24, y + panel.h - 26);
    }
  });
  // Drawn by hand: the ink wanders more than a ruled line would, and sinks into the paper.
  b.globalCompositeOperation = "multiply";
  b.drawImage(wornInk(layer, 40 + sheet, { wobble: 2.2, erode: 1, bleed: .8 }), 0, 0);
  b.globalCompositeOperation = "source-over";
  // Carried folded in four: the folds worn. Rust spots; blood on a corner of two of the sheets.
  fold(b, SHEET_W / 2, 0, SHEET_W / 2 + 6, SHEET_H, 81 + sheet, [252, 244, 222], [80, 52, 22]);
  fold(b, 0, SHEET_H / 2, SHEET_W, SHEET_H / 2 - 5, 91 + sheet, [252, 244, 222], [80, 52, 22]);
  foxing(b, SHEET_W, SHEET_H, 121 + sheet, 60, [110, 70, 28]);
  if (sheet === 0) bloodstain(b, 120, SHEET_H - 120, 40, 61, -Math.PI / 4);
  if (sheet === 2) bloodstain(b, SHEET_W - 130, SHEET_H - 110, 34, 67, Math.PI * 1.2);
  // The paper's edge, browned where it has been handled.
  burnEdges(b, SHEET_W, SHEET_H, 131 + sheet, [100, 62, 22], 70, .55);
  return finish(element);
}

export const RING_W = 1024, RING_H = 880;
/** A red wax-pencil ring, drawn twice by a quick hand (transparent elsewhere). */
export function ringTexture() {
  const [element, c] = canvas(RING_W, RING_H);
  c.strokeStyle = "rgba(168, 30, 20, .96)";
  c.lineCap = "round";
  for (const [lw, skew, start] of [[14, .02, -.3], [8, -.025, .4]] as const) {
    c.lineWidth = lw;
    c.beginPath();
    for (let i = 0; i <= 64; i += 1) {
      const a = start + (i / 64) * Math.PI * 2.08;
      const r = 1 + Math.sin(a * 3 + start) * .015;
      const x = RING_W / 2 + Math.cos(a) * (RING_W / 2 - 30) * r;
      const y = RING_H / 2 + Math.sin(a + skew) * (RING_H / 2 - 30) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  // Wax pencil on rough paper: the stroke skips over the tooth.
  const speck = seeded(17);
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5000; i += 1) {
    c.globalAlpha = .2 + speck() * .45;
    c.beginPath(); c.arc(speck() * RING_W, speck() * RING_H, .5 + speck() * 1.8, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
  return finish(element);
}

/**
 * the first project's way in, marked over its inside sheet in the same red wax pencil
 * (Blueprint3D draws it in as each plan is talked through): sheet px, laid
 * over the layout gate() and rooms() draw on the middle sheet (panels at
 * x 80 and 1040; plans start 70 px in, 246 px down). One route per plan, each
 * a list of strokes: in from the street, through the gatehouse and the front
 * hall; then round to the water gate, down a shaft, along the tunnels to the
 * vault, and an X on it.
 */
export const ROUTES: [number, number][][][] = [
  [[[176, 652], [236, 636], [300, 620], [420, 614], [540, 622], [640, 616], [760, 596], [870, 612], [946, 620]]],
  [
    [[946, 620], [1010, 612], [1046, 570], [1072, 532], [1112, 520], [1131, 528], [1131, 570], [1128, 616], [1131, 660], [1150, 678], [1300, 682], [1460, 674], [1600, 680], [1660, 650], [1700, 620]],
    [[1672, 584], [1738, 646]],
    [[1740, 582], [1670, 648]],
  ],
];

/** A strip of red wax pencil, to run along a route (u along it, repeating; v across). */
export function routeTexture() {
  const [element, c] = canvas(256, 32);
  c.fillStyle = "rgba(168, 30, 20, .96)";
  c.fillRect(0, 5, 256, 22);
  const speck = seeded(23);
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 700; i += 1) {
    c.globalAlpha = .2 + speck() * .5;
    c.beginPath(); c.arc(speck() * 256, 3 + speck() * 26, .5 + speck() * 1.6, 0, Math.PI * 2); c.fill();
  }
  const texture = finish(element);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
