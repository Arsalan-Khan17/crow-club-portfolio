import * as THREE from "three";

/**
 * The Crow Club's sign-off for the tavern table (/table): a torn sheet with
 * the motto in wood type, the Club's red rubber stamp with the crow, and the
 * credits that must be shown: the Six of Crows homage, and the music's
 * licence (CC BY 4.0 asks for title, author, source and licence).
 */

export const MUSIC_CREDIT = {
  title: "Lost Time", author: "Kevin MacLeod", source: "incompetech.com",
  licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/", url: "https://incompetech.com",
};
export const HOMAGE = "An unofficial homage inspired by Six of Crows by Leigh Bardugo. Not affiliated with or endorsed by the author or her publishers.";

const W = 900, PAD = 70, INK = "#1f160d", SOFT = "#4c3c27", RED = "rgba(126, 36, 30, .78)";

function random(seed: number) {
  let state = seed;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}

function wrapLines(c: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > width && line) { out.push(line); line = word; } else line = test;
  }
  if (line) out.push(line);
  return out;
}

/** Fonts are read from the page wrapper's --font-* variables (lib/billFonts). */
export function signoffTexture(scope: Element, crest: HTMLImageElement | null) {
  const read = (name: string) => getComputedStyle(scope).getPropertyValue(name).trim() || "Georgia, serif";
  const slab = read("--font-slab"), fell = read("--font-fell"), fellSc = read("--font-fell-sc");
  const H = 760;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const rand = random(7019);

  // Aged paper: tone, stains, grain, smoke-dark edges.
  const tone = c.createLinearGradient(0, 0, W * .3, H);
  tone.addColorStop(0, "#d9c69c");
  tone.addColorStop(1, "#bfa36f");
  c.fillStyle = tone;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 18; i += 1) {
    const x = rand() * W, y = rand() * H, r = 40 + rand() * 180;
    const blot = c.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, `rgba(95, 60, 22, ${.04 + rand() * .1})`);
    blot.addColorStop(1, "rgba(95, 60, 22, 0)");
    c.fillStyle = blot;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const grain = c.getImageData(0, 0, W, H);
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = (rand() - .5) * 22;
    grain.data[i] += n; grain.data[i + 1] += n; grain.data[i + 2] += n * .8;
  }
  c.putImageData(grain, 0, 0);
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 60, 0, 0, 0, 60, H], [W, 0, W - 60, 0, W - 60, 0, 60, H], [0, 0, 0, 60, 0, 0, W, 60], [0, H, 0, H - 60, 0, H - 60, W, 60]]) {
    const shade = c.createLinearGradient(x0, y0, x1, y1);
    shade.addColorStop(0, "rgba(60, 34, 10, .45)");
    shade.addColorStop(1, "rgba(60, 34, 10, 0)");
    c.fillStyle = shade;
    c.fillRect(rx, ry, rw, rh);
  }
  c.strokeStyle = "rgba(31, 22, 13, .5)";
  c.lineWidth = 3;
  c.strokeRect(34, 34, W - 68, H - 68);

  c.textAlign = "center";
  c.shadowColor = "rgba(31, 22, 13, .35)";
  c.shadowBlur = 1.5;
  // The motto, in wood type.
  c.fillStyle = INK;
  c.font = `78px ${slab}`;
  c.fillText("NO MOURNERS.", W / 2, 150);
  c.fillText("NO FUNERALS.", W / 2, 240);
  c.fillRect(W / 2 - 200, 278, 400, 4);
  c.fillRect(W / 2 - 200, 288, 400, 2);

  // The Club's stamp, struck crooked in red ink, with the crow.
  c.save();
  c.translate(W / 2, 412);
  c.rotate(-.11);
  c.strokeStyle = RED;
  c.lineWidth = 6; c.strokeRect(-190, -92, 380, 184);
  c.lineWidth = 2; c.strokeRect(-176, -78, 352, 156);
  if (crest) {
    const cw = 120, ch = cw * 1200 / 2300;
    const tint = document.createElement("canvas");
    tint.width = cw; tint.height = Math.ceil(ch);
    const t = tint.getContext("2d")!;
    t.drawImage(crest, 0, 0, cw, ch);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = RED;
    t.fillRect(0, 0, cw, ch);
    c.drawImage(tint, -cw / 2, -70);
  }
  c.fillStyle = RED;
  c.font = `50px ${fellSc}`;
  c.fillText("Crow Club", 0, 34);
  c.font = `26px ${fellSc}`;
  c.fillText("K E T T E R D A M", 0, 68);
  c.restore();

  // The credits, in small print.
  c.fillStyle = SOFT;
  c.font = `italic 26px ${fell}`;
  let y = 560;
  for (const line of wrapLines(c, HOMAGE, W - PAD * 2)) { c.fillText(line, W / 2, y); y += 34; }
  y += 10;
  const music = `Music: “${MUSIC_CREDIT.title}” by ${MUSIC_CREDIT.author} (${MUSIC_CREDIT.source}), licensed under ${MUSIC_CREDIT.licence}.`;
  for (const line of wrapLines(c, music, W - PAD * 2)) { c.fillText(line, W / 2, y); y += 34; }
  c.shadowBlur = 0;

  // Torn edges.
  c.globalCompositeOperation = "destination-in";
  c.beginPath();
  c.moveTo(rand() * 10, rand() * 10);
  for (let x = 24; x < W; x += 24) c.lineTo(x, rand() * 10);
  for (let yy = 0; yy < H; yy += 24) c.lineTo(W - rand() * 9, yy);
  for (let x = W; x > 0; x -= 24) c.lineTo(x, H - rand() * 13);
  for (let yy = H; yy > 0; yy -= 24) c.lineTo(rand() * 9, yy);
  c.closePath();
  c.fill();
  c.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, aspect: H / W };
}
