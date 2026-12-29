/**
 * The page does not jump while it loads.
 *
 * Cumulative Layout Shift is the one web vital a reader experiences as the
 * site being broken rather than as the site being slow: text moves out from
 * under their eyes, and a button is somewhere else by the time they reach it.
 * Google treats anything above 0.1 as needing work and 0.25 as poor.
 *
 * This exists because the landing page measured 0.47 on a laptop and 0.72 on a
 * phone, and both came from the same two places: the hero reserved no space
 * for the picture it was about to draw, and the canvas measured its own fit
 * *after* the browser had already painted it at full size. Neither is visible
 * in any screenshot and neither breaks a single assertion anywhere else.
 *
 * Run: `npm run vitals`, against a built site on 4500.
 */
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:4500";

/** Google's own boundary between "good" and "needs improvement". */
const GOOD = 0.1;

type Shift = {
  value: number;
  at: number;
  sources: Array<{ tag: string; cls: string; from: string; to: string }>;
};

const browser = await chromium.launch();
let failed = 0;

function check(what: string, ok: boolean, detail = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `  — ${detail}` : ""}`);
}

for (const path of ["/", "/studio", "/languages", "/languages/go", "/privacy", "/about", "/carbon-alternative"]) {
  for (const [w, h, name] of [
    [1280, 900, "laptop"],
    [390, 844, "phone"],
  ] as const) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();

    /*
     * Collected from the page itself rather than from a trace.
     *
     * `buffered: true` is what makes this reliable: the shifts worth catching
     * happen in the first few hundred milliseconds, well before any script of
     * ours could attach an observer, and without it they are simply missed.
     */
    await page.addInitScript(() => {
      (window as unknown as { __shifts: Shift[] }).__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const e = entry as PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
            sources?: Array<{ node?: Element; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }>;
          };
          // A shift within half a second of a tap or a keystroke is the page
          // responding to somebody, which is not what this is looking for.
          if (e.hadRecentInput) continue;
          (window as unknown as { __shifts: Shift[] }).__shifts.push({
            value: e.value,
            at: Math.round(e.startTime),
            sources: (e.sources ?? []).map((s) => ({
              tag: s.node?.tagName ?? "?",
              cls: (s.node as HTMLElement | undefined)?.className?.toString().slice(0, 60) ?? "",
              from: `${Math.round(s.previousRect.y)}x${Math.round(s.previousRect.height)}`,
              to: `${Math.round(s.currentRect.y)}x${Math.round(s.currentRect.height)}`,
            })),
          });
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto(`${BASE}${path}`, { waitUntil: "load" });
    // Long enough for the idle-scheduled renders to land and settle.
    await page.waitForTimeout(6000);

    const shifts = (await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts)) as Shift[];
    const total = shifts.reduce((n, s) => n + s.value, 0);

    check(`${path} on a ${name} does not jump while it loads`, total < GOOD, `CLS ${total.toFixed(3)}`);

    if (total >= GOOD) {
      for (const s of [...shifts].sort((a, b) => b.value - a.value).slice(0, 3)) {
        console.log(`       ${s.value.toFixed(3)} at ${s.at}ms`);
        for (const src of s.sources.slice(0, 2)) {
          console.log(`         ${src.tag} ${src.from} -> ${src.to}  ${src.cls}`);
        }
      }
    }

    await page.close();
  }
}

await browser.close();
console.log(`\n${failed === 0 ? "nothing jumps." : `${failed} page(s) jump while loading`}`);
process.exit(failed === 0 ? 0 : 1);
