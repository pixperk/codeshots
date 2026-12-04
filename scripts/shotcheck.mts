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

/*
 * The drop target, while the file is still in the air.
 *
 * Dropping always worked and never looked like it would: the page sat inert
 * while a file hovered over it, so the only way to learn this was possible was
 * to let go and find out.
 *
 * The second check is the one that is easy to get wrong. `dragenter` and
 * `dragleave` fire for every element the pointer crosses, so moving across the
 * page fires a leave for the element behind and an enter for the one in front.
 * A boolean flickers the target on and off all the way across; a depth counter
 * does not.
 */
async function drag(type: string, x = 700, y = 450) {
  await page.evaluate(
    ({ type, x, y }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
      const target = document.elementFromPoint(x, y) ?? document.body;
      target.dispatchEvent(
        new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: x, clientY: y }),
      );
    },
    { type, x, y },
  );
}
const targetShown = () => page.locator("text=Drop it anywhere").count();

check("no drop target before anything is dragged", (await targetShown()) === 0);
await drag("dragenter");
await page.waitForTimeout(300);
check("dragging a file over the page offers somewhere to drop it", (await targetShown()) === 1);

await drag("dragenter", 700, 460);
await drag("dragleave", 700, 450);
await page.waitForTimeout(200);
check("and crossing between elements does not make it flicker", (await targetShown()) === 1);

await drag("dragleave", 700, 460);
await page.waitForTimeout(300);
check("leaving the window takes it away again", (await targetShown()) === 0);

// Paste an image the way a person does: a File on the clipboard.
const png = await readFile("docs/terminal.png");
// IHDR, which is always the first chunk: width and height as big-endian u32.
const PASTED = { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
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

// A formatter reprints code, and there is no code here. The button claimed
// there was, next to the name of the tool it would have used.
check(
  "the formatter stands down with a screenshot on the canvas",
  (await page.getByRole("button", { name: /^Format/ }).count()) === 0,
);

/*
 * And nor is a code pane offered from here.
 *
 * A lone screenshot is drawn with the chrome stood down. Adding a code pane
 * beside it brings the tab strip, the gutter and the status bar back all at
 * once, carrying defaults nobody chose, which is a worse picture than the one
 * that was on screen a moment before. Mixing runs the other way: start from
 * code and add the picture to it.
 */
check(
  "a lone screenshot is not offered a code pane",
  (await page.getByRole("button", { name: "Add code" }).count()) === 0,
);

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

// --- editing the image ---------------------------------------------------
const viewBoxOf = () =>
  page.evaluate(() => document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "");

/*
 * The embedded image's own natural size, which is the only honest witness to
 * an edit.
 *
 * Every edit here is supposed to change the raster. A crop drawn as a viewBox,
 * or a rotation drawn as a transform, leaves the original inside the exported
 * SVG: anyone opening the file recovers everything that was supposedly removed,
 * and for a screenshot of a dashboard that is a quiet way to leak the rest of
 * the dashboard. Reading the natural size of the data URL proves it was
 * re-encoded rather than re-framed.
 */
const naturalOf = () =>
  page.evaluate(async () => {
    const href = document.querySelector('[aria-label="Snippet preview"] svg image')?.getAttribute("href") ?? "";
    if (!href) return null;
    const img = new Image();
    await new Promise((r) => {
      img.onload = r;
      img.onerror = r;
      img.src = href;
    });
    return { w: img.naturalWidth, h: img.naturalHeight };
  });

const beforeCrop = await viewBoxOf();
const pasted = await naturalOf();
check(
  "the pasted image is embedded at its own size",
  pasted?.w === PASTED.w && pasted?.h === PASTED.h,
  `${pasted?.w}x${pasted?.h}, file is ${PASTED.w}x${PASTED.h}`,
);

await page.getByRole("button", { name: "Edit image" }).click();
await page.waitForTimeout(600);
check("Edit image opens the editor on the crop tool", await page.getByRole("button", { name: "Crop", exact: true }).isVisible());
check("the crop rectangle has eight handles", (await page.getByRole("button", { name: /Resize from/ }).count()) === 8);

/*
 * The rectangle is on the image, not on the stage.
 *
 * This is the assertion behind the whole editor. The first version drew the
 * crop over the device window on the canvas, and a screenshot set to fill its
 * screen is drawn with `slice` — so parts of it sit outside that window and a
 * rectangle drawn there named different pixels than the ones under the cursor.
 * Leaning the device made it worse, because then the window was not even
 * axis-aligned. If the selection and the drawn image share a box, the mapping
 * is the identity and cannot drift.
 */
const boxes = await page.evaluate(() => {
  const group = document.querySelector('[aria-label="Edit image"]');
  const img = group?.querySelector("img");
  const sel = group?.querySelector(".cursor-move");
  if (!img || !sel) return null;
  const a = img.getBoundingClientRect();
  const b = sel.getBoundingClientRect();
  return {
    w: a.width,
    h: a.height,
    dx: Math.abs(a.x - b.x),
    dy: Math.abs(a.y - b.y),
    dw: Math.abs(a.width - b.width),
    dh: Math.abs(a.height - b.height),
  };
});
check(
  "the picture is actually on screen",
  boxes !== null && boxes.w > 200 && boxes.h > 150,
  boxes ? `${Math.round(boxes.w)}x${Math.round(boxes.h)}` : "no picture",
);
check(
  "the crop rectangle sits exactly on the drawn image, not on the stage",
  boxes !== null && boxes.dx < 2 && boxes.dy < 2 && boxes.dw < 2 && boxes.dh < 2,
  JSON.stringify(boxes),
);

const handle = page.getByRole("button", { name: "Resize from se" });
const hb = await handle.boundingBox();
if (hb) {
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x - 160, hb.y - 120, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}
await page.keyboard.press("Enter");
await page.waitForTimeout(2000);
check("dragging a handle and pressing Enter crops it", (await viewBoxOf()) !== beforeCrop);

const cropped = await naturalOf();
check(
  "the cropped pixels are gone from the image, not just hidden",
  cropped !== null && cropped.w > 0 && cropped.w < PASTED.w,
  cropped ? `${cropped.w}x${cropped.h}, pasted ${PASTED.w}x${PASTED.h}` : "no image",
);

/*
 * Apply, for people who do not know about Enter.
 *
 * The keystroke was the only way to finish a crop and nothing on screen said
 * so, which made the whole tool a dead end for anybody who did not already
 * know. Both routes have to work.
 */
const sw = await page.getByRole("button", { name: "Resize from sw" }).boundingBox();
if (sw) {
  await page.mouse.move(sw.x + sw.width / 2, sw.y + sw.height / 2);
  await page.mouse.down();
  await page.mouse.move(sw.x + 70, sw.y - 50, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
await page.getByRole("button", { name: "Apply", exact: true }).click();
await page.waitForTimeout(2000);
const applied = await naturalOf();
check(
  "the Apply button crops as well as the Enter key",
  applied !== null && cropped !== null && applied.w < cropped.w,
  `${applied?.w}x${applied?.h} from ${cropped?.w}x${cropped?.h}`,
);

// Rotate: the sides swap, in the raster.
await page.getByRole("button", { name: "Stretch and turn" }).click();
await page.getByRole("button", { name: "Turn a quarter right" }).click();
await page.getByRole("button", { name: "Apply", exact: true }).click();
await page.waitForTimeout(2000);
const turned = await naturalOf();
check(
  "a quarter turn is baked in, sides swapped",
  turned !== null && applied !== null && Math.abs(turned.w - applied.h) <= 1 && Math.abs(turned.h - applied.w) <= 1,
  `${turned?.w}x${turned?.h} from ${applied?.w}x${applied?.h}`,
);

/*
 * Stretching is a drag, so this is a drag.
 *
 * The east handle pulled outwards must widen the raster and leave the height
 * alone. Nothing about that claim is testable from the controls: they are
 * eight circles on the picture, and the only evidence is the picture's own
 * size afterwards.
 */
const stretchHandle = page.getByRole("button", { name: "Stretch from e" });
const sb = await stretchHandle.boundingBox();
if (sb) {
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await page.mouse.down();
  await page.mouse.move(sb.x + 90, sb.y + sb.height / 2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
await page.getByRole("button", { name: "Apply", exact: true }).click();
await page.waitForTimeout(2000);
const stretched = await naturalOf();
check(
  "dragging the east handle stretches the raster wider, same height",
  stretched !== null && turned !== null && stretched.w > turned.w + 8 && Math.abs(stretched.h - turned.h) <= 1,
  `${stretched?.w}x${stretched?.h} from ${turned?.w}x${turned?.h}`,
);

// Revert undoes every edit at once, back to what was pasted.
await page.getByRole("button", { name: "Revert" }).click();
await page.waitForTimeout(2000);
const back = await naturalOf();
check(
  "Revert restores the image as it arrived",
  back?.w === PASTED.w && back?.h === PASTED.h,
  `${back?.w}x${back?.h}`,
);
check("and the composition is back where it started", (await viewBoxOf()) === beforeCrop);

await page.getByRole("button", { name: "Done" }).click();
await page.waitForTimeout(500);
check(
  "Done closes the editor and the canvas is back",
  (await page.getByRole("group", { name: "Edit image" }).count()) === 0 &&
    (await page.getByRole("button", { name: "Edit image" }).count()) === 1,
);


// --- fitting it into a device -------------------------------------------
/*
 * The editor has to show the device, or "does this screenshot fit the phone"
 * is a question about a picture with no phone anywhere near it. These check
 * the two claims that matter: the frame drawn is the one the renderer
 * computed, and Cover and Fit do visibly different things to the picture.
 */
await page.getByRole("tab", { name: "Stage" }).click();
await page.waitForTimeout(400);
await page.getByRole("combobox", { name: "Device" }).click();
await page.waitForTimeout(300);
await page.getByRole("option", { name: /Phone/i }).first().click();
await page.waitForTimeout(2000);

await page.getByRole("button", { name: "Edit image" }).click();
await page.waitForTimeout(800);

type Rect4 = { x: number; y: number; w: number; h: number } | null;

/*
 * No helper function inside the page callback, deliberately. The callback is
 * serialised and run in the browser, and esbuild's name-keeping rewrites a
 * function assigned to a const into a `__name(...)` call whose helper only
 * exists back here — so the page throws `__name is not defined`. A loop
 * carries no such baggage.
 */
const framed = () =>
  page.evaluate(() => {
    const root = document.querySelector('[aria-label="Edit image"]');
    const out: Record<string, { x: number; y: number; w: number; h: number } | null> = {};
    for (const k of ["body", "screen", "area", "picture"]) {
      const r = root?.querySelector(`[data-frame="${k}"]`)?.getBoundingClientRect();
      out[k] = r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
    }
    return out as { body: Rect4; screen: Rect4; area: Rect4; picture: Rect4 };
  });

const cover = await framed();
check("the device body is drawn around the picture", (cover.body?.w ?? 0) > 50 && (cover.body?.h ?? 0) > 50);
check(
  "the screen sits inside the body",
  cover.screen !== null &&
    cover.body !== null &&
    cover.screen.x >= cover.body.x - 1 &&
    cover.screen.y >= cover.body.y - 1 &&
    cover.screen.w <= cover.body.w + 1,
  JSON.stringify(cover),
);
check(
  "covering spills the picture past the screen, which is what is being lost",
  cover.picture !== null && cover.area !== null && cover.picture.w >= cover.area.w - 1 && cover.picture.h >= cover.area.h - 1,
  JSON.stringify({ picture: cover.picture, area: cover.area }),
);

await page.getByRole("button", { name: "Fit", exact: true }).click();
await page.waitForTimeout(1500);
const inside = await framed();
check(
  "fitting puts the whole picture inside the screen instead",
  inside.picture !== null &&
    inside.area !== null &&
    inside.picture.w <= inside.area.w + 1 &&
    inside.picture.h <= inside.area.h + 1,
  JSON.stringify({ picture: inside.picture, area: inside.area }),
);
check(
  "and the crop rectangle followed the picture",
  await page.evaluate(() => {
    const root = document.querySelector('[aria-label="Edit image"]');
    const pic = root?.querySelector('[data-frame="picture"]')?.getBoundingClientRect();
    const sel = root?.querySelector(".cursor-move")?.getBoundingClientRect();
    return !!pic && !!sel && Math.abs(pic.width - sel.width) < 2 && Math.abs(pic.x - sel.x) < 2;
  }),
);

/*
 * A corner keeps the proportions, and does not run away.
 *
 * The scale used to be measured against the live draft rather than the size
 * the gesture started at, so every pointer move multiplied the result of the
 * last one and a corner dragged an inch went straight to the size limit. The
 * ratio is the assertion; the size is the one that catches the runaway.
 */
await page.getByRole("button", { name: "Stretch and turn" }).click();
await page.waitForTimeout(400);
const beforeCorner = await naturalOf();
const corner = await page.getByRole("button", { name: "Stretch from se" }).boundingBox();
if (corner) {
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y + 60, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
await page.getByRole("button", { name: "Apply", exact: true }).click();
await page.waitForTimeout(2000);
const bigger = await naturalOf();
check(
  "a corner drag scales both sides and keeps the proportions",
  bigger !== null &&
    beforeCorner !== null &&
    bigger.w > beforeCorner.w &&
    bigger.h > beforeCorner.h &&
    Math.abs(bigger.w / bigger.h - beforeCorner.w / beforeCorner.h) < 0.02,
  `${bigger?.w}x${bigger?.h} from ${beforeCorner?.w}x${beforeCorner?.h}`,
);
check(
  "and it does not run away to the size limit",
  bigger !== null && beforeCorner !== null && bigger.w < beforeCorner.w * 2,
  `${bigger?.w} against ${beforeCorner?.w}`,
);

// Stretching to the screen's own shape is the thing somebody came here to do.
await page.getByRole("button", { name: "Stretch and turn" }).click();
await page.getByRole("button", { name: "Stretch to the screen" }).click();
await page.getByRole("button", { name: "Apply", exact: true }).click();
await page.waitForTimeout(2000);
const fitted = await framed();
check(
  "stretching to the screen fills it exactly",
  fitted.picture !== null &&
    fitted.area !== null &&
    Math.abs(fitted.picture.w - fitted.area.w) < 2 &&
    Math.abs(fitted.picture.h - fitted.area.h) < 2,
  JSON.stringify({ picture: fitted.picture, area: fitted.area }),
);

await page.getByRole("button", { name: "Done" }).click();
await page.waitForTimeout(600);

// Named after itself, not after a code pane nobody can see.
const dl = page.waitForEvent("download", { timeout: 30_000 });
await page.getByRole("button", { name: /^Save$/ }).click();
const file = await dl;
check("the export is named after the screenshot", file.suggestedFilename() === "dashboard.png", file.suggestedFilename());

// --- marking it up -------------------------------------------------------
/*
 * Marks are vector and go into the export as vector, so they stay crisp and
 * stay editable. Redaction is the one that is not: see below.
 */
const survivedMarksBase = await naturalOf();
await page.getByRole("main").getByRole("button", { name: "Edit image" }).click();
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Mark up" }).click();
await page.waitForTimeout(500);

const picture = await page.locator('[data-frame="image"]').boundingBox();
async function dragOn(x1: number, y1: number, x2: number, y2: number) {
  if (!picture) return;
  await page.mouse.move(picture.x + picture.width * x1, picture.y + picture.height * y1);
  await page.mouse.down();
  await page.mouse.move(picture.x + picture.width * x2, picture.y + picture.height * y2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}

await dragOn(0.1, 0.1, 0.4, 0.3);
await page.getByRole("button", { name: "Arrow" }).click();
await dragOn(0.75, 0.2, 0.5, 0.45);
await page.getByRole("button", { name: "Text" }).click();
await dragOn(0.15, 0.82, 0.15, 0.82);
await page.getByRole("textbox", { name: "Text" }).fill("the slow one");
await page.waitForTimeout(800);

const drawn2 = await page.evaluate(() => {
  const svg = document.querySelector('[aria-label="Snippet preview"] svg');
  return {
    boxes: svg?.querySelectorAll('rect[stroke="#E5484D"]').length ?? 0,
    arrowheads: svg?.querySelectorAll('path[fill="#E5484D"]').length ?? 0,
    labelled: [...(svg?.querySelectorAll("text") ?? [])].some((t) => t.textContent === "the slow one"),
  };
});
check("a box, an arrow and a label reach the export", drawn2.boxes === 1 && drawn2.arrowheads === 1 && drawn2.labelled, JSON.stringify(drawn2));

// Vector, not painted into the picture: the raster is untouched by a mark.
const afterMarks = await naturalOf();
check(
  "marks do not touch the raster, so they stay editable",
  afterMarks !== null && survivedMarksBase !== null && afterMarks.w === survivedMarksBase.w,
  `${afterMarks?.w} against ${survivedMarksBase?.w}`,
);

/*
 * Redaction, which is the one that has to destroy.
 *
 * A black rectangle drawn over an image in the export is a covering, not a
 * redaction: the picture underneath is still in the file and anybody who opens
 * it recovers whatever was supposedly hidden. This is the assertion that the
 * pixels are actually gone — the raster is re-encoded, so its data URL changes
 * even though its dimensions do not.
 */
const beforeRedaction = await page.evaluate(
  () => document.querySelector('[aria-label="Snippet preview"] svg image')?.getAttribute("href")?.length ?? 0,
);
await page.getByRole("button", { name: "Redact" }).click();
await page.waitForTimeout(400);
await dragOn(0.3, 0.45, 0.7, 0.6);
await page.waitForTimeout(2500);

const redacted = await page.evaluate(() => {
  const href = document.querySelector('[aria-label="Snippet preview"] svg image')?.getAttribute("href") ?? "";
  return { length: href.length, rects: document.querySelectorAll('[aria-label="Snippet preview"] svg rect').length };
});
check(
  "a redaction re-encodes the picture rather than covering it",
  redacted.length > 0 && redacted.length !== beforeRedaction,
  `${redacted.length} against ${beforeRedaction} before`,
);
const stillSameSize = await naturalOf();
check(
  "and it does not resize the picture doing it",
  stillSameSize !== null && afterMarks !== null && stillSameSize.w === afterMarks.w && stillSameSize.h === afterMarks.h,
  `${stillSameSize?.w}x${stillSameSize?.h}`,
);

// Clear the marks again: everything after this expects a plain picture.
await page.getByRole("button", { name: "Clear all" }).click();
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Done" }).click();
await page.waitForTimeout(800);

// --- it survives leaving ------------------------------------------------
/*
 * A composition holding a screenshot cannot go in a link: the whole picture
 * would have to fit in the URL. So reloading the tab used to lose it — the
 * draft was the URL encoding, which throws the images away by design, and the
 * code came back without the picture.
 */
// Whatever is on screen now, edits and all, is what has to come back.
const beforeReload = await naturalOf();
await page.reload({ waitUntil: "load" });
await page.waitForTimeout(3500);
const survived = await naturalOf();
check(
  "a reload brings the screenshot back, not just the code",
  survived !== null && beforeReload !== null && survived.w === beforeReload.w && survived.h === beforeReload.h,
  `${survived?.w}x${survived?.h} after, ${beforeReload?.w}x${beforeReload?.h} before`,
);

// And out to a file, which is how one leaves the tab at all.
const saveDl = page.waitForEvent("download", { timeout: 30_000 });
await page.getByRole("button", { name: "Save project" }).click();
const project = await saveDl;
check("a project saves to a file", project.suggestedFilename().endsWith(".codeshot"), project.suggestedFilename());

const projectPath = `/tmp/codeshots-project-${Date.now()}.codeshot`;
await project.saveAs(projectPath);

// Clear it out, then open the file and expect the picture back.
await page.getByRole("button", { name: "Start over" }).click();
await page.waitForTimeout(2000);
check("starting over clears the picture", (await naturalOf()) === null);

await page.locator('input[aria-label="Open a Codeshots project"]').setInputFiles(projectPath);
await page.waitForTimeout(3000);
const reopened = await naturalOf();
check(
  "opening the project brings the picture back",
  reopened !== null && survived !== null && reopened.w === survived.w && reopened.h === survived.h,
  `${reopened?.w}x${reopened?.h}, saved ${survived?.w}x${survived?.h}`,
);

// --- code and a screenshot in one picture --------------------------------
/*
 * A picture is a pane, so a picture beside code is the split layout doing what
 * it already did. These check the three things that were not free.
 */
/*
 * From a clean slate, deliberately.
 *
 * Everything above leaves the composition leaning on a phone with its chrome
 * stood down, and a handset keeps only the first pane — two panes do not go on
 * a screen three hundred points across. Run from there, every assertion below
 * would have been made about a composition that had quietly dropped the thing
 * being tested. "Start over" is the product's own way back.
 */
await page.getByRole("button", { name: "Start over" }).click();
await page.waitForTimeout(1500);
await page
  .getByRole("button", { name: /Skip/ })
  .click()
  .catch(() => {});
await page.waitForTimeout(2000);

const [codeOnly, codeOnlyH] = await page.evaluate(() => {
  const vb = (document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "").split(" ");
  return [Number(vb[2] || 0), Number(vb[3] || 0)];
});

await page.getByRole("tab", { name: "Panes" }).click();
await page.waitForTimeout(400);
const picker = page.waitForEvent("filechooser");
await page.getByRole("button", { name: "Add a screenshot" }).click();
await (await picker).setFiles("docs/terminal.png");
await page.waitForTimeout(3000);

const mixed = await page.evaluate(() => {
  const svg = document.querySelector('[aria-label="Snippet preview"] svg');
  const vb = svg?.getAttribute("viewBox") ?? "";
  return {
    width: Number(vb.split(" ")[2] || 0),
    images: svg?.querySelectorAll("image").length ?? 0,
    // Line numbers: the chrome stays, because a window holding a code pane
    // really is an editor even when the pane beside it holds a picture.
    gutter: [...(svg?.querySelectorAll("text") ?? [])].filter((t) => /^\d+$/.test(t.textContent ?? "")).length,
    textareas: document.querySelectorAll("textarea[data-pane]").length,
    // The picture mark's own blue tile, which no language mark uses.
    imageMarks: [...(svg?.querySelectorAll("path") ?? [])].filter((pth) => pth.getAttribute("fill") === "#4C8DB8")
      .length,
  };
});
check("a screenshot sits beside the code", mixed.images === 1 && mixed.gutter > 0, JSON.stringify(mixed));
check("and it is marked as a picture, not as plain text", mixed.imageMarks > 0, `${mixed.imageMarks} picture marks`);
check(
  "only the code pane can be typed into",
  mixed.textareas === 1,
  `${mixed.textareas} text boxes for 2 panes`,
);
/*
 * The size assertion, which is the one that broke.
 *
 * A screenshot's natural size is the screenshot, so a 1400-point one beside a
 * 600-point code pane made a 2800-point window — and the preview then scaled
 * the whole thing down to fit, which looks exactly like the code shrinking.
 * A picture sized to the code it sits beside roughly doubles the width, never
 * quadruples it.
 */
check(
  "and the code keeps its size: the picture does not take the room",
  mixed.width > codeOnly && mixed.width < codeOnly * 2.1,
  `${mixed.width} against ${codeOnly} on its own`,
);

/*
 * A wide picture does not take the room the code needs.
 *
 * This is the one that was reported as "the code becomes very small". Nothing
 * ever happened to the code: a 2400x700 capture beside a 531 point code pane
 * asked for 1934 points of window, the composition went from 647 to 2465, and
 * the preview scaled the whole thing to 0.45 to fit it on screen. Same font,
 * same measurements, a third of the size.
 *
 * A picture may now have at most the width of the code it sits beside, so the
 * worst case is a window twice the width of the code alone, which is what a
 * split has always cost.
 */
{
  const maker = await ctx.newPage();
  await maker.setViewportSize({ width: 2400, height: 700 });
  await maker.setContent('<body style="margin:0;background:linear-gradient(90deg,#123,#59a)"></body>');
  await maker.screenshot({ path: "/tmp/codeshots-wide.png" });
  await maker.close();

  const widePicker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Replace" }).click();
  await (await widePicker).setFiles("/tmp/codeshots-wide.png");
  await page.waitForTimeout(2500);

  const widened = await page.evaluate(() => {
    const vb = document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "";
    return Number(vb.split(" ")[2] || 0);
  });
  check(
    "a very wide picture still does not squeeze the code",
    widened > 0 && widened < codeOnly * 2.2,
    `${widened} against ${codeOnly} for the code alone`,
  );
}

/*
 * And stacking a tall one does not swallow the layout either.
 *
 * The same bargain turned ninety degrees, and it was missing: a 700x2400
 * capture stacked under a 570 point code pane took 1821 points of height, the
 * composition went to 647x2523, and the preview scaled it to 0.30 to fit.
 * Side by side the same picture cost nothing, because only that direction had
 * been fixed.
 */
{
  const maker = await ctx.newPage();
  await maker.setViewportSize({ width: 700, height: 2400 });
  await maker.setContent('<body style="margin:0;background:linear-gradient(180deg,#123,#59a)"></body>');
  await maker.screenshot({ path: "/tmp/codeshots-tall.png" });
  await maker.close();

  const tallPicker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Replace" }).click();
  await (await tallPicker).setFiles("/tmp/codeshots-tall.png");
  await page.waitForTimeout(2500);

  await page.getByRole("button", { name: "Stacked" }).click();
  await page.waitForTimeout(2500);
  const stacked = await page.evaluate(() => {
    const vb = document.querySelector('[aria-label="Snippet preview"] svg')?.getAttribute("viewBox") ?? "";
    return Number(vb.split(" ")[3] || 0);
  });
  check(
    "a very tall picture does not swallow a stacked layout",
    stacked > 0 && stacked < codeOnlyH * 2.4,
    `${stacked} tall against ${codeOnlyH} for the code alone`,
  );
  await page.getByRole("button", { name: "Side by side" }).click();
  await page.waitForTimeout(2000);
}

/*
 * The pane is the picture's shape, whatever else is on screen.
 *
 * The width was settled against the code pane's own height, and then the area
 * grew — for a sidebar taller than the code, for a device screen, for the
 * chrome's minimum — leaving the pane taller than the width was computed for,
 * so `slice` cropped the picture hard. Switching the file explorer on was
 * enough to turn a photograph into a narrow strip of itself.
 */
await page.getByRole("tab", { name: "Editor" }).click();
await page.waitForTimeout(400);
for (const name of ["File explorer", "Activity bar"]) {
  const box = page.getByRole("checkbox", { name });
  if ((await box.count()) && !(await box.first().isChecked())) await box.first().click();
}
await page.waitForTimeout(2500);

/*
 * Fitted, never cropped, and clear of the window's own edge.
 *
 * A picture sharing a window has its pane shaped by the code beside it and by
 * a cap on how much room it may take, so "cover" would crop somebody's
 * screenshot to a rectangle they never chose. `meet` is that guarantee stated
 * where the renderer makes it.
 *
 * The clearance is the other half. A pane fills its share of the window
 * exactly, so a picture drawn flush into one ran into the window's rounded
 * corner and under its inset hairline, and the corner took a bite out of the
 * picture.
 */
const fit = await page.evaluate(() => {
  const svg = document.querySelector('[aria-label="Snippet preview"] svg');
  const im = svg?.querySelector("image");
  const clip = svg?.querySelector("clipPath rect");
  return {
    par: im?.getAttribute("preserveAspectRatio") ?? "",
    right: Number(im?.getAttribute("x")) + Number(im?.getAttribute("width")),
    windowW: Number(clip?.getAttribute("width") ?? 0),
  };
});
check("a picture sharing a window is fitted, never cropped", fit.par.endsWith("meet"), fit.par);
check(
  "and its edges clear the window's own corner",
  fit.windowW > 0 && fit.right < fit.windowW - 2,
  `right edge ${fit.right} against a window ${fit.windowW} wide`,
);

/*
 * Replace swaps the picture in this pane, and leaves the rest alone.
 *
 * It opened the picker with the same errand as the header's Screenshot
 * button, which starts a new composition, so replacing the screenshot in a
 * two pane picture threw the code pane away.
 */
// The pane list lives in the Panes tab, and the checks above left the rail
// pointed somewhere else.
await page.getByRole("tab", { name: "Panes" }).click();
await page.waitForTimeout(500);
const beforeSwap = await page.locator('[role="tabpanel"] button span.font-mono').allTextContents();
const swapPicker = page.waitForEvent("filechooser");
await page.getByRole("button", { name: "Replace" }).click();
await (await swapPicker).setFiles("docs/marks.png");
await page.waitForTimeout(2500);
const afterSwap = await page.locator('[role="tabpanel"] button span.font-mono').allTextContents();
check(
  "Replace swaps this pane's picture and keeps the others",
  afterSwap.length === beforeSwap.length && afterSwap[0] === beforeSwap[0] && afterSwap[1] !== beforeSwap[1],
  `${beforeSwap.join(", ")} then ${afterSwap.join(", ")}`,
);

await page.getByRole("main").getByRole("button", { name: "Edit image" }).click();
await page.waitForTimeout(900);
check(
  "the editor shows the other pane, so the fit can be judged",
  (await page.locator('[data-frame="sibling"]').count()) === 1,
);
await page.getByRole("button", { name: "Done" }).click();
await page.waitForTimeout(600);

// With code first, the code is the subject and the picture is the
// illustration, so the file is named after the code.
const mixedDl = page.waitForEvent("download", { timeout: 30_000 });
await page.getByRole("button", { name: /^Save$/ }).click();
const mixedFile = await mixedDl;
check(
  "a mixed picture is named after its first pane",
  mixedFile.suggestedFilename() === "retry.png",
  mixedFile.suggestedFilename(),
);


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
