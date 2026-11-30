// First-visit load on a throttled connection: bytes by type, and time until
// the canal has rendered (the crow loader is done and scrolling unlocks).
//   QA_URL=https://your-site.example QA_MBPS=10 node scripts/load-qa.mjs
import { chromium } from "@playwright/test";
const url = process.env.QA_URL ?? "http://127.0.0.1:3000";
const mbps = Number(process.env.QA_MBPS ?? 10);
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: mbps * 125000, uploadThroughput: 2 * 125000 });
const bytes = {}; const sizes = new Map();
cdp.on("Network.responseReceived", (e) => sizes.set(e.requestId, e.response.url));
cdp.on("Network.loadingFinished", (e) => {
  const u = sizes.get(e.requestId) ?? "";
  const kind = /\.glb/.test(u) ? "models" : /lightmaps/.test(u) ? "lightmaps" : /\.hdr/.test(u) ? "hdri" : /\.(png|webp|jpe?g|svg)/.test(u) ? "images" : /\.js/.test(u) ? "js" : /\.(woff2?|ttf)/.test(u) ? "fonts" : "other";
  bytes[kind] = (bytes[kind] ?? 0) + e.encodedDataLength;
  if (e.encodedDataLength > 400000) console.log(`  ${(e.encodedDataLength / 1048576).toFixed(2)} MB  ${u.replace(url, "")}`);
});
const t0 = Date.now();
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".crow-loader.is-done, .scene-sigil", { timeout: 300000 }).catch(() => console.log("loader not done in 300 s"));
const ready = (Date.now() - t0) / 1000;
await page.waitForTimeout(1500);
const total = Object.values(bytes).reduce((a, b) => a + b, 0);
console.log(`ready after ${ready.toFixed(1)} s at ${mbps} Mbps; transferred ${(total / 1048576).toFixed(1)} MB`);
console.log(Object.entries(bytes).map(([k, v]) => `${k} ${(v / 1048576).toFixed(2)} MB`).join(" | "));
const gpu = await page.evaluate(() => { const r = window.__renderers ?? null; return r; });
if (gpu) console.log(gpu);
await browser.close();
