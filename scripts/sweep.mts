/**
 * Geometry sweep: render a great many permutations and measure them.
 *
 * Every claim that "nothing goes out of the frame" is unverified until
 * something has measured a real rendered picture, so this does exactly that.
 * The renderer runs here in Node, the SVGs go into a page, and Chromium
 * reports actual bounding boxes — which is the only way to be right about
 * tilt, rotation, text advance and the shadow filter at the same time.
 *
 * What it asserts, per permutation:
 *
 *   - the markup is well-formed and carries no NaN, Infinity or undefined
 *   - no rect has a negative width or height (an invisible element, normally
 *     a sign that two measurements were subtracted in the wrong order)
 *   - the window, the device shell and the whole tilted stage sit inside the
 *     canvas, so nothing is cropped by the picture's own edge
 *   - every line of code sits inside its pane, clear of the minimap — the
 *     window clip hides this failure rather than showing it, which is worse
 *   - chrome rows do not overlap the code they sit above
 *
 * Run: `npx tsx scripts/sweep.mts`, or with `--only <substring>`.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

/** The server to drive. `BASE=http://localhost:3100` points it at a build. */
const BASE = process.env.BASE ?? "http://localhost:3000";
import { BACKGROUNDS } from "../src/lib/backgrounds";
import { EDITOR_STYLES } from "../src/lib/editors";
import { MONO_FONTS } from "../src/lib/fonts";
import { DEVICES, SHELL_ORDER, TILTS } from "../src/lib/frames";
import { compose } from "../src/lib/render/compose";
import { type Metrics, reflectionDepth } from "../src/lib/render/layout";
import { renderSvg } from "../src/lib/render/svg";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "../src/lib/snippet";

const only = process.argv.includes("--only")
  ? process.argv[process.argv.indexOf("--only") + 1]
  : undefined;

const OUT = "tmp/sweep";
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// --- The code samples the permutations are drawn with -----------------------

const SHORT = `const ok = true;`;

/** A line far longer than any sane window, to prove the pane grows for it. */
const LONG = `export const selector = createSelector([getUsers, getOrders, getPayments], (users, orders, payments) => users.map((u) => ({ ...u, orders: orders.filter((o) => o.userId === u.id) })));
const x = 1;`;

const DEEP = Array.from({ length: 60 }, (_, i) => `  // line ${i + 1} of a long file`).join("\n");

const WIDE_GLYPHS = `const 挨拶 = "你好, 世界";\nconst emoji = "✅ 🚀 — ligatures: => != >=";\nconst tabs = "\tindented\twith\ttabs";`;

const TERMINAL = `$ npm run build && npm test\n> 33 routes prerendered\n> 128 passed, 0 failed`;

type Case = { name: string; snippet: Snippet };
const cases: Case[] = [];
const add = (rawName: string, patch: Partial<Snippet>) => {
  /*
   * A name is also a file name, so it may only contain what every file system
   * and every artifact store accepts.
   *
   * The aspect-ratio cases are named after the ratio — `shape-1.91:1-deep` —
   * and a colon is legal on this machine and illegal on Windows. GitHub's
   * artifact upload refuses the whole archive over one such path, so a red
   * build threw away the very pictures that would have shown what went wrong:
   * the run failed twice, once for the real reason and once for this, and the
   * second failure is the one that hid the evidence.
   */
  const name = rawName.replace(/[:"<>|*?\r\n]/g, "-");
  if (cases.some((c) => c.name === name)) throw new Error(`sweep: two cases named "${name}"`);
  cases.push({ name, snippet: { ...DEFAULT_SNIPPET, ...patch } });
};

const pane = (over: Parameters<typeof newPane>[0] = {}) => newPane({ ghostTabs: [], ...over });

// --- 1. Every editor, with every piece of chrome it can draw ---------------
for (const ed of EDITOR_STYLES) {
  add(`editor-${ed.id}-bare`, { editor: ed.id, tabs: false, lineNumbers: false, indentGuides: false });
  add(`editor-${ed.id}-full`, {
    editor: ed.id,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    minimap: true,
    langBadge: true,
  });
  add(`editor-${ed.id}-full-split`, {
    editor: ed.id,
    split: "row",
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    minimap: true,
    panes: [pane({ title: "a.ts" }), pane({ title: "b.ts", code: SHORT })],
  });
  add(`editor-${ed.id}-long-line`, {
    editor: ed.id,
    minimap: true,
    statusBar: true,
    sidebar: true,
    panes: [pane({ title: "selector.ts", code: LONG })],
  });
}

// --- 2. Chrome toggles, one at a time and all together --------------------
const TOGGLES = [
  "tabs",
  "sidebar",
  "activityBar",
  "statusBar",
  "breadcrumbs",
  "minimap",
  "lineNumbers",
  "indentGuides",
  "inset",
  "langBadge",
] as const;
const ALL_OFF = Object.fromEntries(TOGGLES.map((k) => [k, false])) as Record<(typeof TOGGLES)[number], boolean>;
add("chrome-none", { ...ALL_OFF, frame: "none" });
for (const key of TOGGLES) add(`chrome-only-${key}`, { ...ALL_OFF, [key]: true });
add("chrome-all", Object.fromEntries(TOGGLES.map((k) => [k, true])) as Partial<Snippet>);
for (const frame of ["none", "mac", "win"] as const) add(`frame-${frame}`, { frame, title: "retry.ts — api" });
for (const frame of ["none", "mac", "win"] as const) {
  add(`frame-${frame}-no-tabs`, { frame, tabs: false, title: "a very long window title that should still fit" });
}

// --- 3. Every device, finish and tilt -------------------------------------
for (const device of DEVICES) {
  for (const tilt of TILTS) {
    add(`device-${device.id}-${tilt.id}`, {
      device: device.id,
      tilt: tilt.id,
      reflection: 0.22,
      statusBar: true,
      minimap: true,
      shadow: 3,
      padding: 72,
    });
  }
  add(`device-${device.id}-rotated`, { device: device.id, rotate: -14, shadow: 3, padding: 80 });
  add(`device-${device.id}-tiny`, { device: device.id, panes: [pane({ code: SHORT })], fontSize: 10, padding: 8 });
  add(`device-${device.id}-huge`, {
    device: device.id,
    panes: [pane({ code: DEEP })],
    fontSize: 24,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    minimap: true,
  });
}
for (const phone of ["phone", "phone-wide"] as const) {
  for (const tilt of ["flat", "left", "desk"] as const) {
    add(`${phone}-${tilt}`, { device: phone, tilt, shadow: 3, padding: 72, light: 0.5 });
  }
  add(`${phone}-long`, {
    device: phone,
    padding: 64,
    panes: [pane({ title: "selector.ts", code: LONG })],
  });
  add(`${phone}-ground`, { device: phone, reflection: 0.6, padding: 72 });
  add(`${phone}-tiny`, { device: phone, panes: [pane({ code: SHORT })], padding: 40 });
}

for (const shell of SHELL_ORDER) {
  add(`shell-${shell}`, { device: "laptop", shell, reflection: 0.25, statusBar: true, padding: 64, shadow: 3 });
  add(`shell-${shell}-browser`, { device: "browser", shell, url: "codeshots.app/studio/a/very/long/path?with=query" });
}

// --- 4. Splits, pane counts and pane kinds -------------------------------
for (const split of ["row", "column"] as const) {
  for (const count of [2, 3, 4]) {
    add(`split-${split}-${count}`, {
      split,
      statusBar: true,
      minimap: true,
      panes: Array.from({ length: count }, (_, i) =>
        pane({ title: `pane${i + 1}.ts`, code: i % 2 ? SHORT : DEFAULT_SNIPPET.panes[0].code }),
      ),
    });
  }
  add(`split-${split}-captions`, {
    split,
    panes: [
      pane({ title: "before.ts", caption: "Before", code: SHORT, marks: { 1: "remove" } }),
      pane({ title: "after.ts", caption: "After — and a caption long enough to need the whole width", code: SHORT, marks: { 1: "add" } }),
    ],
  });
  add(`split-${split}-uneven`, {
    split,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    panes: [pane({ title: "long.ts", code: LONG }), pane({ title: "short.ts", code: SHORT })],
  });
  add(`split-${split}-terminal`, {
    split,
    statusBar: true,
    panes: [pane({ title: "main.go", lang: "go" }), pane({ kind: "terminal", lang: "shellsession", title: "zsh", code: TERMINAL })],
  });
}

// --- 5. Type: size, line height, tab size, wrapping, every font ----------
for (const fontSize of [9, 10, 12, 14, 18, 24, 32]) {
  add(`size-${fontSize}`, { fontSize, statusBar: true, minimap: true, sidebar: true, activityBar: true, breadcrumbs: true });
}
for (const lineHeight of [1.1, 1.4, 1.6, 2.2]) add(`leading-${lineHeight}`, { lineHeight, lineNumbers: true });
for (const tabSize of [2, 4, 8]) {
  add(`tabsize-${tabSize}`, { tabSize, panes: [pane({ lang: "go", title: "main.go", code: "func main() {\n\tif err != nil {\n\t\treturn err\n\t}\n}" })] });
}
for (const f of MONO_FONTS) add(`font-${f.id}`, { font: f.id, statusBar: true, minimap: true });
add("ligatures-off", { ligatures: false, panes: [pane({ code: "const f = (a) => a !== b && a >= c;" })] });
for (const wrapAt of [0, 40, 80]) {
  add(`wrap-${wrapAt}`, { minimap: true, lineNumbers: true, panes: [pane({ title: "selector.ts", code: LONG, wrapAt })] });
}
add("start-line-900", { lineNumbers: true, panes: [pane({ startLine: 900, code: DEEP })] });
add("wide-glyphs", { panes: [pane({ code: WIDE_GLYPHS })], minimap: true, lineNumbers: true });
add("one-char", { panes: [pane({ code: "x" })] });
add("empty-code", { panes: [pane({ code: "" })] });
add("blank-lines", { panes: [pane({ code: "\n\n\nconst a = 1;\n\n\n" })], lineNumbers: true });

// --- 6. Canvas: shapes, padding, radius, shadow, signature --------------
for (const shape of ["auto", "16:9", "4:3", "1:1", "1.91:1", "3:4"] as const) {
  add(`shape-${shape}`, { shape, padding: 56, shadow: 2 });
  add(`shape-${shape}-deep`, { shape, panes: [pane({ code: DEEP })], fontSize: 12 });
  add(`shape-${shape}-wide`, { shape, panes: [pane({ code: LONG })], fontSize: 12 });
}
for (const padding of [0, 8, 56, 140, 240]) add(`padding-${padding}`, { padding, shadow: 3 });
for (const radius of [0, 6, 12, 24, 40]) add(`radius-${radius}`, { radius, inset: true });
for (const shadow of [0, 1, 2, 3] as const) add(`shadow-${shadow}`, { shadow, padding: 24 });
for (const reflection of [0, 0.3, 0.6, 1]) add(`reflection-${reflection}`, { reflection, device: "laptop", padding: 64 });
add("signature", { signature: "@a-fairly-long-handle", padding: 72 });
add("signature-no-padding", { signature: "@handle", padding: 0 });
add("credit-and-signature", { signature: "@a-fairly-long-handle", credit: true, padding: 30 });
add("credit-tight-padding", { credit: true, padding: 26 });
add("credit-big-type", { credit: true, fontSize: 28, padding: 40 });
add("rotate-max", { rotate: 20, shadow: 3, padding: 90 });
add("rotate-min", { rotate: -20, shadow: 3, padding: 90 });

// --- 6b. Light, grain and vignette -------------------------------------
for (const light of [0, 0.4, 0.8, 1]) add(`light-${light}`, { light, padding: 72 });
for (const angle of [0, 90, 180, 270]) add(`light-from-${angle}`, { light: 0.8, lightAngle: angle, padding: 72 });
for (const grain of [0, 0.5, 1]) add(`grain-${grain}`, { grain, padding: 56 });
for (const vignette of [0, 0.5, 1]) add(`vignette-${vignette}`, { vignette, padding: 56 });
add("light-everything", { light: 0.9, lightAngle: 320, grain: 0.6, vignette: 0.5, padding: 80, shadow: 3 });
add("light-on-transparent", { light: 0.8, grain: 0.8, background: "none", padding: 40 });
for (const glass of [0, 0.3, 0.6, 0.75]) add(`glass-${glass}`, { glass, background: "ribbon-dusk", padding: 56 });
add("glass-and-light", { glass: 0.5, light: 0.8, background: "bloom-violet", padding: 64 });
for (const r of [0.3, 0.7, 1]) add(`ground-${r}`, { reflection: r, padding: 64, background: "graphite" });
add("ground-laptop", { reflection: 0.8, device: "laptop", padding: 72, light: 0.6 });

add("light-on-laptop", { light: 0.8, vignette: 0.4, device: "laptop", reflection: 0.3, padding: 72 });

// --- 7. Backgrounds, one per group, plus the extremes -------------------
const seen = new Set<string>();
for (const bg of BACKGROUNDS) {
  if (seen.has(bg.group)) continue;
  seen.add(bg.group);
  add(`bg-${bg.id}`, { background: bg.id, padding: 64, shadow: 2 });
}
add("bg-transparent", { background: "none", padding: 40 });
add("bg-transparent-no-padding", { background: "none", padding: 0 });

// --- 8. Light and dark themes, and marks -------------------------------
for (const theme of ["vitesse-dark", "github-light-default", "vitesse-light", "min-light", "dracula", "synthwave-84"]) {
  add(`theme-${theme}`, { theme, sidebar: true, activityBar: true, statusBar: true, breadcrumbs: true, minimap: true });
}
add("marks-every-kind", {
  lineNumbers: true,
  panes: [pane({ marks: { 1: "add", 2: "remove", 3: "warn", 5: "focus" } })],
});
add("marks-all-focus", { panes: [pane({ marks: { 1: "focus", 2: "focus", 3: "focus" } })] });

// --- 9. The worst case: everything at once -----------------------------
add("everything", {
  split: "row",
  editor: "jetbrains",
  sidebar: true,
  activityBar: true,
  statusBar: true,
  breadcrumbs: true,
  minimap: true,
  langBadge: true,
  device: "laptop",
  shell: "black",
  tilt: "desk",
  rotate: -8,
  reflection: 0.3,
  shadow: 3,
  padding: 96,
  shape: "16:9",
  signature: "@handle",
  background: "ribbon-night",
  panes: [pane({ title: "selector.ts", code: LONG, caption: "Before" }), pane({ title: "deep.ts", code: DEEP, caption: "After" })],
});

const chosen = only ? cases.filter((c) => c.name.includes(only)) : cases;
console.log(`${chosen.length} permutations\n`);

// --- Render ---------------------------------------------------------------
type Rendered = { name: string; width: number; height: number; metrics: Metrics; snippet: Snippet };
const rendered: Rendered[] = [];
const markupProblems: string[] = [];

for (const c of chosen) {
  let out: Awaited<ReturnType<typeof renderSvg>>;
  try {
    out = await renderSvg(await compose(c.snippet), { embedFonts: false, uid: "cs" });
  } catch (e) {
    markupProblems.push(`${c.name}: threw — ${(e as Error).message.slice(0, 160)}`);
    continue;
  }

  const bad = out.svg.match(/="[^"]*(NaN|Infinity|undefined|null)[^"]*"/g);
  if (bad) markupProblems.push(`${c.name}: ${[...new Set(bad)].slice(0, 3).join(" ")}`);
  if (!Number.isFinite(out.width) || !Number.isFinite(out.height) || out.width < 1 || out.height < 1) {
    markupProblems.push(`${c.name}: canvas ${out.width}x${out.height}`);
  }

  // The reflection has to finish inside the picture. A fade cut off by the
  // canvas edge leaves a hard line, which is the one thing it must not have.
  if (c.snippet.reflection > 0) {
    const depth = reflectionDepth(out.metrics.shellH, c.snippet.reflection);
    const bottom = out.metrics.shellY + out.metrics.shellH + depth;
    if (bottom > out.height + 1) {
      markupProblems.push(
        `${c.name}: reflection reaches ${bottom.toFixed(0)} of a ${out.height} canvas`,
      );
    }
  }

  writeFileSync(`${OUT}/${c.name}.svg`, out.svg);
  rendered.push({ name: c.name, width: out.width, height: out.height, metrics: out.metrics, snippet: c.snippet });
}

// --- Measure in a real browser ------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
// tsx compiles with esbuild's keep-names, which references a `__name` helper
// inside every function it emits — including the ones handed to `evaluate`.
await page.addInitScript(() => {
  (globalThis as unknown as { __name: unknown }).__name = (fn: unknown) => fn;
});
await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: "#probe{position:fixed;left:0;top:0;opacity:0;pointer-events:none}" });
await page.evaluate(() => {
  const d = document.createElement("div");
  d.id = "probe";
  document.body.appendChild(d);
});

type Finding = { name: string; what: string; detail: string };
const findings: Finding[] = [];

for (const r of rendered) {
  const svg = (await import("node:fs")).readFileSync(`${OUT}/${r.name}.svg`, "utf8");
  const result = await page.evaluate(
    ({ svg, metrics, width, height }) => {
      const probe = document.getElementById("probe")!;
      probe.innerHTML = svg;
      const root = probe.querySelector("svg") as SVGSVGElement;
      // Measure in the SVG's own user space, which is what the layout works in.
      root.setAttribute("width", String(width));
      root.setAttribute("height", String(height));
      const out: Array<{ what: string; detail: string }> = [];
      const TOL = 1.5;

      // Rects that cannot draw.
      for (const el of Array.from(root.querySelectorAll("rect"))) {
        const w = Number(el.getAttribute("width") ?? "0");
        const h = Number(el.getAttribute("height") ?? "0");
        if (w < 0 || h < 0) {
          out.push({ what: "negative rect", detail: `${w.toFixed(1)}x${h.toFixed(1)} fill=${el.getAttribute("fill")}` });
          break;
        }
      }

      // Points in user space -> the root's own box.
      const pt = (x: number, y: number, el: SVGGraphicsElement) => {
        const m = el.getCTM();
        if (!m) return { x, y };
        return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
      };
      const corners = (el: SVGGraphicsElement) => {
        const b = el.getBBox();
        return [
          pt(b.x, b.y, el),
          pt(b.x + b.width, b.y, el),
          pt(b.x, b.y + b.height, el),
          pt(b.x + b.width, b.y + b.height, el),
        ];
      };

      // The shell must sit inside the canvas, tilt and rotation included.
      //
      // The thing to measure is the `<use>` that draws the shell, not the
      // stage group around it: the reflection beside it is masked, and
      // `getBBox` reports a masked group's full geometry rather than the part
      // that is actually painted, so measuring the group would flag every
      // reflection as an overflow. The reflection's own band is checked
      // against the canvas in Node, where the number comes from.
      const shellUse = root.querySelector(":scope > g[transform] use") as SVGGraphicsElement | null;
      if (shellUse) {
        const cs = corners(shellUse);
        const minX = Math.min(...cs.map((c) => c.x));
        const minY = Math.min(...cs.map((c) => c.y));
        const maxX = Math.max(...cs.map((c) => c.x));
        const maxY = Math.max(...cs.map((c) => c.y));
        if (minX < -TOL || minY < -TOL || maxX > width + TOL || maxY > height + TOL) {
          out.push({
            what: "shell leaves the canvas",
            detail: `x ${minX.toFixed(0)}..${maxX.toFixed(0)} of ${width}, y ${minY.toFixed(0)}..${maxY.toFixed(0)} of ${height}`,
          });
        }
      }

      // Code lines must sit inside their pane, clear of the minimap.
      const codeLines = Array.from(root.querySelectorAll("text")).filter(
        (t) => t.getAttribute("xml:space") === "preserve",
      ) as SVGTextElement[];
      let worst: { over: number; detail: string } | null = null;
      for (const t of codeLines) {
        const b = t.getBBox();
        // A row split puts every pane at the same y, so the pane a line
        // belongs to is found by where the line starts, not only by its row.
        const mid = b.y + b.height / 2;
        const startX = b.x;
        const g = metrics.groups.find(
          (g) =>
            mid >= g.box.y - 2 &&
            mid <= g.box.y + g.box.h + 2 &&
            startX >= g.box.x - 2 &&
            startX <= g.box.x + g.box.w + 2,
        );
        if (!g) continue;
        const limit = g.box.x + g.box.w - g.minimapW;
        const over = b.x + b.width - limit;
        if (over > TOL && (!worst || over > worst.over)) {
          worst = {
            over,
            detail: `${over.toFixed(0)}px past ${limit.toFixed(0)} in ${g.pane?.title ?? "pane"} (${t.textContent?.slice(0, 32)})`,
          };
        }
        if (b.y < g.box.y - TOL) out.push({ what: "code above its pane", detail: `${(g.box.y - b.y).toFixed(0)}px` });
      }
      if (worst) out.push({ what: "code runs past its pane", detail: worst.detail });

      // Chrome labels must stay inside the window and off each other.
      //
      // Both failures were found by looking at a picture rather than by any
      // assertion: a caption centred under a narrow pane spilled out over the
      // canvas, and a status bar in a narrow window printed its two groups on
      // top of each other. Neither is visible in a measurement of the canvas,
      // so they are measured here directly.
      // Only what is drawn inside the window. The signature is a mark on the
      // canvas beside the window, so it is measured against the canvas below.
      const windowDef = root.querySelector("defs > g[id]");
      type Mark = { text: string; x: number; y: number; w: number; h: number };
      const labels: Mark[] = (Array.from(root.querySelectorAll("text")) as SVGTextElement[])
        .filter(
          (t) =>
            t.getAttribute("xml:space") !== "preserve" &&
            (t.textContent ?? "").trim() &&
            windowDef?.contains(t),
        )
        .map((t) => {
          const b = t.getBBox();
          // getBBox already accounts for the anchor, so the box is the box.
          return { text: (t.textContent ?? "").trim(), x: b.x, y: b.y, w: b.width, h: b.height };
        });

      /*
       * Icons count too.
       *
       * The overlap check started out looking only at text, and the next
       * thing a person spotted by eye was two icons drawn through each other
       * in a panel header. An icon is a stroked group with its own transform,
       * so its box comes from the group rather than from a glyph box — but
       * once measured it collides exactly the same way a label does.
       */
      for (const g of Array.from(root.querySelectorAll("g[transform][stroke]")) as SVGGraphicsElement[]) {
        if (!windowDef?.contains(g) || g.querySelector("g")) continue;
        const b = g.getBBox();
        // The element's OWN transform, not its CTM. The window lives inside
        // <defs> and is painted with <use>, so a CTM walks a chain that has
        // nothing to do with where the icon sits in the window — which had
        // this reporting icons hundreds of pixels outside a window they were
        // comfortably inside.
        const t = g.transform.baseVal.consolidate()?.matrix;
        if (!t || b.width <= 0 || b.height <= 0) continue;
        labels.push({
          text: "icon",
          x: t.a * b.x + t.c * b.y + t.e,
          y: t.b * b.x + t.d * b.y + t.f,
          w: b.width * t.a,
          h: b.height * t.d,
        });
      }

      for (const l of labels) {
        if (l.x < -TOL || l.x + l.w > metrics.windowW + TOL) {
          out.push({
            what: "chrome label leaves the window",
            detail: `"${l.text.slice(0, 30)}" spans ${l.x.toFixed(0)}..${(l.x + l.w).toFixed(0)} of ${metrics.windowW}`,
          });
          break;
        }
      }

      outer: for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          const a = labels[i];
          const b = labels[j];
          // Same row, and genuinely overlapping rather than merely touching.
          const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          // Two icons sitting side by side in a row touch at their boxes'
          // edges far more readily than two words do, so they need to be
          // genuinely driven through each other to count.
          const both = a.text === "icon" && b.text === "icon";
          if (overlapY > Math.min(a.h, b.h) * 0.5 && overlapX > (both ? 3.5 : 1.5)) {
            out.push({
              what: "chrome labels overlap",
              detail: `"${a.text.slice(0, 20)}" over "${b.text.slice(0, 20)}" by ${overlapX.toFixed(0)}px`,
            });
            break outer;
          }
        }
      }

      // The Codeshots mark sits on the bare canvas in the opposite corner to
      // the signature, so it has the same bound and the same way of failing.
      const mark = root.querySelector(':scope > g[data-cs="credit"]') as SVGGElement | null;
      if (mark) {
        const b = mark.getBBox();
        if (b.x < -TOL || b.x + b.width > width + TOL || b.y < -TOL || b.y + b.height > height + TOL) {
          out.push({
            what: "the Codeshots mark leaves the canvas",
            detail: `${b.x.toFixed(0)}..${(b.x + b.width).toFixed(0)} x ${b.y.toFixed(0)}..${(b.y + b.height).toFixed(0)} of ${width}x${height}`,
          });
        }
      }

      // The signature sits on the canvas, so the canvas is what bounds it.
      for (const t of Array.from(root.querySelectorAll(":scope > text")) as SVGTextElement[]) {
        const b = t.getBBox();
        if (b.x < -TOL || b.x + b.width > width + TOL || b.y < -TOL || b.y + b.height > height + TOL) {
          out.push({
            what: "signature leaves the canvas",
            detail: `"${(t.textContent ?? "").slice(0, 24)}" at ${b.x.toFixed(0)}..${(b.x + b.width).toFixed(0)} of ${width}`,
          });
        }
      }

      probe.innerHTML = "";
      return out;
    },
    { svg, metrics: r.metrics as unknown as Metrics, width: r.width, height: r.height },
  );

  for (const f of result) findings.push({ name: r.name, ...f });
}

await browser.close();

// --- Report --------------------------------------------------------------
console.log(`rendered ${rendered.length} / ${chosen.length}`);
if (markupProblems.length) {
  console.log(`\n${markupProblems.length} markup problem(s):`);
  for (const p of markupProblems) console.log(`  ${p}`);
}

const byWhat = new Map<string, Finding[]>();
for (const f of findings) {
  const list = byWhat.get(f.what) ?? [];
  list.push(f);
  byWhat.set(f.what, list);
}

if (byWhat.size === 0) {
  console.log("\nevery permutation sits inside its frame.");
} else {
  for (const [what, list] of [...byWhat].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${what} — ${list.length} case(s)`);
    for (const f of list.slice(0, 8)) console.log(`  ${f.name.padEnd(28)} ${f.detail}`);
    if (list.length > 8) console.log(`  … and ${list.length - 8} more`);
  }
}

console.log(`\nSVGs in ${OUT}/`);
process.exit(markupProblems.length || findings.length ? 1 : 0);
