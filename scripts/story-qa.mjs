// Screenshot every beat of the room's story (src/data/story.ts).
//   QA_VERSION=v21 node scripts/story-qa.mjs   (QA_MOBILE=1 for a phone viewport)
import { chromium } from "@playwright/test";
const version = process.env.QA_VERSION ?? "v01";
const mobile = process.env.QA_MOBILE === "1";
const beats = (process.env.QA_BEATS ?? ".02,.065,.1,.14,.25,.33,.49,.56,.66,.8,.87,.91,.98").split(",").map(Number);
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000", { waitUntil: "load", timeout: 120000 });
await page.waitForTimeout(8000);
const span = await page.evaluate(() => { const r = document.getElementById("card-journey"); return { top: r.offsetTop, range: r.offsetHeight - innerHeight }; });
// Walk in through the canal first so the room is loaded and the handoff has played.
let current = 0;
const go = async (y, steps = 40) => { for (let i = 1; i <= steps; i++) { await page.evaluate((v) => scrollTo(0, v), current + (y - current) * i / steps); await page.waitForTimeout(35); } current = y; };
await go(span.top, 120);
for (const beat of beats) {
  await go(span.top + span.range * beat, 30);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `artifacts/visual-reviews/story_${String(beat).replace(".", "")}_${mobile ? "mob" : "desk"}_${version}.png` });
}
console.log(JSON.stringify(errors));
await browser.close();
