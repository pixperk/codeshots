/**
 * Photograph named sweep renders at full size, to look at closely.
 *
 * A contact sheet shows whether a permutation is broken; this shows whether
 * it is good. The laptop's notch, its lift recess and its feet were all found
 * here and nowhere else, because at thumbnail size each of them was a few
 * grey pixels.
 *
 * Usage: `npx tsx scripts/closeup.mts device-laptop-flat shell-black`
 */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";
const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const path = url.startsWith("/tmp/") ? join(process.cwd(), url) : join(process.cwd(), "public", url);
  try {
    const body = await readFile(path);
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});
await new Promise<void>((r) => server.listen(4322, r));
await mkdir("tmp/full", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const name of process.argv.slice(2)) {
  await page.goto(`http://localhost:4322/tmp/sweep/${name}.svg`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const box = await (await page.$("svg"))!.boundingBox();
  await page.setViewportSize({ width: Math.ceil(box!.width), height: Math.ceil(box!.height) });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `tmp/full/${name}.png` });
  console.log(`tmp/full/${name}.png  ${Math.round(box!.width)}x${Math.round(box!.height)}`);
}
await browser.close();
server.close();
