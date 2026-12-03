/**
 * The same product, in all three engines.
 *
 * Everything else here drives Chromium, which is the engine this was built
 * against and therefore the one least likely to find anything. That matters
 * more than usual for this product: the picture is SVG, the pickers are built
 * on the Popover API, the landing page is driven by scroll timelines, and the
 * export goes through `canvas.toBlob`. Every one of those is a place where
 * Safari and Firefox have historically differed from Chrome, and none of them
 * had ever been run outside Chromium.
 *
 * So this checks the few things that would make the product useless if an
 * engine disagreed, rather than re-running every suite three times:
 *
 *   - the landing page draws its hero export at all
 *   - the studio draws the snippet, with the background layers present
 *   - a listbox opens, is a real size, and closes on Escape
 *   - typing changes the picture
 *   - Save produces a file
 *   - nothing throws
 *
 * Run: `npm run cross`, or `BASE=... npm run cross` against a deployment.
 */
import { chromium, firefox, webkit, type Browser, type BrowserType } from "playwright";
import { skipFirstRun } from "./lib/first-run.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:4500";

const ENGINES: Array<[string, BrowserType]> = [
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
];

let failed = 0;

function check(engine: string, what: string, ok: boolean, detail = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${engine.padEnd(9)} ${what}${detail ? `  — ${detail}` : ""}`);
}

for (const [name, engine] of ENGINES) {
  let browser: Browser;
  try {
    browser = await engine.launch();
  } catch (err) {
    check(name, "the engine launches", false, String(err).slice(0, 70));
    continue;
  }

  const problems: string[] = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text().slice(0, 120)}`);
  });

  // --- the landing page's one product shot --------------------------------
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForTimeout(3500);
  const hero = await page.evaluate(() => {
    const shot = document.querySelector(".hero-shot");
    const box = shot?.getBoundingClientRect();
    return { svg: Boolean(shot?.querySelector("svg")), width: Math.round(box?.width ?? 0) };
  });
  check(name, "the hero renders an export", hero.svg && hero.width > 300, `${hero.width}px`);

  // --- the studio ----------------------------------------------------------
  await page.goto(`${BASE}/studio`, { waitUntil: "load" });
  await skipFirstRun(page);
  await page.waitForTimeout(4000);
  const drawn = await page.evaluate(() => {
    const svg = document.querySelector('main [role="img"] svg');
    return { svg: Boolean(svg), paths: svg?.querySelectorAll("path").length ?? 0 };
  });
  check(name, "the studio draws the snippet", drawn.svg && drawn.paths > 10, `${drawn.paths} paths`);

  // --- the popover-backed listbox -----------------------------------------
  const picker = page.getByRole("combobox", { name: /file format/i });
  await picker.click();
  await page.waitForTimeout(500);
  const open = await page.evaluate(() => {
    const el = document.querySelector(".listbox-popup");
    const box = el?.getBoundingClientRect();
    return { w: Math.round(box?.width ?? 0), h: Math.round(box?.height ?? 0) };
  });
  check(name, "a listbox opens at a usable size", open.w > 80 && open.h > 40, `${open.w}x${open.h}`);

  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check(name, "Escape closes it", (await picker.getAttribute("aria-expanded")) === "false");

  // --- typing reaches the picture -----------------------------------------
  const area = page.getByRole("textbox", { name: /snippet code/i });
  await area.focus();
  await page.evaluate(() => {
    const ta = document.querySelector('textarea[aria-label="Snippet code"]') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(ta, 'const greeting = "hello";');
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => document.querySelector('main [role="img"] svg')?.textContent ?? "");
  check(name, "typing changes the picture", text.includes("greeting"), text.slice(0, 40));

  // --- the export ----------------------------------------------------------
  let saved = "";
  try {
    const download = page.waitForEvent("download", { timeout: 30_000 });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    saved = (await download).suggestedFilename();
  } catch (err) {
    saved = `failed: ${String(err).slice(0, 60)}`;
  }
  check(name, "Save produces a file", saved.endsWith(".png"), saved);

  const unique = [...new Set(problems)];
  check(name, "nothing throws", unique.length === 0, unique.slice(0, 2).join(" ;; "));

  await browser.close();
  console.log("");
}

console.log(failed === 0 ? "every engine agrees." : `${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
