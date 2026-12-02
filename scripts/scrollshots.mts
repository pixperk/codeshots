/**
 * Screenshot a page at several scroll positions.
 *
 * Scroll-driven animations only exist at a scroll offset, so a full-page
 * capture shows every element at whatever state its timeline happened to be in.
 * This drives the real scroll and waits a frame, which is the only way to see
 * what a reader sees.
 *
 * It also checks the thing that actually matters about this technique: that
 * nothing is left invisible. Any element that ends up at opacity 0 once the
 * page has been scrolled through is reported as a failure, because content
 * hidden by an animation that never ran is the one unacceptable outcome.
 */
import { chromium } from "playwright";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";

const [, , path = "/", name = "page", stepsArg] = process.argv;
const steps = Number(stepsArg ?? 6);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();

const problems: string[] = [];
page.on("pageerror", (e) => problems.push(`uncaught: ${e.message.slice(0, 160)}`));
page.on("console", (m) => {
  if (m.type() === "error") problems.push(`console: ${m.text().slice(0, 160)}`);
});

await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(2500);

const supported = await page.evaluate(() => CSS.supports("animation-timeline: view()"));
console.log(`scroll-driven animations supported here: ${supported}`);

const height = await page.evaluate(() => document.documentElement.scrollHeight);
console.log(`page is ${height}px tall`);

for (let i = 0; i < steps; i++) {
  const y = Math.round(((height - 900) / Math.max(steps - 1, 1)) * i);
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `tmp/${name}-${i}.png` });
  console.log(`shot tmp/${name}-${i}.png at y=${y}`);
}

// Every animated element must have arrived once we are past it.
await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
await page.waitForTimeout(900);

const hidden = await page.evaluate(() => {
  const out: string[] = [];
  for (const el of document.querySelectorAll(".reveal, .reveal-soft, .stagger > *")) {
    const box = el.getBoundingClientRect();
    // Only judge what is above the fold's bottom: anything further down has
    // not been reached yet and is allowed to still be arriving.
    if (box.bottom > window.innerHeight + 200) continue;
    const opacity = Number(getComputedStyle(el).opacity);
    if (opacity < 0.9) out.push(`${el.tagName.toLowerCase()}.${el.className.split(" ")[0]} opacity=${opacity.toFixed(2)}`);
  }
  return out;
});

const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
);

console.log("");
if (hidden.length > 0) {
  console.log(`FAIL ${hidden.length} animated element(s) never became visible:`);
  for (const h of hidden) console.log("  " + h);
} else {
  console.log("ok   every revealed element finished visible");
}
if (overflow > 1) console.log(`FAIL horizontal overflow of ${overflow}px`);
else console.log("ok   no horizontal overflow");

if (problems.length) {
  console.log("\nconsole problems:");
  for (const p of [...new Set(problems)].slice(0, 8)) console.log("  " + p);
}

await browser.close();
