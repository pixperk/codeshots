/**
 * Drive the studio the way a person would, and assert what actually happened.
 *
 * Claims about an interface are worth nothing until something has used it, so
 * this types into the snippet, formats it, cycles a line mark, moves the
 * keyboard through the controls and checks the accessible names that a screen
 * reader would read out.
 */
import { chromium } from "playwright";
import { skipFirstRun } from "./lib/first-run.mjs";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  // A real clipboard, because a synthetic paste event is not a trusted
  // gesture: the handlers run, `execCommand("insertText")` quietly refuses,
  // and the test passes having inserted nothing.
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();

const problems: string[] = [];
page.on("pageerror", (e) => problems.push(`uncaught: ${e.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() === "error") problems.push(`console: ${m.text().slice(0, 200)}`);
});

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  — ${detail}` : ""}`);
}

await page.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
  await skipFirstRun(page);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(2500);

// --- the snippet renders ----------------------------------------------------
const svgBox = await page.locator('main [role="img"] svg').first().boundingBox();
check("snippet renders", Boolean(svgBox && svgBox.width > 200), svgBox ? `${Math.round(svgBox.width)}x${Math.round(svgBox.height)}` : "no svg");

// --- typing on the snippet --------------------------------------------------
const area = page.locator('textarea[aria-label="Snippet code"]');
check("in-place editor present", (await area.count()) === 1);

await area.click();
await area.press("ControlOrMeta+a");
await area.fill("const greeting='hello'   ;\nfunction  f( a,b ){return a+b}\n");
await page.waitForTimeout(1200);

const afterType = await page.evaluate(
  () => document.querySelector('main [role="img"] svg')?.textContent ?? "",
);
check("typing updates the picture", afterType.includes("greeting"), afterType.slice(0, 60));

// --- formatting -------------------------------------------------------------
await page.getByRole("button", { name: "Format", exact: true }).click();
await page.waitForTimeout(2500);
const formatted = await area.inputValue();
check("Prettier reprinted the code", formatted.includes('const greeting = "hello";'), JSON.stringify(formatted.slice(0, 60)));
const toast = await page.locator('[aria-live="polite"]').innerText();
check("the result is announced", toast.toLowerCase().includes("prettier"), toast.slice(0, 70));

// --- language detection on paste -------------------------------------------
await page.evaluate(async () => {
  const ta = document.querySelector('textarea[aria-label="Snippet code"]') as HTMLTextAreaElement;
  ta.focus();
  ta.setSelectionRange(0, ta.value.length);
  const dt = new DataTransfer();
  dt.setData("text/plain", 'def total(items):\n    return sum(i.price for i in items)\n\nif __name__ == "__main__":\n    print(total([]))');
  ta.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  // jsdom-style paste events do not mutate the field, so do it ourselves.
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(ta, dt.getData("text/plain"));
  ta.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(1500);
await page.getByRole("tab", { name: "Panes" }).click();
// The language picker shows a name, not a value — so read what it shows.
const langValue = (await page.getByRole("combobox", { name: "Language" }).innerText()).trim();
check("paste switches the language", langValue.startsWith("Python"), langValue);

// --- line marks -------------------------------------------------------------
const gutter = page.getByRole("button", { name: /Click to focus this line/ }).first();
await gutter.click();
await page.waitForTimeout(900);
await page.getByRole("tab", { name: "Panes" }).click();
const linesPanel = await page.locator('[role="tabpanel"]').innerText();
check("clicking the gutter marks a line", linesPanel.includes("1 lines marked") || linesPanel.includes("1 line marked"), linesPanel.split("\n").slice(-3).join(" / ").slice(0, 80));

/*
 * The starting line, typed.
 *
 * It was a slider from 0 to 999 in a panel about two hundred and seventy
 * points across, so setting it to a line you actually wanted meant dragging
 * until it happened to land there, and it was reported as broken. The feature
 * was never broken. These check the number reaches the gutter and that the box
 * can be cleared to retype without the picture lurching to zero.
 */
const firstLine = page.getByRole("spinbutton", { name: "First line is" });
const gutterNumbers = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Snippet preview"] svg text')]
      .map((t) => t.textContent ?? "")
      .filter((t) => /^\d+$/.test(t))
      .slice(0, 3)
      .join(","),
  );

if ((await firstLine.count()) > 0) {
  await firstLine.fill("42");
  await page.waitForTimeout(1500);
  const numbered = await gutterNumbers();
  check("the starting line reaches the gutter", numbered === "42,43,44", numbered);

  await firstLine.fill("");
  await page.waitForTimeout(600);
  const held = await gutterNumbers();
  check("clearing the box does not lurch the picture to zero", held === "42,43,44", held);

  await firstLine.fill("1");
  await page.waitForTimeout(1200);
} else {
  check("the starting line reaches the gutter", false, "no First line is field");
}

// --- keyboard ---------------------------------------------------------------
await page.getByRole("tab", { name: "Type" }).click();
await page.waitForTimeout(600);
const named = await page.evaluate(() => {
  const out: Array<[string, string]> = [];
  for (const el of document.querySelectorAll(
    "button, select, input, textarea, [role=tab], [role=radio], [role=combobox]",
  )) {
    const labelledBy = el.getAttribute("aria-labelledby");
    const name =
      el.getAttribute("aria-label") ??
      (labelledBy ? document.getElementById(labelledBy)?.textContent?.trim() : null) ??
      (el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim() : null) ??
      el.getAttribute("title") ??
      (el as HTMLElement).innerText?.trim() ??
      "";
    if (!name) out.push([el.tagName.toLowerCase(), (el.outerHTML ?? "").slice(0, 70)]);
  }
  return out;
});
check("every control has an accessible name", named.length === 0, named.map((n) => n.join(" ")).join(" / ").slice(0, 200));

// --- tab order escapes the snippet ------------------------------------------
await area.click();
await page.keyboard.press("Tab");
const trapped = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
check("Tab alone still indents the code", trapped === "Snippet code", String(trapped));

await page.keyboard.press("Escape");
await page.keyboard.press("Tab");
const escaped = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
check("Escape then Tab leaves the snippet", escaped !== "Snippet code", String(escaped));

// --- export round trip ------------------------------------------------------
const download = page.waitForEvent("download", { timeout: 20_000 });
await page.getByRole("button", { name: "Save", exact: true }).click();
try {
  const file = await download;
  check("Save downloads a file", file.suggestedFilename().endsWith(".png"), file.suggestedFilename());
} catch {
  check("Save downloads a file", false, "no download fired");
}

// --- long code, which is the last thing because it leaves three panes ------
/*
 * A very long paste is offered columns.
 *
 * Four hundred lines in one column is a picture about fifteen times taller
 * than it is wide. It exports, at sixteen megabytes, and every platform it is
 * posted to shrinks it to fit a timeline, by which point the code is a grey
 * texture. These check the offer appears, that taking it actually fixes the
 * shape, and that the line numbers carry on across the break — which is the
 * detail that makes three columns read as one listing.
 */
const longCode = Array.from(
  { length: 400 },
  (_, i) => `export const value${i} = compute(${i}, "item ${i}");`,
).join("\n");

await page.evaluate((text) => navigator.clipboard.writeText(text), longCode);
const longBox = page.locator("textarea[data-pane]").first();
await longBox.click();
await page.keyboard.press("ControlOrMeta+a");
await page.keyboard.press("ControlOrMeta+v");
await page.waitForTimeout(3000);

const shape = () =>
  page.evaluate(() => {
    const vb = (document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "").split(" ");
    return { w: Number(vb[2] || 0), h: Number(vb[3] || 0) };
  });

const tall = await shape();
check("four hundred lines makes a very tall picture", tall.h / tall.w > 8, `${tall.w}x${tall.h}`);

const offer = page.getByRole("button", { name: /^\d+ columns$/ });
check("and the studio offers to run it in columns", (await offer.count()) === 1);

if ((await offer.count()) === 1) {
  await offer.click();
  await page.waitForTimeout(3000);

  const wide = await shape();
  check(
    "taking the offer makes it a postable shape",
    wide.h / wide.w < 3 && wide.h < tall.h / 2,
    `${wide.w}x${wide.h}, was ${tall.w}x${tall.h}`,
  );

  const panes = await page.locator("textarea[data-pane]").count();
  check("the code is dealt across the columns", panes >= 2, `${panes} panes`);

  /*
   * The gutter runs 1 to 400 once across the whole picture.
   *
   * A column that restarts at 1 is three snippets that happen to be next to
   * each other. The continuation is what makes it one listing, and it is also
   * what the renderer uses to know these panes are one file and should keep
   * their own wrap rather than being rewrapped a third as narrow.
   */
  const numbers = await page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Snippet preview"] svg text')]
      .map((t) => Number(t.textContent))
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  const seen = new Set(numbers);
  check(
    "and the line numbers carry on across the columns",
    seen.has(1) && seen.has(400) && seen.size === 400,
    `${seen.size} distinct numbers, 1..${Math.max(...numbers)}`,
  );
}

await page.screenshot({ path: "tmp/studio-driven.png" });

console.log(`\n${failures === 0 ? "all checks passed" : `${failures} check(s) failed`}`);
if (problems.length) {
  console.log("\nconsole problems:");
  for (const p of [...new Set(problems)].slice(0, 10)) console.log("  " + p);
}

await browser.close();
process.exit(failures === 0 ? 0 : 1);
