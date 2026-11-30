import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const baseUrl = process.env.QA_URL ?? "http://127.0.0.1:3000";
const output = "artifacts/visual-reviews";
await mkdir(output, { recursive: true });

const version = process.env.QA_VERSION ?? "v06";
const browser = await chromium.launch({ headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const messages = [];
const observe = (page, label = "desktop") => {
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) messages.push(`${label} ${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => messages.push(`${label} pageerror: ${error.message}`));
};

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
observe(page);
await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 120_000 });
await page.waitForTimeout(Number(process.env.QA_LOAD_MS ?? 9000));

const captures = [
  [`browser_room_wide_${version}.png`, 0],
  [`browser_first_deal_${version}.png`, 0.27],
  [`browser_cards_dealt_${version}.png`, 0.58],
  [`browser_card_fan_${version}.png`, 0.79],
  [`browser_final_hand_${version}.png`, 0.96],
];

for (const [file, ratio] of captures) {
  // Ratios are of the card-journey section (the room), which follows the canal arrival.
  await page.evaluate((progress) => {
    const section = document.getElementById("card-journey");
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (section.offsetHeight - window.innerHeight) * progress);
  }, ratio);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${output}/${file}`, fullPage: false });
}

const firstSkill = page.getByRole("button", { name: /Inspect Laravel/i });
if (await firstSkill.count()) {
  await firstSkill.click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${output}/browser_card_detail_${version}.png`, fullPage: false });
}

await page.close();

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
observe(mobile, "mobile");
await mobile.goto(baseUrl, { waitUntil: "networkidle", timeout: 120_000 });
await mobile.waitForTimeout(4500);
await mobile.screenshot({ path: `${output}/browser_mobile_opening_${version}.png`, fullPage: false, timeout: 60_000 });
await mobile.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.78));
await mobile.waitForTimeout(1800);
await mobile.screenshot({ path: `${output}/browser_mobile_fan_${version}.png`, fullPage: false, timeout: 60_000 });

console.log(JSON.stringify({ baseUrl, messages }, null, 2));
await browser.close();
