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
  panes: [newPane({ lang: "typescript", title: "retry.ts", ghostTabs: ["client.ts"], code: CODE })],
};

const out = await renderSvg(await compose(snippet), { embedFonts: true, uid: "og" });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(
  `<style>html,body{margin:0;width:1200px;height:630px;overflow:hidden}svg{width:1200px;height:630px;display:block}</style>${out.svg}`,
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

await browser.close();
