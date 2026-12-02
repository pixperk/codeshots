/**
 * Screenshot pages from the running dev server, so a person can look at them.
 *
 * `npx tsx scripts/look.mts <path> [name] [width] [height]`
 * Console errors and failed requests are reported, because a page that looks
 * right while throwing in the console is not right.
 */
import { chromium } from "playwright";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";

const [, , path = "/", name = "page", widthArg, heightArg, waitArg] = process.argv;
const width = Number(widthArg ?? 1440);
const height = Number(heightArg ?? 900);
const extraWait = Number(waitArg ?? 1200);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 2,
  isMobile: width <= 500,
  hasTouch: width <= 500,
});
const page = await context.newPage();

const problems: string[] = [];
page.on("console", (msg) => {
  if (msg.type() === "error") problems.push(`console: ${msg.text().slice(0, 300)}`);
});
page.on("pageerror", (err) => problems.push(`uncaught: ${err.message.slice(0, 300)}`));
page.on("requestfailed", (req) => problems.push(`failed: ${req.url().slice(0, 160)}`));

await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(extraWait);

const full = height === 0;
await page.screenshot({ path: `tmp/${name}.png`, fullPage: full });

const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
);

console.log(`shot tmp/${name}.png  ${width}x${height}${full ? " (full page)" : ""}`);
if (overflow > 1) console.log(`HORIZONTAL OVERFLOW: ${overflow}px`);
if (problems.length) {
  console.log("\nproblems:");
  for (const p of [...new Set(problems)].slice(0, 15)) console.log("  " + p);
} else {
  console.log("no console errors or failed requests");
}

await browser.close();
