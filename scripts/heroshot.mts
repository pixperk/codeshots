/** Photograph just the hero, at the sizes people actually arrive on. */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3000";
await mkdir("tmp/hero", { recursive: true });
const browser = await chromium.launch();
for (const [name, w, h] of [["desk", 1512, 900], ["laptop", 1280, 800], ["phone", 390, 844]] as const) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `tmp/hero/${name}.png` });
  console.log(`tmp/hero/${name}.png`);
  await ctx.close();
}
await browser.close();
