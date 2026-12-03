/**
 * A pasted screenshot goes through the same pipeline as code.
 *
 * The whole claim of this feature is that nothing downstream of the subject
 * had to change: the canvases, padding, corner radius, shadow, lean,
 * reflection, device shells and the export path never ask what is inside the
 * window. That claim is worth exactly as much as a test of it.
 *
 * It also pins the two things that are easy to get wrong and invisible when
 * wrong: a share link quietly dropping the image, and the export being named
 * after a code pane that is not being drawn.
 *
 * Run: `npm run shotcheck`, against a built site on 4500.
 */
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:4500";

const browser = await chromium.launch();
// Clipboard permission, or `Copy link` fails for a reason that has nothing to
// do with what is being tested.
const ctx = await browser.newContext({
  viewport: { width: 1500, height: 950 },
  acceptDownloads: true,
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await ctx.newPage();

const problems: string[] = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));

let failed = 0;
function check(what: string, ok: boolean, detail = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `  — ${detail}` : ""}`);
}

await page.goto(`${BASE}/studio`, { waitUntil: "load" });
await page.waitForTimeout(2500);

// Paste an image the way a person does: a File on the clipboard.
const png = await readFile("docs/terminal.png");
await page.evaluate((b64) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], "dashboard.png", { type: "image/png" }));
  window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
}, png.toString("base64"));
await page.waitForTimeout(3000);

const drawn = await page.evaluate(() => {
  const svg = document.querySelector('[aria-label="Snippet preview"] svg');
  return {
    images: svg?.querySelectorAll("image").length ?? 0,
    // No gutter numbers: a screenshot is not a file and must not be drawn as one.
    gutter: [...(svg?.querySelectorAll("text") ?? [])].filter((t) => /^\d+$/.test(t.textContent ?? "")).length,
  };
});
check("the screenshot is drawn", drawn.images === 1, `${drawn.images} image element(s)`);
check("no editor chrome is drawn over it", drawn.gutter === 0, `${drawn.gutter} gutter rows`);

check("the way back is offered", (await page.getByRole("button", { name: "Back to code" }).count()) === 1);

// A canvas control still reaches it. If this breaks, the feature is a
// separate product rather than the same one pointed at a new subject.
// `width` is "100%" so the picture can fit its box; the viewBox is the
// composition's real size and is what a canvas control moves.
const viewBox = () =>
  page.evaluate(() => document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "");
const before = await viewBox();
await page.getByRole("tab", { name: "Look" }).click();
await page.waitForTimeout(400);
const padding = page.getByRole("slider", { name: /Padding/ });
if ((await padding.count()) > 0) {
  await padding.fill("120");
  await page.waitForTimeout(1200);
  const after = await viewBox();
  check("canvas controls still reach it", before !== after, `${before} then ${after}`);
} else {
  check("canvas controls still reach it", false, "no padding slider found");
}

// Leaning it must not slide a code editor up from the bottom of the screen.
await page.getByRole("tab", { name: "Stage" }).click();
await page.waitForTimeout(400);
const leanLeft = page.getByRole("button", { name: "Left", exact: true });
if ((await leanLeft.count()) > 0) {
  await leanLeft.click();
  await page.waitForTimeout(1200);
  check("leaning it does not open a code box", (await page.locator("#codepane").count()) === 0);
} else {
  check("leaning it does not open a code box", false, "no lean control found");
}

// Named after itself, not after a code pane nobody can see.
const dl = page.waitForEvent("download", { timeout: 30_000 });
await page.getByRole("button", { name: /^Save$/ }).click();
const file = await dl;
check("the export is named after the screenshot", file.suggestedFilename() === "dashboard.png", file.suggestedFilename());

// A link cannot carry an 8 MB image, and saying nothing would lose it silently.
await page.getByRole("button", { name: "Copy link" }).click();
// The message is read from the live region, which takes a moment to fill.
const message = page.getByText(/not the screenshot/i);
const told = await message
  .waitFor({ state: "visible", timeout: 8000 })
  .then(() => true)
  .catch(() => false);
check("copying a link says the image is not in it", told);

if (problems.length > 0) {
  failed += problems.length;
  for (const p of problems) console.log(`FAIL ${p}`);
}

await browser.close();
console.log(failed === 0 ? "\nevery check passed.\n" : `\n${failed} check(s) failed.\n`);
process.exit(failed === 0 ? 0 : 1);
