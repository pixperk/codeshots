/**
 * Rasterise the smoke-test SVGs so a person can look at them.
 *
 * Serves `public/` and `tmp/` over http so the font files resolve the way they
 * do in the real app, then screenshots each SVG at its natural size.
 */
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".html": "text/html",
};

const server = createServer(async (req, res) => {
  const url = (req.url ?? "/").split("?")[0];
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

const files = (await readdir("tmp")).filter((f) => f.endsWith(".svg"));
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });

for (const file of files) {
  await page.goto(`http://localhost:4321/tmp/${file}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const el = await page.$("svg");
  const box = await el!.boundingBox();
  await page.setViewportSize({ width: Math.ceil(box!.width), height: Math.ceil(box!.height) });
  await el!.screenshot({ path: `tmp/${file.replace(".svg", ".png")}` });
  console.log(`shot tmp/${file.replace(".svg", ".png")}  ${Math.round(box!.width)}x${Math.round(box!.height)}`);
}

await browser.close();
server.close();
