// Controlled frame-rate profile of the heaviest canal shot (dev server only:
// relies on window.__kd, which production builds do not expose).
// Pins quality, disables adaptation, then removes one feature at a time.
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000", { waitUntil: "load", timeout: 120_000 });
await page.waitForFunction(() => window.__kd, null, { timeout: 60_000 });
await page.waitForTimeout(7000);
const progress = Number(process.env.QA_PROGRESS ?? .5);
await page.evaluate((scene) => { window.__kdScene = scene; }, process.env.QA_SCENE ?? "canal");
await page.evaluate((p) => {
  const el = document.getElementById(window.__kdScene === "room" ? "card-journey" : "arrival-journey");
  scrollTo(0, el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * p);
}, progress);

const fps = () => page.evaluate(() => new Promise((resolve) => {
  let frames = 0;
  const start = performance.now();
  const tick = (now) => { frames += 1; if (now - start < 3000) requestAnimationFrame(tick); else resolve(+(frames / ((now - start) / 1000)).toFixed(1)); };
  requestAnimationFrame(tick);
}));
const all = { reflect: true, halos: true, rain: true, post: true, adaptive: false };
const run = async (label, quality, flags) => {
  await page.evaluate(([q, f]) => { window.__kd.setQuality(q); window.__kd.flags(f); }, [quality, { ...all, ...flags }]);
  // Quality/post toggles rebuild the composer and recompile shaders: settle first.
  await page.waitForTimeout(Number(process.env.QA_SETTLE_MS ?? 6000));
  return [label, quality, await fps()];
};

// Discarded warm-up: the first pass after load/HMR includes shader compilation.
await run("warm-up", "medium", {});
await run("warm-up", "low", {});
const rows = [];
for (const quality of ["medium", "low"]) {
  rows.push(await run("everything", quality, {}));
  if (process.env.QA_SCENE !== "room") rows.push(await run("no reflection", quality, { reflect: false }));
  rows.push(await run("no post-fx", quality, { post: false }));
  rows.push(await run("no halos+rain", quality, { halos: false, rain: false }));
  rows.push(await run("bare scene", quality, { reflect: false, post: false, halos: false, rain: false }));
}
console.table(rows.map(([feature, quality, fpsValue]) => ({ feature, quality, fps: fpsValue })));
await browser.close();
