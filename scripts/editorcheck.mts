/**
 * Typing in the code box behaves like a code editor.
 *
 * The box is a transparent textarea laid over the drawn picture, which means
 * every editor affordance people expect has to be built rather than inherited.
 * It also means two whole classes of bug that no other suite here can see:
 * the caret going somewhere the picture has not drawn, and React's controlled
 * -input round trip putting the caret back at the end of the text between one
 * keystroke and the next.
 *
 * Both of those shipped. A user reported the first — "the cursor stays half
 * below the window until I start typing the next line" — and the second was
 * found by this file, which caught `if (x) {` being typed as `if (x)) {`
 * because the `)` was deciding against a value one keystroke out of date.
 *
 * So this types, character by character, at a real keyboard's pace, and reads
 * back what the box holds.
 *
 * Run: `npm run editorcheck`, against a built site on 4500.
 */
import { chromium } from "playwright";
import { skipFirstRun } from "./lib/first-run.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:4500";

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();

const problems: string[] = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));

await page.goto(`${BASE}/studio`, { waitUntil: "load" });
await skipFirstRun(page);
await page.waitForTimeout(1200);

const box = page.locator("textarea[data-pane]").first();
await box.click();

let failed = 0;

async function check(what: string, want: string) {
  const got = await box.inputValue();
  const ok = got === want;
  if (!ok) failed += 1;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`}`,
  );
}

/** Clear the box and type, one character at a time, as a person would. */
async function type(s: string) {
  await box.press("ControlOrMeta+a");
  await box.press("Backspace");
  await page.keyboard.type(s);
  await page.waitForTimeout(250);
}

// --- the caret stays inside the picture ------------------------------------
await type("const c = 3;");
await page.keyboard.press("Enter");
await page.waitForTimeout(900);
const rows = await page.evaluate(() => {
  const svg = document.querySelector('[aria-label="Snippet preview"] svg');
  return [...(svg?.querySelectorAll("text") ?? [])]
    .map((t) => t.textContent ?? "")
    .filter((s) => /^\d+$/.test(s)).length;
});
// Two gutter numbers: the code, and the empty line Enter just made. Without
// it the caret sits below the drawn window, hanging out of its bottom edge.
if (rows < 2) {
  failed += 1;
  console.log(`FAIL Enter at the end draws the new line\n       gutter rows: ${rows}, want at least 2`);
} else {
  console.log(`ok   Enter at the end draws the new line  — ${rows} gutter rows`);
}

// --- the editor affordances ------------------------------------------------
await type("function f() {");
await page.keyboard.press("Enter");
await page.waitForTimeout(250);
await check("Enter inside a brace pair opens a body and closes beneath", "function f() {\n  \n}");

await type("if (x) {");
await page.keyboard.press("Enter");
await page.keyboard.type("y");
await page.waitForTimeout(250);
await check("typing lands on the indented body line", "if (x) {\n  y\n}");

await type("    ");
await page.keyboard.press("Backspace");
await page.waitForTimeout(250);
await check("backspace eats a whole indent", "  ");

await type("const s = ");
await page.keyboard.type('"');
await page.waitForTimeout(250);
await check("a quote closes itself at the end of a line", 'const s = ""');

await page.keyboard.type("hi");
await page.keyboard.type('"');
await page.waitForTimeout(250);
await check("typing the closer steps over it", 'const s = "hi"');

await type("x");
await box.press("ControlOrMeta+a");
await page.keyboard.type("(");
await page.waitForTimeout(250);
await check("a bracket wraps the selection", "(x)");

// --- a change from outside still reaches the box ---------------------------
// The box is uncontrolled, so this is the one thing that could silently stop
// working: undo, format, a preset and a share link all write to it this way.
await type("const kept = 1;");
await page.keyboard.press("ControlOrMeta+z");
await page.waitForTimeout(700);
const afterUndo = await box.inputValue();
if (afterUndo === "const kept = 1;") {
  failed += 1;
  console.log("FAIL undo reaches the box\n       the box still holds the typed text");
} else {
  console.log("ok   undo reaches the box");
}

if (problems.length > 0) {
  failed += problems.length;
  for (const p of problems) console.log(`FAIL ${p}`);
}

await browser.close();
console.log(failed === 0 ? "\nevery check passed.\n" : `\n${failed} check(s) failed.\n`);
process.exit(failed === 0 ? 0 : 1);
