/**
 * Build the two pictures the site needs of itself: the link-preview card and
 * the favicon.
 *
 * Both are generated rather than drawn by hand, for the same reason the
 * landing page renders real exports instead of screenshots: a card showing a
 * mock-up of the product is a promise, and a card showing the product's actual
 * output is evidence. The og:image below is a genuine export — the same
 * `renderSvg` the Save button runs, on a real snippet, at the 1200×630 every
 * link preview wants.
 *
 * The favicon is the wordmark's own mark, so the tab matches the logo.
 *
 * Run: `npx tsx scripts/brand.mts`. Checked in, because a build should not
 * need a browser.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { compose } from "../src/lib/render/compose";
import { renderSvg } from "../src/lib/render/svg";
import { DEFAULT_SNIPPET, newPane, type Snippet } from "../src/lib/snippet";

mkdirSync("public/brand", { recursive: true });

/* ---------------------------------------------------------------- og:image */

const CODE = `export async function retry<T>(
  work: () => Promise<T>,
  { tries = 3, base = 200 } = {},
): Promise<T> {
  let last: unknown;

  for (let i = 0; i < tries; i++) {
    try {
      return await work();
    } catch (err) {
      last = err;
      const wait = Math.random() * base * 2 ** i;
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  throw last;
}`;

const snippet: Snippet = {
  ...DEFAULT_SNIPPET,
  theme: "vitesse-dark",
  background: "ribbon-night",
  tabs: true,
  statusBar: false,
  minimap: false,
  sidebar: false,
  activityBar: false,
  breadcrumbs: false,
  lineNumbers: true,
  radius: 12,
  shadow: 3,
  padding: 52,
  fontSize: 19,
  lineHeight: 1.62,
  light: 0.45,
  vignette: 0.18,
  // 1200×630 is what Facebook, X and LinkedIn all read, so the card is made at
  // that shape rather than cropped into it afterwards.
  shape: "1.91:1",
  // The card draws its own, larger lockup below; two marks in one corner is
  // one mark too many.
  credit: false,
  panes: [newPane({ lang: "typescript", title: "retry.ts", ghostTabs: ["client.ts"], code: CODE })],
};

const out = await renderSvg(await compose(snippet), { embedFonts: true, uid: "og" });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
/*
 * The card carries the mark and the domain.
 *
 * It was the export alone, which is a fine picture and tells a reader
 * scrolling a feed nothing about where it came from — the one job a link
 * preview has. The lockup sits in the corner at card scale rather than export
 * scale, because this image is seen at about five hundred pixels wide.
 */
const LOCKUP = `
<div style="position:absolute;left:44px;bottom:38px;display:flex;align-items:center;gap:14px">
  <svg viewBox="0 0 20 20" width="34" height="34" fill="none" aria-hidden>
    <g stroke="#EBEAE6" stroke-width="1.6" stroke-linecap="square">
      <path d="M1 6V1h5"/><path d="M19 6V1h-5"/><path d="M1 14v5h5"/>
    </g>
    <rect x="6.5" y="6.5" width="7" height="7" fill="#CE3B1E"/>
  </svg>
  <span style="font:600 29px/1 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;color:#EBEAE6;letter-spacing:-0.02em">codeshots.app</span>
</div>`;

await page.setContent(
  `<style>html,body{margin:0;width:1200px;height:630px;overflow:hidden}
   .wrap{position:relative;width:1200px;height:630px}
   svg.shot{width:1200px;height:630px;display:block}</style>
   <div class="wrap">${out.svg.replace("<svg", '<svg class="shot"')}${LOCKUP}</div>`,
  { waitUntil: "networkidle" },
);
await page.waitForTimeout(500);
await page.screenshot({ path: "public/brand/og.png" });
console.log(`og.png   1200×630  (rendered from a ${out.metrics.width}×${out.metrics.height} export)`);

/* ----------------------------------------------------------------- favicon */

/** The wordmark's mark on its own: three crop marks and the snippet inside. */
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="512" height="512">
  <rect width="20" height="20" rx="4.5" fill="#17181C"/>
  <g stroke="#EBEAE6" stroke-width="1.6" stroke-linecap="square" fill="none">
    <path d="M3.4 8V3.4h4.6"/><path d="M16.6 8V3.4H12"/><path d="M3.4 12v4.6h4.6"/>
  </g>
  <rect x="7.6" y="7.6" width="4.8" height="4.8" fill="#CE3B1E"/>
</svg>`;
writeFileSync("public/brand/icon.svg", MARK);

for (const size of [32, 180]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;width:${size}px;height:${size}px}svg{width:${size}px;height:${size}px;display:block}</style>${MARK}`,
    { waitUntil: "networkidle" },
  );
  await page.screenshot({ path: size === 32 ? "public/brand/icon.png" : "public/brand/apple-icon.png", omitBackground: true });
  console.log(`${size === 32 ? "icon.png" : "apple-icon.png"} ${size}×${size}`);
}

/*
 * `/favicon.ico` as well as the modern icons.
 *
 * Browsers request `/favicon.ico` whatever the page declares, and they cache
 * whatever they get there very hard. Deleting the old one left that URL
 * returning 404, so every browser that had ever seen the site kept showing the
 * starter template's orange arrow — the declared SVG never got a look in.
 * Serving real bytes at the URL they actually ask for is what replaces it.
 *
 * An ICO may wrap a PNG directly: a six-byte header, one sixteen-byte
 * directory entry, then the image.
 */
const png = await readFile("public/brand/icon.png");
const dir = Buffer.alloc(22);
dir.writeUInt16LE(0, 0); // reserved
dir.writeUInt16LE(1, 2); // type: icon
dir.writeUInt16LE(1, 4); // one image
dir.writeUInt8(32, 6); // width
dir.writeUInt8(32, 7); // height
dir.writeUInt8(0, 8); // colours in palette: none, it is truecolour
dir.writeUInt8(0, 9); // reserved
dir.writeUInt16LE(1, 10); // colour planes
dir.writeUInt16LE(32, 12); // bits per pixel
dir.writeUInt32LE(png.length, 14);
dir.writeUInt32LE(22, 18); // the image starts straight after this entry
writeFileSync("public/favicon.ico", Buffer.concat([dir, png]));
console.log(`favicon.ico  32×32  ${dir.length + png.length} bytes`);

await browser.close();
