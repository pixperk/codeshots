/**
 * Drive the custom listboxes from the keyboard, in a real browser.
 *
 * Replacing a native `select` is only defensible if everything the native one
 * handed over for free is paid back, and "it is paid back" stays a claim until
 * something asserts it. So this asserts what a reader would actually hear and
 * where a keyboard would actually land — role and accessible name,
 * `aria-expanded` after Enter, `aria-activedescendant` after two arrows,
 * `document.activeElement` after Escape — plus the two things a hand-rolled
 * popup normally gets wrong: typeahead, and being clipped by the scrolling
 * panel it was opened inside.
 */
import { chromium } from "playwright";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(2000);

// --- no native select survives anywhere ------------------------------------
check("no native select left in the studio", (await page.locator("select").count()) === 0);

// --- every combobox has an accessible name ---------------------------------
// Six filter selects announcing only "combobox" is a real failure mode; this
// is the assertion that catches it.
const named = await page.evaluate(() => {
  const out: Array<{ name: string; tag: string }> = [];
  for (const el of document.querySelectorAll('[role="combobox"]')) {
    const byLabel = el.getAttribute("aria-label");
    const byId = el.getAttribute("aria-labelledby");
    const text = byId ? (document.getElementById(byId)?.textContent ?? "") : "";
    out.push({ name: (byLabel ?? text).trim(), tag: el.tagName.toLowerCase() });
  }
  return out;
});
check("every combobox is a button", named.every((c) => c.tag === "button"), named.map((c) => c.tag).join(","));
check(
  "every combobox has an accessible name",
  named.length > 0 && named.every((c) => c.name.length > 0),
  `${named.length}: ${named.map((c) => c.name || "(unnamed)").join(", ")}`,
);

// --- open and walk the theme list from the keyboard ------------------------
await page.getByRole("tab", { name: "Type" }).click();
await page.waitForTimeout(300);

// Themes live on the Type tab: the shortlist is a swatch grid, the full
// list is the listbox.
await page.getByRole("button", { name: /^All \d+$/ }).click();
await page.waitForTimeout(300);

const themes = page.getByRole("combobox", { name: /^All themes/ });
check("the full theme list is a combobox", (await themes.count()) === 1);

await themes.focus();
check("closed combobox reports collapsed", (await themes.getAttribute("aria-expanded")) === "false");

await themes.press("Enter");
await page.waitForTimeout(200);
check("Enter expands it", (await themes.getAttribute("aria-expanded")) === "true");
check("focus stays on the trigger", await themes.evaluate((el) => el === document.activeElement));

const first = await themes.getAttribute("aria-activedescendant");
await themes.press("ArrowDown");
await themes.press("ArrowDown");
const moved = await themes.getAttribute("aria-activedescendant");
check("two arrows move the active option", Boolean(first && moved && first !== moved), `${first} -> ${moved}`);

const activeText = await page.evaluate((id) => document.getElementById(id!)?.textContent ?? "", moved);
check("the active option is a real theme", activeText.trim().length > 0, activeText.trim().slice(0, 40));

// --- the popup is in the top layer, not clipped by the rail ----------------
const clipped = await page.evaluate(() => {
  const popup = document.querySelector(".listbox-popup:popover-open") as HTMLElement | null;
  if (!popup) return "no open popup";
  const box = popup.getBoundingClientRect();
  if (box.width < 80 || box.height < 40) return `collapsed ${Math.round(box.width)}x${Math.round(box.height)}`;
  // Walk ancestors: an overflow:auto panel above us would have clipped it.
  for (let el = popup.parentElement; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.overflowY === "auto" || style.overflowY === "scroll") {
      const outer = el.getBoundingClientRect();
      if (box.bottom > outer.bottom + 1) return `clipped by ${el.className.slice(0, 40)}`;
    }
  }
  return "clear";
});
check("the popup escapes the scrolling rail", clipped === "clear", clipped);

// --- typeahead, the way a native select does it ----------------------------
await themes.press("n");
await page.waitForTimeout(120);
const typed = await page.evaluate(
  (id) => document.getElementById(id!)?.textContent?.trim() ?? "",
  await themes.getAttribute("aria-activedescendant"),
);
check("typing jumps to a matching option", typed.toLowerCase().startsWith("n"), typed.slice(0, 40));

// --- Escape closes and returns focus --------------------------------------
await themes.press("Escape");
await page.waitForTimeout(200);
check("Escape collapses it", (await themes.getAttribute("aria-expanded")) === "false");
check("Escape returns focus to the trigger", await themes.evaluate((el) => el === document.activeElement));
check("no popup left open", (await page.locator(".listbox-popup:popover-open").count()) === 0);

// --- Enter commits a choice, and the picture changes -----------------------
const before = await page.evaluate(
  () => document.querySelector('main [role="img"] svg')?.outerHTML.length ?? 0,
);
await themes.press("Enter");
await themes.press("ArrowDown");
await themes.press("ArrowDown");
const chosen = await page.evaluate(
  (id) => document.getElementById(id!)?.textContent?.trim() ?? "",
  await themes.getAttribute("aria-activedescendant"),
);
await themes.press("Enter");
await page.waitForTimeout(1800);
check("the trigger shows what was chosen", (await themes.innerText()).trim().startsWith(chosen), `${chosen}`);
const after = await page.evaluate(
  () => document.querySelector('main [role="img"] svg')?.outerHTML.length ?? 0,
);
check("choosing repaints the snippet", after > 0 && after !== before, `${before} -> ${after}`);

// --- a compact listbox in the footer bar ----------------------------------
const fmt = page.getByRole("combobox", { name: "File format" });
check("the footer format control is a combobox", (await fmt.count()) === 1);
await fmt.click();
await page.waitForTimeout(200);
await page.getByRole("option", { name: /^SVG, vector/ }).click();
await page.waitForTimeout(300);
check("picking SVG updates the footer control", (await fmt.innerText()).includes("SVG"));
check(
  "the scale control goes away for a vector export",
  (await page.getByRole("combobox", { name: "Pixel scale" }).count()) === 0,
);

// --- a mouse click outside dismisses, without committing -------------------
await fmt.click();
await page.waitForTimeout(150);
await page.mouse.click(700, 500);
await page.waitForTimeout(200);
check("clicking away dismisses the popup", (await page.locator(".listbox-popup:popover-open").count()) === 0);
check("clicking away does not change the value", (await fmt.innerText()).includes("SVG"));

// --- the picker that needed icons in the first place -----------------------
await page.getByRole("tab", { name: "Panes" }).click();
await page.waitForTimeout(300);
const lang = page.getByRole("combobox", { name: "Language" });
await lang.click();
await page.waitForTimeout(250);
const adorned = await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('.listbox-popup [role="option"]'));
  const withMark = rows.filter((r) => r.querySelector("svg, span[style*='background']")).length;
  return { rows: rows.length, withMark };
});
check(
  "language rows carry their real marks",
  adorned.rows > 20 && adorned.withMark > adorned.rows * 0.6,
  `${adorned.withMark}/${adorned.rows}`,
);
const groups = await page.evaluate(() =>
  Array.from(document.querySelectorAll('.listbox-popup [role="presentation"]')).map((e) => e.textContent?.trim()),
);
check("the list keeps its group headings", groups.length >= 2, groups.join(" | "));
await lang.press("Escape");

// --- reduced motion and 390px ---------------------------------------------
await context.close();
const narrow = await browser.newContext({
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
  hasTouch: true,
});
const small = await narrow.newPage();
await small.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
await small.waitForTimeout(1500);
const overflow = await small.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
);
check("no sideways scroll at 390px", overflow <= 1, `${overflow}px`);

const small390 = small.getByRole("combobox", { name: "File format" });
if ((await small390.count()) > 0) {
  await small390.click();
  await small.waitForTimeout(250);
  const fits = await small.evaluate(() => {
    const p = document.querySelector(".listbox-popup:popover-open") as HTMLElement | null;
    if (!p) return "no popup";
    const b = p.getBoundingClientRect();
    return b.left >= 0 && b.right <= window.innerWidth + 1 ? "inside" : `off-screen ${Math.round(b.left)}..${Math.round(b.right)}`;
  });
  check("the popup stays on screen at 390px", fits === "inside", fits);
}

// A control low in a scrolling sheet: the list must go where the room is, and
// never run off the bottom of the display.
await small.getByRole("button", { name: /Settings/i }).click();
await small.waitForTimeout(400);
// The shell controls live on Stage since Look grew too long to scroll.
await small.getByRole("tab", { name: "Stage" }).click();
await small.waitForTimeout(300);
const device = small.getByRole("combobox", { name: "Device" });
await device.click();
await small.waitForTimeout(400);
const placed = await small.evaluate(() => {
  const p = document.querySelector(".listbox-popup:popover-open") as HTMLElement | null;
  if (!p) return "no popup";
  const b = p.getBoundingClientRect();
  if (b.top < 4) return `off the top by ${Math.round(-b.top)}px`;
  if (b.bottom > window.innerHeight - 4) return `off the bottom by ${Math.round(b.bottom - window.innerHeight)}px`;
  // Every row must be fully drawn, not clipped mid-hint.
  const rows = Array.from(p.querySelectorAll('[role="option"]'));
  const cut = rows.filter((r) => r.getBoundingClientRect().bottom > b.bottom + 1).length;
  return cut && p.scrollHeight <= p.clientHeight + 1 ? `${cut} row(s) clipped` : "placed";
});
check("the popup keeps clear of the screen edges at 390px", placed === "placed", placed);

await browser.close();

console.log(
  problems.length ? `\n${problems.length} page problem(s):\n  ${problems.join("\n  ")}` : "\nno page errors",
);
console.log(failures ? `\n${failures} check(s) failed.` : "\nevery check passed.");
process.exit(failures || problems.length ? 1 : 0);
