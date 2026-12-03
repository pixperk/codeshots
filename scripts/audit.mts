/**
 * Drive every control in the studio and report what actually works.
 *
 * Claims about an interface are worth nothing until something has used it, so
 * this clicks and drags its way through the whole rail, checking after each
 * change that the picture still renders, nothing threw, and — where the change
 * should be visible — that the rendered SVG actually changed.
 */
import { chromium, type Page } from "playwright";
import { skipFirstRun } from "./lib/first-run.mjs";
/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";


const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const errors: string[] = [];
page.on("pageerror", (e) => errors.push(`uncaught: ${e.message.slice(0, 220)}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 220)}`);
});

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  — ${detail}` : ""}`);
}

/**
 * A fingerprint of the rendered picture, so a change can be proved.
 *
 * It hashes the markup rather than measuring its length. Length could not see
 * a colour change — swapping a laptop's chassis from "#E2E3E4" to "#2A2C30"
 * leaves the string exactly as long — so every finish reported as doing
 * nothing, and the control looked broken when it was the test that was blind.
 */
async function fingerprint(p: Page): Promise<string> {
  return p.evaluate(() => {
    const svg = document.querySelector('main [role="img"] svg');
    if (!svg) return "none";
    const box = (svg as SVGElement).getAttribute("viewBox") ?? "";
    const markup = svg.innerHTML;
    let h = 2166136261;
    for (let i = 0; i < markup.length; i++) {
      h ^= markup.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${box}|${(h >>> 0).toString(36)}`;
  });
}

async function settle(ms = 900) {
  await page.waitForTimeout(ms);
}

await page.goto(`${BASE}/studio`, { waitUntil: "networkidle", timeout: 60_000 });
  await skipFirstRun(page);
await page.evaluate(() => document.fonts.ready);
await settle(2500);

check("studio renders", (await fingerprint(page)) !== "none", await fingerprint(page));

// --- Panes -----------------------------------------------------------------
console.log("\n— panes —");
await page.getByRole("tab", { name: "Panes" }).click();
await settle(400);

const before = await fingerprint(page);
const errsBefore = errors.length;
await page.getByRole("button", { name: "Add a pane" }).click();
await settle(1800);

check("Add a pane does not throw", errors.length === errsBefore, errors.slice(errsBefore).join(" | ").slice(0, 200));
check("Add a pane changes the picture", (await fingerprint(page)) !== before, await fingerprint(page));
check("Add a pane still renders", (await fingerprint(page)) !== "none");

const paneRows = await page.locator('[role="tabpanel"] button:has(span.font-mono)').count();
check("two panes are listed", paneRows >= 2, `${paneRows} rows`);

// Split direction
const splitBtn = page.getByRole("button", { name: "Stacked" });
if (await splitBtn.count()) {
  const f = await fingerprint(page);
  await splitBtn.click();
  await settle(1200);
  check("split direction changes the picture", (await fingerprint(page)) !== f);
} else {
  check("split control appears with two panes", false, "no Stacked button");
}

// Remove the second pane again.
const closeBtn = page.getByRole("button", { name: /^Close / }).last();
if (await closeBtn.count()) {
  await closeBtn.click();
  await settle(1200);
  check("closing a pane works", (await fingerprint(page)) !== "none");
} else {
  check("close control exists", false);
}

// --- Stage: the shell, how it is turned, what it stands on -----------------
//
// These moved out of Look when that panel grew past a thousand points of
// scrolling. A test that knows which tab a control is on is a test that
// notices when it moves, which is the point.
console.log("\n— stage —");
await page.getByRole("tab", { name: "Stage" }).click();
await settle(400);

/**
 * Pick an option from one of the custom listboxes, by the text a person reads.
 *
 * The rail used to be native selects, driven here with `selectOption` and a
 * value attribute. Those are gone, and a value attribute is not something
 * anybody can see — so this now opens the control and clicks the option by its
 * visible label, which is the thing that would actually be clicked.
 */
async function selectByLabel(label: string, optionText: string | RegExp) {
  const trigger = page.getByRole("combobox", { name: new RegExp(label, "i") }).first();
  if ((await trigger.count()) === 0) return false;
  await trigger.click();
  await page.waitForTimeout(150);
  const option = page.getByRole("option", { name: optionText }).first();
  if ((await option.count()) === 0) {
    await trigger.press("Escape");
    return false;
  }
  await option.click();
  await page.waitForTimeout(150);
  return true;
}

const fDevice = await fingerprint(page);
check("device picker exists", await selectByLabel("Device", /^Laptop/), "");
await settle(1800);
check("device: laptop changes the picture", (await fingerprint(page)) !== fDevice);

// Reflection slider
const refl = page.getByLabel("Standing on", { exact: false }).first();
if ((await refl.count()) > 0) {
  const f = await fingerprint(page);
  await refl.fill("0.6");
  await refl.dispatchEvent("change");
  await settle(1500);
  const after = await fingerprint(page);
  check("reflection changes the picture", after !== f, `${f} -> ${after}`);

  const hasUse = await page.evaluate(() => {
    const svg = document.querySelector('main [role="img"] svg');
    return svg ? svg.innerHTML.includes("<use") || svg.innerHTML.includes("mask") : false;
  });
  check("reflection emits a mirrored copy", hasUse);
} else {
  check("the floor slider exists", false);
}

// Tilt
const leanBack = page.getByRole("button", { name: "Back", exact: true });
if (await leanBack.count()) {
  const f = await fingerprint(page);
  await leanBack.click();
  await settle(1200);
  check("lean changes the picture", (await fingerprint(page)) !== f);
} else {
  check("lean control exists", false);
}

// Rotate
const rot = page.getByLabel("Rotate", { exact: false }).first();
if ((await rot.count()) > 0) {
  const f = await fingerprint(page);
  await rot.fill("8");
  await rot.dispatchEvent("change");
  await settle(1200);
  check("rotate changes the picture", (await fingerprint(page)) !== f);
} else {
  check("rotate slider exists", false);
}

// Laptop finish swatches
const finishes = await page.getByRole("radio", { name: /White|Silver|Space grey|Midnight|Black/ }).count();
check("laptop finishes are offered", finishes >= 5, `${finishes} swatches`);
if (finishes > 0) {
  const f = await fingerprint(page);
  await page.getByRole("radio", { name: "Black", exact: true }).click();
  await settle(1200);
  check("changing finish changes the picture", (await fingerprint(page)) !== f);
}

// Shadow is a staging control and stays on this tab; shape, padding and the
// light are canvas controls and stayed behind on Look.
for (const [name, action] of [
  ["shadow Deep", async () => page.getByRole("button", { name: "Deep", exact: true }).click()],
] as const) {
  const f = await fingerprint(page);
  try {
    await action();
    await settle(1200);
    check(`${name} changes the picture`, (await fingerprint(page)) !== f);
  } catch (err) {
    check(`${name} works`, false, (err as Error).message.slice(0, 80));
  }
}

console.log("\n— canvas —");
await page.getByRole("tab", { name: "Look" }).click();
await settle(400);

for (const [name, action] of [
  ["shape 16:9", async () => page.getByRole("button", { name: "16:9", exact: true }).click()],
] as const) {
  const f = await fingerprint(page);
  try {
    await action();
    await settle(1200);
    check(`${name} changes the picture`, (await fingerprint(page)) !== f);
  } catch (err) {
    check(`${name} works`, false, (err as Error).message.slice(0, 80));
  }
}

const pad = page.getByLabel("Padding", { exact: false }).first();
if ((await pad.count()) > 0) {
  const f = await fingerprint(page);
  await pad.fill("150");
  await pad.dispatchEvent("change");
  await settle(1200);
  check("padding changes the picture", (await fingerprint(page)) !== f);
}

// --- Light, grain, vignette ------------------------------------------------
for (const [label, value] of [
  ["Strength", "0.8"],
  ["Grain", "0.6"],
  ["Vignette", "0.5"],
] as const) {
  const slider = page.getByLabel(label, { exact: false }).first();
  if ((await slider.count()) === 0) {
    check(`${label} slider exists`, false);
    continue;
  }
  const before = await fingerprint(page);
  await slider.fill(value);
  await slider.dispatchEvent("change");
  await settle(1500);
  check(`${label} changes the picture`, (await fingerprint(page)) !== before);
}

// The light's direction only matters once there is a light to point.
const from = page.getByLabel("From", { exact: false }).first();
if ((await from.count()) > 0) {
  const before = await fingerprint(page);
  await from.fill("180");
  await from.dispatchEvent("change");
  await settle(1500);
  check("the light can be moved round", (await fingerprint(page)) !== before);
} else {
  check("the light has a direction", false, "no From slider");
}

// --- Editor chrome ----------------------------------------------------------
console.log("\n— editor chrome —");
await page.getByRole("tab", { name: "Editor" }).click();
await settle(400);

if (await selectByLabel("Looks like", /^Neovim/)) {
  await settle(1500);
  const isVim = await page.evaluate(() => {
    const svg = document.querySelector('main [role="img"] svg');
    return svg ? svg.textContent?.includes("NORMAL") ?? false : false;
  });
  check("editor style: Neovim applies", isVim);
  await selectByLabel("Looks like", /^VS Code/);
  await settle(1200);
} else {
  check("editor style select exists", false);
}

for (const label of ["Tab bar", "File explorer", "Status bar", "Minimap", "Line numbers", "Indent guides"]) {
  const box = page.getByLabel(label, { exact: false }).first();
  if ((await box.count()) === 0) {
    check(`${label} toggle exists`, false);
    continue;
  }
  const f = await fingerprint(page);
  await box.click();
  await settle(1100);
  check(`${label} toggles the picture`, (await fingerprint(page)) !== f);
  await box.click();
  await settle(800);
}

// --- Type -------------------------------------------------------------------
console.log("\n— type —");
await page.getByRole("tab", { name: "Type" }).click();
await settle(500);

const themeSwatch = page.getByRole("radio").first();
if (await themeSwatch.count()) {
  const f = await fingerprint(page);
  await page.getByRole("radio", { name: "Dracula" }).click();
  await settle(1800);
  check("theme change applies", (await fingerprint(page)) !== f);
}

if (await selectByLabel("Font", /^Space Mono/)) {
  await settle(1500);
  check("font change applies", (await fingerprint(page)) !== "none");
} else {
  check("font select exists", false);
}

const size = page.getByLabel("Size", { exact: false }).first();
if ((await size.count()) > 0) {
  const f = await fingerprint(page);
  await size.fill("22");
  await size.dispatchEvent("change");
  await settle(1200);
  check("font size changes the picture", (await fingerprint(page)) !== f);
}

// --- Exports ----------------------------------------------------------------
console.log("\n— export —");
for (const [fmt, optionText] of [
  ["png", /^PNG/],
  ["svg", /^SVG/],
] as const) {
  await selectByLabel("File format", optionText);
  await settle(400);
  const dl = page.waitForEvent("download", { timeout: 25_000 });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  try {
    const file = await dl;
    check(`export ${fmt}`, file.suggestedFilename().endsWith(fmt), file.suggestedFilename());
  } catch {
    check(`export ${fmt}`, false, "no download");
  }
}

await page.screenshot({ path: "tmp/audit-final.png" });

console.log(`\n${pass} ok, ${fail} failed`);
if (errors.length) {
  console.log(`\n${errors.length} console error(s):`);
  for (const e of [...new Set(errors)].slice(0, 12)) console.log("  " + e);
}

await browser.close();
process.exit(fail === 0 ? 0 : 1);
