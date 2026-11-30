// Frames rendered per canvas (dev server; uses window.__kdRenderers).
// Confirms off-screen canvases idle and gives steady-state fps per shot.
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:3000", { waitUntil: "load" });
await page.waitForTimeout(9000);
for (const [label, id, p] of [["canal mid", "arrival-journey", .5], ["room start", "card-journey", 0], ["room mid", "card-journey", .45]]) {
  await page.evaluate(([id, p]) => { const el = document.getElementById(id); scrollTo(0, el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * p); }, [id, p]);
  await page.waitForTimeout(5000);
  const r = await page.evaluate(() => new Promise((res) => {
    const g = window.__kdRenderers; const a = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.info.render.frame]));
    let raf = 0; const t = performance.now(); const tick = () => { raf++; if (performance.now() - t < 2000) requestAnimationFrame(tick); else res({ raf: raf / 2, perCanvas: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, (v.info.render.frame - a[k]) / 2])) }); }; requestAnimationFrame(tick);
  }));
  console.log(label, JSON.stringify(r));
}
await browser.close();
