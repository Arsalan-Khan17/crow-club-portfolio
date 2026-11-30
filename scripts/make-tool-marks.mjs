// The maker's marks burned into the tool roll's pockets: each skill's icon, its name and
// discipline, as white-on-black masks for tools/blender/build_toolroll.py to burn in.
//   (with `next dev` running) node scripts/make-tool-marks.mjs
// Drawn in the page so the site's own fonts (Pirata One, Texturina) are used. The icons
// are Simple Icons paths (tools/blender/tool_marks.json); Microservices, which has no
// mark, is drawn here: four services in a grid, wired to one another.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "assets", "source", "toolroll", "marks");
const { icons } = JSON.parse(await readFile(path.join(root, "tools", "blender", "tool_marks.json"), "utf8"));
const skills = (await readFile(path.join(root, "src", "data", "skills.ts"), "utf8"))
  .matchAll(/name: "([^"]+)", discipline: "([^"]+)"/g);
const list = [...skills].map(([, name, discipline]) => ({ name, discipline, icon: icons[name] ?? null }));

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000/brief", { waitUntil: "load", timeout: 120000 });
const pngs = await page.evaluate(async (items) => {
  await document.fonts.ready;
  const style = getComputedStyle(document.querySelector(".brief-wall") ?? document.body);
  const display = style.getPropertyValue("--font-display").trim() || "serif";
  const text = style.getPropertyValue("--font-sans").trim() || "serif";
  await document.fonts.load(`150px ${display}`);
  await document.fonts.load(`600 60px ${text}`);
  const W = 600, H = 820;
  return items.map(({ name, discipline, icon }) => {
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d");
    c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#fff"; c.strokeStyle = "#fff";
    const box = 380, x0 = (W - box) / 2, y0 = 16;
    if (icon) {
      c.save();
      c.translate(x0, y0);
      c.scale(box / 24, box / 24);
      c.fill(new Path2D(icon.d));
      c.restore();
    } else {
      // Microservices: four services, boxes in a grid, each wired to its neighbours
      // (not a ring round a hub: that reads as Kubernetes' wheel).
      const cx = W / 2, cy = y0 + box / 2, gap = box * .3, side = box * .26;
      const centres = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [cx + i * gap, cy + j * gap]);
      c.lineWidth = 20;
      c.lineCap = "round";
      for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
        c.beginPath(); c.moveTo(...centres[a]); c.lineTo(...centres[b]); c.stroke();
      }
      for (const [x, y] of centres) {
        c.beginPath(); c.roundRect(x - side / 2, y - side / 2, side, side, side * .18); c.fill();
      }
      // Each box a service: a slot cut across it.
      c.fillStyle = "#000";
      for (const [x, y] of centres) c.fillRect(x - side * .28, y - side * .06, side * .56, side * .12);
      c.fillStyle = "#fff";
    }
    c.textAlign = "center";
    let size = 150;
    do { c.font = `${size}px ${display}`; size -= 4; } while (c.measureText(name).width > W - 40 && size > 60);
    c.fillText(name, W / 2, 580);
    c.font = `600 50px ${text}`;
    const caps = discipline.toUpperCase();
    let fit = 50;
    while (c.measureText(caps).width > W - 30 && fit > 30) { fit -= 2; c.font = `600 ${fit}px ${text}`; }
    c.fillText(caps, W / 2, 690);
    return canvas.toDataURL("image/png");
  });
}, list);
await browser.close();
for (const [index, url] of pngs.entries()) {
  await writeFile(path.join(out, `${index}.png`), Buffer.from(url.split(",")[1], "base64"));
  console.log(`${index}: ${list[index].name}`);
}
