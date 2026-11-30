import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const output = "artifacts/visual-reviews";
await mkdir(output, { recursive: true });
const version = process.env.QA_VERSION ?? "v02";
// Real GPU (ANGLE/D3D11) rather than SwiftShader, so captures match a user's browser.
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const messages = [];

async function capture(viewport, label) {
  const page = await browser.newPage({ viewport });
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) messages.push(`${label} ${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => messages.push(`${label} pageerror: ${error.message}`));
  await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(Number(process.env.QA_LOAD_MS ?? 9000));
  messages.push(`${label} renderer: ${await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const ext = gl?.getExtension("WEBGL_debug_renderer_info"); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown"; })}`);
  const scrollRange = await page.locator("#arrival-journey").evaluate((element) => element.scrollHeight - window.innerHeight);
  for (const [name, ratio] of [["wide", 0], ["ships", .18], ["canal", .42], ["bridge", .6], ["approach", .8], ["window", .95]]) {
    await page.evaluate((top) => window.scrollTo(0, top), scrollRange * ratio);
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `${output}/city_${label}_${name}_${version}.png`, timeout: 60_000 });
  }
  await page.close();
}

await capture({ width: 1440, height: 900 }, "desktop");
if (!process.env.QA_DESKTOP_ONLY) await capture({ width: 390, height: 844 }, "mobile");
console.log(JSON.stringify({ messages }, null, 2));
await browser.close();
