import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const output = "artifacts/visual-reviews";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const messages = [];
page.on("console", (message) => {
  if (["error", "warning"].includes(message.type())) messages.push(`${message.type()}: ${message.text()}`);
});
page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));
await page.goto(process.env.QA_URL ?? "http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120_000 });
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - window.innerHeight) * .27));
await page.waitForTimeout(1800);
await page.screenshot({ path: `${output}/browser_character_static_v04.png` });
console.log(JSON.stringify({ messages }, null, 2));
await browser.close();
