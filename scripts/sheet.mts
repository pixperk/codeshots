/**
 * Contact sheets of the sweep, so the pictures can be looked at.
 *
 * Measurements prove nothing is cropped. They cannot tell you a tab strip is
 * crowded, a status bar is the wrong grey, or a laptop base reads as a smear,
 * so the permutations get laid out in labelled grids and photographed. Fonts
 * are served over http exactly as the app serves them, because a sheet shot
 * with fallback metrics would be a picture of a different product.
 *
 * Usage: `npx tsx scripts/sheet.mts [name-filter] [--cols 4]`
 */
import { createServer } from "node:http";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const filter = args.find((a) => !a.startsWith("--"));
const cols = Number(args[args.indexOf("--cols") + 1]) || 4;

const TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".html": "text/html",
  ".css": "text/css",
  ".png": "image/png",
};

let sheetHtml = "";
const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  // The page is served rather than injected: `setContent` leaves the document
  // on about:blank, where none of its image or font URLs resolve.
  if (url === "/sheet") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(sheetHtml);
    return;
  }
  const path = url.startsWith("/tmp/") ? join(process.cwd(), url) : join(process.cwd(), "public", url);
  try {
    const body = await readFile(path);
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});
await new Promise<void>((r) => server.listen(4321, r));

const all = (await readdir("tmp/sweep")).filter((f) => f.endsWith(".svg")).sort();
const files = filter ? all.filter((f) => f.includes(filter)) : all;
if (files.length === 0) {
  console.log(`nothing matches "${filter}". ${all.length} available.`);
  process.exit(1);
}

await mkdir("tmp/sheets", { recursive: true });

// Each cell is the real picture at a fixed width, with its name under it, on a
// mid grey that is neither of the themes — so a light export and a dark one
// are both honestly readable against it.
const cell = 440;
const html = `<!doctype html><meta charset="utf-8">
<style>
  @font-face { font-family: "CS UI"; src: url("/fonts/inter-400-normal.woff2") format("woff2"); font-display: block }
  body { margin: 0; background: #6b6b70; font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; color: #fff }
  ul { display: grid; grid-template-columns: repeat(${cols}, ${cell}px); gap: 22px; list-style: none; margin: 0; padding: 22px }
  li { min-width: 0 }
  figure { margin: 0 }
  .shot { background: repeating-conic-gradient(#56565a 0% 25%, #4e4e52 0% 50%) 50% / 18px 18px; border-radius: 4px; overflow: hidden }
  .shot img { display: block; width: 100%; height: auto }
  figcaption { margin-top: 6px; font-family: ui-monospace, monospace; font-size: 11px; opacity: 0.85 }
</style>
<ul>${files
  .map(
    (f) =>
      `<li><figure><div class="shot"><img src="/tmp/sweep/${f}" alt=""></div><figcaption>${f.replace(
        ".svg",
        "",
      )}</figcaption></figure></li>`,
  )
  .join("")}</ul>`;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: cols * cell + (cols + 1) * 22, height: 1200 },
  deviceScaleFactor: 1,
});
sheetHtml = html;
await page.goto("http://localhost:4321/sheet", { waitUntil: "load" });
// The <img> elements each load an SVG that itself loads a font file.
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all(
    Array.from(document.images).map(
      (i) => i.complete || new Promise((r) => i.addEventListener("load", r, { once: true })),
    ),
  );
});
await page.waitForTimeout(1200);

// Split into pages so no single image is too tall to look at properly.
const total = await page.evaluate(() => document.documentElement.scrollHeight);
const pageH = 1500;
const pages = Math.max(1, Math.ceil(total / pageH));
const label = filter ?? "all";
for (let i = 0; i < pages; i++) {
  await page.setViewportSize({ width: cols * cell + (cols + 1) * 22, height: Math.min(pageH, total - i * pageH) });
  await page.evaluate((y) => window.scrollTo(0, y), i * pageH);
  await page.waitForTimeout(200);
  const out = `tmp/sheets/${label}-${String(i + 1).padStart(2, "0")}.png`;
  await page.screenshot({ path: out });
  console.log(out);
}

await browser.close();
server.close();
