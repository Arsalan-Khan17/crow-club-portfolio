// One continuous visitor journey: canal arrival -> room, scrolled steadily the
// way a person would (not jump-cut), capturing frames and measuring frame rate.
//   QA_URL=http://127.0.0.1:3000 QA_VERSION=v01 node scripts/journey-qa.mjs
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const output = "artifacts/visual-reviews";
const version = process.env.QA_VERSION ?? "v01";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const messages = [];
page.on("console", (m) => { if (m.type() === "error") messages.push(m.text()); });
page.on("pageerror", (e) => messages.push(`pageerror: ${e.message}`));

const t0 = Date.now();
await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000", { waitUntil: "load", timeout: 120_000 });
await page.waitForFunction(() => document.querySelector("canvas"), null, { timeout: 60_000 });
// Linger on the title card as a visitor would (the hall loads in the background then).
await page.waitForTimeout(Number(process.env.QA_TITLE_MS ?? 15000));
const firstFrameSeconds = (Date.now() - t0) / 1000;

const fps = () => page.evaluate(() => new Promise((resolve) => {
  let frames = 0;
  const start = performance.now();
  const tick = (now) => { frames += 1; if (now - start < 2000) requestAnimationFrame(tick); else resolve(Math.round(frames / ((now - start) / 1000))); };
  requestAnimationFrame(tick);
}));

// Absolute scroll targets: fractions of the arrival section, then of the room section.
const stops = await page.evaluate(() => {
  const arrival = document.getElementById("arrival-journey");
  const room = document.getElementById("card-journey");
  const span = (el) => ({ top: el.getBoundingClientRect().top + scrollY, range: el.offsetHeight - innerHeight });
  return { arrival: span(arrival), room: span(room) };
});
const only = process.env.QA_STOPS?.split(",");
const plan = [
  ["hero_00", stops.arrival.top],
  ["hero_06", stops.arrival.top + stops.arrival.range * .06],
  ["canal_40", stops.arrival.top + stops.arrival.range * .4],
  ["door_80", stops.arrival.top + stops.arrival.range * .8],
  ["door_86", stops.arrival.top + stops.arrival.range * .86],
  ["door_94", stops.arrival.top + stops.arrival.range * .94],
  ["door_98", stops.arrival.top + stops.arrival.range * .98],
  ["handoff_30", stops.room.top - innerHeightOf(page) * .7],
  ["handoff_60", stops.room.top - innerHeightOf(page) * .4],
  ["room_00", stops.room.top],
  ["room_45", stops.room.top + stops.room.range * .45],
  ["room_80", stops.room.top + stops.room.range * .8],
].filter(([name]) => !only || only.includes(name));

function innerHeightOf(p) { return p.viewportSize().height; }
const results = [];
let current = 0;
for (const [name, target] of plan) {
  // ~2.5 s of continuous wheel-like scrolling between stops.
  const steps = 40;
  for (let i = 1; i <= steps; i += 1) {
    await page.evaluate((y) => window.scrollTo(0, y), current + (target - current) * (i / steps));
    await page.waitForTimeout(60);
  }
  current = target;
  await page.waitForTimeout(1200);
  const measured = await fps();
  await page.screenshot({ path: `${output}/journey_${name}_${version}.png` });
  results.push({ stop: name, fps: measured });
}

console.log(JSON.stringify({ firstFrameSeconds, results, messages }, null, 2));
await browser.close();
