// Site icons from the crow emblem (public/crow-mask.svg): the gold crow (#c9a45c) on a
// near-black disc. Writes src/app/icon.png, apple-icon.png and favicon.ico (a PNG inside an ICO).
//   node scripts/make-icons.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const crow = (await readFile(path.join(root, "public", "crow-mask.svg"), "utf8")).replace(/fill="#000"/g, 'fill="#c9a45c"');

async function icon(size, round) {
  const pad = Math.round(size * .14);
  const bird = await sharp(Buffer.from(crow)).resize(size - pad * 2, size - pad * 2, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const back = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${round
    ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#0d0a07"/><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - size * .04}" fill="none" stroke="#c9a45c" stroke-width="${size * .03}"/>`
    : `<rect width="${size}" height="${size}" fill="#0d0a07"/>`}</svg>`);
  return sharp(back).composite([{ input: bird, top: pad, left: pad }]).png().toBuffer();
}

const app = path.join(root, "src", "app");
await writeFile(path.join(app, "icon.png"), await icon(256, true));
await writeFile(path.join(app, "apple-icon.png"), await icon(180, false));
// ICO: one 48 px PNG image.
const png = await icon(48, true);
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header.writeUInt8(48, 6); header.writeUInt8(48, 7); header.writeUInt8(0, 8); header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12); header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
await writeFile(path.join(app, "favicon.ico"), Buffer.concat([header, png]));
console.log("icons written");
