/**
 * Photograph the studio, so it can be looked at rather than only asserted on.
 *
 * Every rail tab at a desk width, then the same page narrowed to a laptop, a
 * tablet and a phone, and one shot with a listbox open — because a popup that
 * escapes its scroll container is exactly the kind of thing that passes every
 * check and still looks wrong.
 */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";

await mkdir("tmp/studio", { recursive: true });
const browser = await chromium.launch();
const problems: string[] = [];

async function shot(name: string, width: number, height: number, work?: (p: import("playwright").Page) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${name}: ${m.text().slice(0, 160)}`);
  });
  await page.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1800);
  if (work) await work(page);
  await page.waitForTimeout(500);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 1) problems.push(`${name}: ${overflow}px of sideways scroll`);

  await page.screenshot({ path: `tmp/studio/${name}.png` });
  console.log(`tmp/studio/${name}.png  ${width}x${height}${overflow > 1 ? `  OVERFLOW ${overflow}px` : ""}`);
  await ctx.close();
}

for (const tab of ["Look", "Stage", "Editor", "Panes", "Type"]) {
  await shot(`desk-${tab.toLowerCase()}`, 1600, 1000, async (p) => {
    await p.getByRole("tab", { name: tab }).click();
    await p.waitForTimeout(400);
  });
}

await shot("desk-listbox-open", 1600, 1000, async (p) => {
  await p.getByRole("tab", { name: "Type" }).click();
  await p.waitForTimeout(300);
  await p.getByRole("combobox", { name: "Font" }).click();
  await p.waitForTimeout(400);
});

await shot("desk-laptop-device", 1600, 1000, async (p) => {
  await p.getByRole("tab", { name: "Stage" }).click();
  await p.waitForTimeout(300);
  await p.getByRole("combobox", { name: "Device" }).click();
  await p.waitForTimeout(200);
  await p.getByRole("option", { name: /^Laptop/ }).click();
  await p.waitForTimeout(1500);
});

await shot("laptop", 1280, 800);
await shot("tablet", 834, 1000);
await shot("phone", 390, 844);

// The rail on a phone lives behind a button, and a listbox inside a sheet
// inside a scroll container is the hardest place for a popup to land right.
await shot("phone-settings", 390, 844, async (p) => {
  await p.getByRole("button", { name: /Settings/i }).click();
  await p.waitForTimeout(500);
});
await shot("phone-settings-listbox", 390, 844, async (p) => {
  await p.getByRole("button", { name: /Settings/i }).click();
  await p.waitForTimeout(500);
  // Shell controls live on Stage since Look grew too long to scroll.
  await p.getByRole("tab", { name: "Stage" }).click();
  await p.waitForTimeout(300);
  await p.getByRole("combobox", { name: "Device" }).click();
  await p.waitForTimeout(400);
});

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n  ${[...new Set(problems)].join("\n  ")}` : "\nno page problems");
process.exit(problems.length ? 1 : 0);
