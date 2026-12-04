import { backgroundSvg, background as getBackground } from "../backgrounds";
import { monoFont } from "../fonts";
import {
  LAPTOP_BASE,
  LAPTOP_NOTCH,
  SHELLS,
  type ShellColors,
  TILT_BY_ID,
  device as deviceSpecFor,
  standFor,
  tiltTransform,
} from "../frames";
import { ACTIVITY_ICONS, CHEVRON, IMAGE_MARK, STATUS_ICONS, type FileMark, iconFor } from "../icons";
import { indentStyleOf, languageLabel, promptFor } from "../languages";
import type { ChromePalette } from "../themes";
import { glassify, luminance, mix } from "../themes";
import { type StatusContext, editorStyle, modeSegments } from "../editors";
import { fitRect, shapesFor } from "../annotate";
import { type LineMark, type Pane, type Shot, type Snippet, isShotOnly } from "../snippet";
import {
  type GroupBox,
  type Metrics,
  type PaneLines,
  type Box,
  type RenderLine,
  SHADOW_EXTENT,
  codePadX,
  measure,
  reflectionDepth,
  columnsOf,
  cursorColumn,
  cursorRow,
} from "./layout";

/** A disclosure arrow, for the widgets in a JetBrains window header. */
const CHEVRON_DOWN = "M6 9l6 6 6-6";

/**
 * The renderer. One function, one output: an SVG document.
 *
 * Every other artefact comes from this — the editor preview, a PNG, the embed,
 * the OG card — so there is exactly one place where a snippet turns into
 * pixels, and no second code path to drift out of agreement with it.
 *
 * Code is drawn as real `<text>`, so an export is a vector: it stays sharp at
 * any size, the words inside it are selectable and searchable, and it opens in
 * Figma or Illustrator as editable type rather than as a flat bitmap. Tools
 * that screenshot a DOM node cannot offer that.
 *
 * The chrome is drawn from the theme's own UI palette rather than from a fixed
 * grey, which is what makes a snippet read as a capture of a real editor: the
 * sidebar, the tab strip, the gutter and the status bar are the colours that
 * theme actually uses in VS Code.
 */

export type SvgOptions = {
  /** Inline the woff2 faces as base64. Required for a portable file or a PNG. */
  embedFonts: boolean;
  loadFont?: (url: string) => Promise<string>;
  scale?: number;
  /** Leave the canvas out, for a transparent export. */
  transparent?: boolean;
  /** An id prefix, so several documents can be inlined in one page. */
  uid?: string;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const n = (v: number) => String(Math.round(v * 100) / 100);

const MARK_STYLE: Record<LineMark, { fill: string; opacity: number; sign?: string; signColor: string }> = {
  focus: { fill: "#ffffff", opacity: 0.075, signColor: "#ffffff" },
  add: { fill: "#2ea043", opacity: 0.17, sign: "+", signColor: "#3fb950" },
  remove: { fill: "#f85149", opacity: 0.15, sign: "−", signColor: "#f85149" },
  warn: { fill: "#d29922", opacity: 0.16, sign: "!", signColor: "#e3b341" },
};


/** Strip a theme's alpha suffix; SVG `fill` wants six digits. */
function solid(color: string): { fill: string; opacity?: number } {
  const m = color.trim().match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i);
  if (!m) return { fill: color };
  return { fill: `#${m[1]}`, opacity: parseInt(m[2], 16) / 255 };
}

/**
 * How wide a UI label will be, in px.
 *
 * The interface face is proportional, so this is an estimate — but every
 * caller needs the same estimate, and the constants were drifting between
 * 0.42 and 0.48 per character depending on which row was being drawn. One
 * number, slightly generous, is worth more than five precise-looking ones
 * that disagree: the cost of over-estimating is a little extra air, and the
 * cost of under-estimating is two labels printed on top of each other.
 */
function uiWidth(text: string, size: number): number {
  return text.length * size * 0.58;
}

/**
 * The label, cut to fit the width it is given.
 *
 * Returns an empty string when there is not even room for an ellipsis, which
 * is the honest answer: better to draw nothing than a lone "…" that explains
 * nothing and still collides with its neighbour.
 */
function fitText(text: string, size: number, max: number): string {
  if (max <= 0) return "";
  if (uiWidth(text, size) <= max) return text;
  const room = Math.floor(max / (size * 0.58)) - 1;
  if (room < 1) return "";
  return `${text.slice(0, room).trimEnd()}…`;
}

/** What the right-hand status group needs, labels plus the gaps between. */
function rightGroupWidth(labels: string[], size: number, fs: number): number {
  return labels.reduce((total, label) => total + uiWidth(label, size) + fs * 1.1, 0);
}

/**
 * The boxes, arrows, text and highlights somebody drew on a picture.
 *
 * Placed through the same transform as the image itself, worked out as
 * numbers rather than left to SVG, because the marks are stored as fractions
 * of the picture and the picture is drawn into a box it may not be the shape
 * of. Putting them through anything else would leave an arrow pointing a
 * little to the left of what it was aimed at, and the error would grow with
 * the mismatch.
 *
 * Clipped to the pane, so a mark on a picture that spills past its pane is cut
 * off where the picture is.
 */
function marks(shot: Shot, box: Box, snippet: Snippet): string {
  if (!shot.marks?.length) return "";

  // The same transform the image itself goes through, worked out as numbers:
  // the marks are fractions of the picture, and the picture is drawn into a
  // box it is probably not the shape of.
  const area = fitRect(box, shot.w, shot.h, snippet.shotFit);

  return shot.marks
    .flatMap((mark) => shapesFor(mark, area))
    .map((shape) => {
      if (shape.kind === "text") {
        return uiText(shape.x, shape.y, shape.text, shape.size, shape.fill, ' font-weight="600"');
      }

      const opacity = shape.opacity !== undefined ? ` opacity="${n(shape.opacity)}"` : "";

      if (shape.kind === "rect") {
        return (
          `<rect x="${n(shape.x)}" y="${n(shape.y)}" width="${n(shape.w)}" height="${n(shape.h)}" rx="${n(shape.r)}"` +
          ` fill="${shape.fill ?? "none"}"` +
          (shape.stroke ? ` stroke="${shape.stroke}" stroke-width="${n(shape.width ?? 2)}"` : "") +
          `${opacity}/>`
        );
      }

      return (
        `<path d="${shape.d}" fill="${shape.fill ?? "none"}"` +
        (shape.stroke ? ` stroke="${shape.stroke}" stroke-width="${n(shape.width ?? 2)}"` : "") +
        (shape.round ? ' stroke-linecap="round" stroke-linejoin="round"' : "") +
        `${opacity}/>`
      );
    })
    .join("");
}

/** A UI label, set in the interface face rather than the code face. */
function uiText(
  x: number,
  y: number,
  text: string,
  size: number,
  fill: string,
  extra = "",
): string {
  return `<text x="${n(x)}" y="${n(y)}" font-family="var(--cs-ui)" font-size="${n(size)}" fill="${fill}"${extra}>${esc(
    text,
  )}</text>`;
}

/**
 * A file-type mark at `size` px square.
 *
 * A real icon is scaled from its own viewBox and keeps its own fills; a
 * fallback is a rounded tile with one or two letters on it. Both are square
 * and share a baseline, so a tab strip does not jump when one language has an
 * icon and the next does not.
 */
function markGlyph(mark: FileMark, x: number, y: number, size: number, dim = false): string {
  const op = dim ? ' opacity="0.65"' : "";

  if (mark.kind === "icon") {
    const vb = mark.icon.viewBox.split(/[\s,]+/).map(Number);
    const [vx, vy, vw, vh] = vb.length === 4 ? vb : [0, 0, 128, 128];
    const scale = size / Math.max(vw, vh);
    // Centre a non-square icon inside its square slot.
    const ox = (size - vw * scale) / 2;
    const oy = (size - vh * scale) / 2;
    const paths = mark.icon.paths
      .map(
        (pth) =>
          `<path d="${pth.d}" fill="${pth.fill ?? mark.icon.color}"${
            pth.opacity !== undefined ? ` opacity="${n(pth.opacity)}"` : ""
          }/>`,
      )
      .join("");
    return `<g transform="translate(${n(x + ox)} ${n(y + oy)}) scale(${n(scale)}) translate(${n(-vx)} ${n(
      -vy,
    )})"${op}>${paths}</g>`;
  }

  return (
    `<g${op}><rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="${n(size * 0.26)}" fill="${
      mark.fill
    }"/>` +
    uiText(x + size / 2, y + size * 0.72, mark.text, size * 0.6, mark.ink, ' text-anchor="middle" font-weight="700"') +
    `</g>`
  );
}

/** An icon from the 24-unit grid, scaled and placed. */
function glyph(path: string, x: number, y: number, size: number, stroke: string, opacity = 1, width = 1.6): string {
  const s = size / 24;
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})" fill="none" stroke="${stroke}" stroke-opacity="${n(
    opacity,
  )}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></g>`;
}

// ---------------------------------------------------------------------------
// Title bar and OS controls
// ---------------------------------------------------------------------------

function titleBar(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.titleBarH === 0) return "";

  const out: string[] = [];
  const h = m.titleBarH;
  const cy = h / 2;
  const fs = snippet.fontSize;

  out.push(`<rect width="${n(m.windowW)}" height="${n(h)}" fill="${p.titleBarBg}"/>`);

  if (snippet.frame === "mac") {
    const r = Math.max(5, fs * 0.4);
    const x0 = Math.max(14, fs * 1.25) + r;
    const gap = r * 3.1;
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
      out.push(`<circle cx="${n(x0 + i * gap)}" cy="${n(cy)}" r="${n(r)}" fill="${c}"/>`);
      // The thin darker rim real traffic lights have; without it they read flat.
      out.push(
        `<circle cx="${n(x0 + i * gap)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke="#000000" stroke-opacity="0.16" stroke-width="0.6"/>`,
      );
    });
  }

  if (snippet.frame === "win") {
    const s = fs * 0.64;
    const right = m.windowW - Math.max(14, fs * 1.1);
    const gap = s * 2.9;
    out.push(
      `<g stroke="${p.titleBarFg}" stroke-opacity="0.75" stroke-width="${n(Math.max(1, fs * 0.07))}" fill="none" stroke-linecap="round">`,
      `<path d="M ${n(right - gap * 2 - s)} ${n(cy)} H ${n(right - gap * 2)}"/>`,
      `<rect x="${n(right - gap - s)}" y="${n(cy - s / 2)}" width="${n(s)}" height="${n(s)}"/>`,
      `<path d="M ${n(right - s)} ${n(cy - s / 2)} l ${n(s)} ${n(s)} M ${n(right)} ${n(cy - s / 2)} l ${n(-s)} ${n(s)}"/>`,
      `</g>`,
    );
  }

  const style = editorStyle(snippet.editor);
  const active = snippet.panes[0];

  // Xcode's title bar is a toolbar: a run and stop pair on the left, then the
  // scheme, then a wide activity view in the middle. Nothing like the plain
  // "file — folder" every other editor writes there.
  if (style.titleBar === "scheme" && !snippet.title.trim()) {
    const bx = Math.max(14, fs * 1.25) + fs * 4.6;
    out.push(
      // Run and stop.
      `<path d="M ${n(bx)} ${n(cy - fs * 0.5)} l ${n(fs * 0.85)} ${n(fs * 0.5)} l ${n(-fs * 0.85)} ${n(
        fs * 0.5,
      )} Z" fill="${p.titleBarFg}" fill-opacity="0.75"/>`,
      `<rect x="${n(bx + fs * 1.8)}" y="${n(cy - fs * 0.42)}" width="${n(fs * 0.84)}" height="${n(
        fs * 0.84,
      )}" rx="${n(fs * 0.14)}" fill="${p.titleBarFg}" fill-opacity="0.35"/>`,
      // The scheme chip.
      `<rect x="${n(bx + fs * 3.4)}" y="${n(cy - fs * 0.72)}" width="${n(fs * 9)}" height="${n(
        fs * 1.44,
      )}" rx="${n(fs * 0.32)}" fill="${p.editorFg}" fill-opacity="0.07"/>`,
      uiText(bx + fs * 3.9, cy + fs * 0.3, `${snippet.folder} › My Mac`, fs * 0.76, p.titleBarFg, ' opacity="0.8"'),
      // The activity view, ranged right of centre.
      `<rect x="${n(m.windowW * 0.42)}" y="${n(cy - fs * 0.85)}" width="${n(m.windowW * 0.34)}" height="${n(
        fs * 1.7,
      )}" rx="${n(fs * 0.28)}" fill="${p.editorFg}" fill-opacity="0.05"/>`,
      uiText(m.windowW * 0.59, cy + fs * 0.3, "Build Succeeded", fs * 0.76, p.titleBarFg, ' text-anchor="middle" opacity="0.6"'),
    );
    return out.join("");
  }

  /*
   * JetBrains' window header is a toolbar, and it is the single most
   * recognisable thing about the IDE: the project name on the left, then the
   * branch and the run controls on the right. Its own documentation lists
   * them in that order — project widget, VCS widget, run widget — and notes
   * that the VCS widget "has replaced the branch widget previously located in
   * the status bar".
   *
   * Without it this editor was a centred "retry.ts — api", which is what
   * every other editor writes there, and the two were telling each other
   * apart on a tab radius.
   */
  if (style.titleBar === "toolbar" && !snippet.title.trim()) {
    const leftX = snippet.frame === "mac" ? Math.max(14, fs * 1.25) + fs * 4.6 : Math.max(14, fs * 1.1);
    const text = cy + fs * 0.3;
    const chipH = fs * 1.5;

    // The project widget.
    const project = snippet.folder.trim() || (active?.title ?? "project");
    const projectW = uiWidth(project, fs * 0.82) + fs * 2.1;
    out.push(
      `<rect x="${n(leftX)}" y="${n(cy - chipH / 2)}" width="${n(projectW)}" height="${n(chipH)}" rx="${n(
        fs * 0.3,
      )}" fill="${p.editorFg}" fill-opacity="0.07"/>`,
      uiText(leftX + fs * 0.6, text, project, fs * 0.82, p.titleBarFg, ' opacity="0.9"'),
      glyph(CHEVRON_DOWN, leftX + projectW - fs * 1.15, cy - fs * 0.3, fs * 0.6, p.titleBarFg, 0.6, 2.4),
    );

    // The run widget, hard right: a play triangle and a stop square.
    let rx = m.windowW - Math.max(14, fs * 1.1);
    const sq = fs * 0.72;
    out.push(
      `<rect x="${n(rx - sq)}" y="${n(cy - sq / 2)}" width="${n(sq)}" height="${n(sq)}" rx="${n(
        fs * 0.12,
      )}" fill="${p.titleBarFg}" fill-opacity="0.32"/>`,
    );
    rx -= sq + fs * 1.1;
    out.push(
      `<path d="M ${n(rx - fs * 0.78)} ${n(cy - fs * 0.46)} l ${n(fs * 0.78)} ${n(fs * 0.46)} l ${n(
        -fs * 0.78,
      )} ${n(fs * 0.46)} Z" fill="#3DAA6D" fill-opacity="0.9"/>`,
    );
    rx -= fs * 1.5;

    // The VCS widget, left of the run controls.
    if (snippet.branch.trim()) {
      const branchW = uiWidth(snippet.branch, fs * 0.8) + fs * 2.8;
      rx -= branchW;
      out.push(
        `<rect x="${n(rx)}" y="${n(cy - chipH / 2)}" width="${n(branchW)}" height="${n(chipH)}" rx="${n(
          fs * 0.3,
        )}" fill="${p.editorFg}" fill-opacity="0.07"/>`,
        glyph(STATUS_ICONS.branch, rx + fs * 0.55, cy - fs * 0.45, fs * 0.9, p.titleBarFg, 0.75, 1.9),
        uiText(rx + fs * 1.7, text, snippet.branch, fs * 0.8, p.titleBarFg, ' opacity="0.88"'),
      );
    }

    return out.join("");
  }

  /*
   * A screenshot has no open file, so it is not named after one.
   *
   * Left to the chain below, a pasted picture of somebody's dashboard came out
   * titled `retry.ts — api`, after a code pane that is not being drawn. The
   * title is theirs to set, and empty until they do.
   */
  // Zed names the project and the branch it is on, not the open file.
  const label = isShotOnly(snippet)
    ? snippet.title.trim()
    : snippet.title.trim() ||
    (style.titleBar === "project"
      ? `${snippet.folder}${snippet.branch ? `  ⎇ ${snippet.branch}` : ""}`
      : snippet.folder.trim()
        ? `${active?.title ?? ""} — ${snippet.folder}`
        : (active?.title ?? ""));

  // A laptop's notch hangs into the middle of the title bar, which is exactly
  // where a centred title would be. macOS moves its own menus around the
  // notch; here the title simply steps left of it.
  if (label) {
    const notched = snippet.device === "laptop";
    // Centred, so it grows both ways: half the window is the most it can take
    // before it reaches the traffic lights on one side and the edge on the
    // other.
    const shown = fitText(label, fs * 0.86, m.windowW * (notched ? 0.44 : 0.6));
    if (shown) {
      out.push(
        notched
          ? uiText(m.windowW * 0.27, cy + fs * 0.33, shown, fs * 0.86, p.titleBarFg, ' text-anchor="middle" opacity="0.85"')
          : uiText(m.windowW / 2, cy + fs * 0.33, shown, fs * 0.86, p.titleBarFg, ' text-anchor="middle" opacity="0.9"'),
      );
    }
  }

  return out.join("");
}

// ---------------------------------------------------------------------------
// Browser bar
// ---------------------------------------------------------------------------

function browserBar(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.browserBarH === 0) return "";

  const y = m.titleBarH;
  const h = m.browserBarH;
  const fs = snippet.fontSize;
  const cy = y + h / 2;
  const out: string[] = [];

  out.push(`<rect y="${n(y)}" width="${n(m.windowW)}" height="${n(h)}" fill="${p.tabsBg}"/>`);

  // Back, forward, reload.
  const icon = fs * 1.1;
  let x = Math.max(14, fs * 1.2);
  const arrows = [`M15 6l-6 6 6 6`, `M9 6l6 6-6 6`, STATUS_ICONS.sync];
  arrows.forEach((d, i) => {
    out.push(glyph(d, x, cy - icon / 2, icon, p.statusFg, i === 2 ? 0.5 : 0.62, 1.8));
    x += icon * 1.75;
  });

  // The address pill.
  const pillX = x + fs * 0.4;
  const pillW = Math.max(fs * 8, m.windowW - pillX - fs * 3.2);
  const pillH = Math.round(h * 0.6);
  // Mixed away from the bar rather than set to the editor surface: on a light
  // theme those are both near-white and the pill vanished.
  out.push(
    `<rect x="${n(pillX)}" y="${n(cy - pillH / 2)}" width="${n(pillW)}" height="${n(pillH)}" rx="${n(
      pillH / 2,
    )}" fill="${mix(p.tabsBg, p.dark ? "#000000" : "#4A4D55", p.dark ? 0.45 : 0.1)}"/>`,
  );
  // A padlock, because a bare URL in a pill reads as a search box.
  const lock = fs * 0.78;
  out.push(
    `<g transform="translate(${n(pillX + fs * 0.75)} ${n(cy - lock / 2)}) scale(${n(lock / 24)})" fill="none" stroke="${
      p.statusFg
    }" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round"><path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="9" rx="2"/></g>`,
  );
  out.push(
    uiText(pillX + fs * 2.1, cy + fs * 0.3, snippet.url || "localhost:3000", fs * 0.8, p.statusFg, ' opacity="0.85"'),
  );

  return out.join("");
}

// ---------------------------------------------------------------------------
// Activity bar and explorer
// ---------------------------------------------------------------------------

function activityBar(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.activityBarW === 0) return "";

  const y = m.titleBarH + m.browserBarH + m.navBarH;
  const h = m.windowH - y - m.statusBarH;
  const fs = snippet.fontSize;
  const size = Math.max(17, fs * 1.45);
  const x = (m.activityBarW - size) / 2;
  const out: string[] = [`<rect y="${n(y)}" width="${n(m.activityBarW)}" height="${n(h)}" fill="${p.activityBarBg}"/>`];

  let iy = y + fs * 1.1;
  ACTIVITY_ICONS.forEach((d, i) => {
    if (iy + size > y + h - fs) return;
    const active = i === 0;
    out.push(glyph(d, x, iy, size, p.activityBarFg, active ? 0.95 : 0.42, 1.5));
    if (active) {
      out.push(
        `<rect x="0" y="${n(iy - fs * 0.5)}" width="2" height="${n(size + fs)}" fill="${p.activityBarFg}" fill-opacity="0.9"/>`,
      );
    }
    iy += size + fs * 1.5;
  });

  return out.join("");
}

/**
 * The left panel, drawn the way the chosen editor draws it.
 *
 * This is where editors differ most and where a lazy implementation gives
 * itself away: VS Code's capitalised EXPLORER label beside a JetBrains tab
 * strip, or Xcode with an activity rail it has never had. So the header, the
 * rail, the tree root and whether files carry icons all come from the style.
 */
function explorer(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.sidebarW === 0) return "";

  const style = editorStyle(snippet.editor);
  const x = m.activityBarW;
  const y = m.titleBarH + m.browserBarH + m.navBarH;
  const h = m.windowH - y - m.statusBarH;
  const fs = snippet.fontSize;
  const rowH = Math.round(fs * 2.05);

  const out: string[] = [
    `<rect x="${n(x)}" y="${n(y)}" width="${n(m.sidebarW)}" height="${n(h)}" fill="${p.sideBarBg}"/>`,
  ];

  let ry = y;

  // --- Header ---------------------------------------------------------------
  switch (style.panelHeader) {
    case "caps":
      out.push(
        uiText(x + fs * 1.1, ry + fs * 1.85, style.explorerTitle.toUpperCase(), fs * 0.68, p.sideBarFg, ' opacity="0.65" letter-spacing="0.08em"'),
      );
      ry += fs * 2.9;
      break;

    case "dropdown": {
      /*
       * `Project ▾` with the tool-window actions ranged right, as JetBrains.
       *
       * Both halves of this row used to be placed by guesswork. The chevron
       * sat at a per-character estimate of the title's width that ran about
       * ten per cent short, so it pressed against the final letter; and the
       * actions were laid in from the right edge with no idea where the title
       * ended, so on a narrow panel the first of them — the add button — was
       * drawn straight through the chevron.
       *
       * Now the title is measured, and the actions stop at its right edge:
       * the row drops buttons from its left end rather than overlapping, the
       * same way the status bar drops widgets.
       */
      const titleSize = fs * 0.8;
      const titleEnd = x + fs * 1.1 + uiWidth(style.explorerTitle, titleSize);
      out.push(
        uiText(x + fs * 1.1, ry + fs * 1.9, style.explorerTitle, titleSize, p.sideBarFg, ' font-weight="600"'),
        glyph(CHEVRON, titleEnd + fs * 0.35, ry + fs * 1.1, fs * 0.8, p.sideBarFg, 0.7, 2.4),
      );

      // Add, collapse, expand, more — least important first, so that is the
      // order they are dropped in.
      const actions = ["M12 5v14M5 12h14", "M12 6v12M8 10l4-4 4 4", "M7 8l5 5 5-5", "M12 5.5v.3M12 11.8v.3M12 18v.3"];
      const floor = titleEnd + fs * 1.6;
      let ax = x + m.sidebarW - fs * 1.4;
      for (const d of [...actions].reverse()) {
        if (ax - fs * 0.5 < floor) break;
        out.push(glyph(d, ax - fs * 0.5, ry + fs * 1.05, fs, p.sideBarFg, 0.5, 1.7));
        ax -= fs * 1.5;
      }
      ry += fs * 2.9;
      break;
    }

    case "iconrow": {
      // Xcode puts its navigator switcher across the top of the panel, not
      // down the side of the window.
      const size = fs * 1.15;
      const count = Math.min(7, Math.floor((m.sidebarW - fs) / (size * 1.75)));
      let ix = x + fs * 0.9;
      for (let i = 0; i < count; i++) {
        out.push(glyph(ACTIVITY_ICONS[i % ACTIVITY_ICONS.length], ix, ry + fs * 0.7, size, p.sideBarFg, i === 0 ? 0.95 : 0.4, 1.5));
        ix += size * 1.75;
      }
      out.push(
        `<path d="M ${n(x)} ${n(ry + fs * 2.5)} H ${n(x + m.sidebarW)}" stroke="${p.border}" stroke-width="1"/>`,
      );
      ry += fs * 3.1;
      break;
    }

    case "path":
      // Neo-tree names the directory it is rooted at, in italic.
      out.push(
        uiText(x + fs * 1.1, ry + fs * 1.9, style.explorerTitle, fs * 0.74, p.sideBarFg, ' opacity="0.7"'),
        `<text x="${n(x + fs * 1.1)}" y="${n(ry + fs * 3.3)}" font-family="var(--cs-ui)" font-size="${n(
          fs * 0.76,
        )}" font-style="italic" fill="${p.accent}" opacity="0.9">${esc(`~/${snippet.folder}`)}</text>`,
      );
      ry += fs * 4.2;
      break;

    case "plain":
      out.push(uiText(x + fs * 1.1, ry + fs * 1.9, snippet.folder, fs * 0.78, p.sideBarFg, ' opacity="0.85"'));
      ry += fs * 2.9;
      break;
  }

  // --- Root -----------------------------------------------------------------
  if (style.treeRoot !== "plain" || style.panelHeader !== "path") {
    const rootName =
      style.treeRoot === "caps" ? snippet.folder.toUpperCase() : snippet.folder;
    out.push(glyph(CHEVRON, x + fs * 0.55, ry + rowH / 2 - fs * 0.42, fs * 0.85, p.sideBarFg, 0.7, 2.4));
    out.push(
      uiText(x + fs * 1.65, ry + rowH / 2 + fs * 0.3, rootName, fs * 0.78, p.sideBarFg, ' font-weight="600" opacity="0.92"'),
    );
    if (style.treeRoot === "namepath") {
      out.push(
        uiText(
          x + fs * 1.85 + rootName.length * fs * 0.48,
          ry + rowH / 2 + fs * 0.3,
          `~/${snippet.folder}`,
          fs * 0.7,
          p.sideBarFg,
          ' opacity="0.45"',
        ),
      );
    }
    ry += rowH;
  }

  // --- Files ----------------------------------------------------------------
  const files: Array<{ name: string; lang: string; active: boolean; shot?: boolean }> = [];
  for (const pane of snippet.panes) {
    files.push({ name: pane.title, lang: pane.lang, active: true, shot: Boolean(pane.shot) });
    // The ghost tabs are other files in the project, not other views of this
    // pane, so they keep their language's mark whatever this pane holds.
    for (const t of pane.ghostTabs) files.push({ name: t, lang: pane.lang, active: false });
  }

  const indent = x + fs * 1.8;
  const bottom = y + h - (style.panelFilter ? fs * 2.6 : 0);

  for (const f of files) {
    if (ry + rowH > bottom) break;
    if (f.active) {
      out.push(
        `<rect x="${n(x)}" y="${n(ry)}" width="${n(m.sidebarW)}" height="${n(rowH)}" fill="${p.editorFg}" fill-opacity="0.07"/>`,
      );
    }
    let tx = indent;
    if (style.treeIcons) {
      const ms = fs * 1.05;
      out.push(markGlyph(f.shot ? IMAGE_MARK : iconFor(f.name, f.lang), tx, ry + (rowH - ms) / 2, ms, !f.active));
      tx += ms + fs * 0.55;
    }
    out.push(
      uiText(
        tx,
        ry + rowH / 2 + fs * 0.3,
        fitText(f.name, fs * 0.8, x + m.sidebarW - tx - fs * 0.8),
        fs * 0.8,
        p.sideBarFg,
        f.active ? ' opacity="1"' : ' opacity="0.72"',
      ),
    );
    ry += rowH;
  }

  // --- Filter field ---------------------------------------------------------
  if (style.panelFilter) {
    const fy = y + h - fs * 2.3;
    out.push(
      `<path d="M ${n(x)} ${n(fy - fs * 0.3)} H ${n(x + m.sidebarW)}" stroke="${p.border}" stroke-width="1"/>`,
      `<rect x="${n(x + fs * 0.7)}" y="${n(fy + fs * 0.15)}" width="${n(m.sidebarW - fs * 1.4)}" height="${n(
        fs * 1.45,
      )}" rx="${n(fs * 0.72)}" fill="${p.editorFg}" fill-opacity="0.07"/>`,
      uiText(x + fs * 1.4, fy + fs * 1.22, "Filter", fs * 0.72, p.sideBarFg, ' opacity="0.45"'),
    );
  }

  out.push(
    `<path d="M ${n(x + m.sidebarW)} ${n(y)} V ${n(y + h)}" stroke="${p.border}" stroke-width="1" stroke-opacity="0.9"/>`,
  );

  return out.join("");
}

/**
 * JetBrains' navigation bar: the path to the open file, always visible, just
 * under the window's own title bar. No other editor here has one.
 */
function navBar(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.navBarH === 0) return "";

  const fs = snippet.fontSize;
  const y = m.titleBarH + m.browserBarH;
  const cy = y + m.navBarH / 2 + fs * 0.28;
  const pane = snippet.panes[0];
  const out: string[] = [
    `<rect y="${n(y)}" width="${n(m.windowW)}" height="${n(m.navBarH)}" fill="${p.titleBarBg}"/>`,
    `<path d="M 0 ${n(y + m.navBarH - 0.5)} H ${n(m.windowW)}" stroke="${p.border}" stroke-width="1"/>`,
  ];

  let x = fs * 0.9;
  const crumbs = [snippet.folder, "src", pane?.title ?? ""].filter(Boolean);
  crumbs.forEach((c, i) => {
    if (i === crumbs.length - 1 && pane) {
      const ms = fs * 0.95;
      out.push(markGlyph(pane.shot ? IMAGE_MARK : iconFor(pane.title, pane.lang), x, cy - ms * 0.78, ms));
      x += ms + fs * 0.4;
    }
    out.push(uiText(x, cy, c, fs * 0.76, p.titleBarFg, ' opacity="0.85"'));
    x += c.length * fs * 0.46 + fs * 0.5;
    if (i < crumbs.length - 1) {
      out.push(glyph(CHEVRON, x, cy - fs * 0.58, fs * 0.74, p.titleBarFg, 0.45, 2.6));
      x += fs * 0.85;
    }
  });

  return out.join("");
}

// ---------------------------------------------------------------------------
// Tabs and breadcrumbs
// ---------------------------------------------------------------------------

function tabStrip(group: GroupBox, snippet: Snippet, p: ChromePalette): string {
  // A device with a safe area is a touch device, and a touch device does not
  // put a close cross on the name of the file you are looking at.
  const touch = Boolean(deviceSpecFor(snippet.device).safe);
  if (group.tabBarH === 0) return "";

  const style = editorStyle(snippet.editor);
  if (style.header !== "tabs") {
    // Xcode's header is a toolbar strip; the file name lives in the jump bar
    // below it, so nothing is drawn here but the surface.
    return `<rect x="${n(group.box.x)}" y="${n(group.box.y)}" width="${n(group.box.w)}" height="${n(
      group.tabBarH,
    )}" fill="${p.titleBarBg}"/>`;
  }
  const fs = snippet.fontSize;
  const { box } = group;
  const h = group.tabBarH;
  const out: string[] = [
    `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(h)}" fill="${p.tabsBg}"/>`,
  ];

  const tabs = [
    { name: group.pane.title, active: true },
    ...group.pane.ghostTabs.map((t) => ({ name: t, active: false })),
  ];

  /*
   * A terminal pane gets a panel header, not a file tab.
   *
   * It was being drawn exactly like an open file: a language icon beside the
   * name and a close cross on the right. Neither belongs — a shell session has
   * no file type to show an icon for, and the cross is the editor's "close
   * this file", which is not a thing you do to the terminal you are watching
   * a build in. What a real editor draws here is a prompt glyph and a name.
   */
  const isTerminal = group.pane.kind === "terminal";
  const showIcons = style.tabIcons && !isTerminal;
  const showClose = style.tabClose && !touch && !isTerminal;

  const ms = fs * 1.05;
  const radius = h * style.tabRadius;
  const slant = h * style.tabSlant;
  const accent = p.tabTopAccent ?? p.accent;

  /*
   * No tab may take more than half the pane.
   *
   * A tab is as wide as its name, which is right until the name is a sentence:
   * a screenshot called "3 sunset star ferry" made a tab wider than the pane
   * holding it, so the tab ran off the end and every tab after it was dropped
   * for want of room. Half a pane is enough to read a name by and leaves the
   * others somewhere to be.
   */
  const maxTabW = box.w * 0.5;

  let tx = box.x;
  for (const tab of tabs) {
    const iconW = showIcons || isTerminal ? ms + fs * 0.6 : 0;
    const chromeW = iconW + fs * (showClose ? 2.6 : 1.9);
    const name = fitText(tab.name, fs * 0.82, Math.max(0, maxTabW - chromeW));
    const w = Math.ceil(chromeW + name.length * fs * 0.54);
    if (tx + w > box.x + box.w) break;

    // The tab's own shape. Sublime leans its sides; JetBrains rounds the top;
    // VS Code and Zed keep it square.
    const shape =
      slant > 0
        ? `M ${n(tx)} ${n(box.y + h)} L ${n(tx + slant)} ${n(box.y)} H ${n(tx + w - slant)} L ${n(tx + w)} ${n(
            box.y + h,
          )} Z`
        : radius > 0
          ? `M ${n(tx)} ${n(box.y + h)} V ${n(box.y + radius)} a ${n(radius)} ${n(radius)} 0 0 1 ${n(radius)} ${n(
              -radius,
            )} H ${n(tx + w - radius)} a ${n(radius)} ${n(radius)} 0 0 1 ${n(radius)} ${n(radius)} V ${n(box.y + h)} Z`
          : `M ${n(tx)} ${n(box.y)} h ${n(w)} v ${n(h)} h ${n(-w)} Z`;

    if (tab.active) {
      out.push(`<path d="${shape}" fill="${p.tabActiveBg}"/>`);
      if (style.accent === "top") {
        out.push(`<rect x="${n(tx)}" y="${n(box.y)}" width="${n(w)}" height="1.5" fill="${accent}"/>`);
      } else if (style.accent === "bottom") {
        out.push(
          `<rect x="${n(tx + radius * 0.5)}" y="${n(box.y + h - 2)}" width="${n(w - radius)}" height="2" fill="${accent}"/>`,
        );
      } else if (style.accent === "fill") {
        out.push(`<path d="${shape}" fill="${accent}" fill-opacity="0.14"/>`);
      }
    }

    if (style.tabDividers) {
      out.push(
        `<path d="M ${n(tx + w)} ${n(box.y + fs * 0.35)} V ${n(box.y + h - fs * 0.35)}" stroke="${
          p.tabBorder
        }" stroke-width="1"/>`,
      );
    }

    const labelX = tx + fs * 0.85 + iconW;
    if (isTerminal) {
      // The shell's own prompt, in the shell's own typeface, where a file icon
      // would be. `%` for zsh, `$` for bash, a chevron for fish: the mark a
      // reader identifies a terminal by before reading a word of it.
      out.push(
        uiText(
          tx + fs * 0.85,
          box.y + h / 2 + fs * 0.32,
          promptFor(tab.name),
          fs * 0.82,
          tab.active ? p.tabActiveFg : p.tabInactiveFg,
          ' fill-opacity="0.8"',
        ),
      );
    } else if (showIcons) {
      out.push(
        markGlyph(
          // Only the pane's own tab is the picture; the ghost tabs beside it
          // are other files, and they are not.
          group.pane.shot && tab.active ? IMAGE_MARK : iconFor(tab.name, group.pane.lang),
          tx + fs * 0.85,
          box.y + (h - ms) / 2,
          ms,
          !tab.active,
        ),
      );
    }
    out.push(
      uiText(labelX, box.y + h / 2 + fs * 0.31, name, fs * 0.82, tab.active ? p.tabActiveFg : p.tabInactiveFg),
    );

    // A cross on the active tab, a dot on the rest: an editor's way of saying
    // which files have unsaved changes.
    if (showClose) {
      const cx = tx + w - fs * 1.1;
      const cyy = box.y + h / 2;
      if (tab.active) {
        const sz = fs * 0.27;
        out.push(
          `<path d="M ${n(cx - sz)} ${n(cyy - sz)} l ${n(sz * 2)} ${n(sz * 2)} M ${n(cx + sz)} ${n(cyy - sz)} l ${n(
            -sz * 2,
          )} ${n(sz * 2)}" stroke="${p.tabActiveFg}" stroke-opacity="0.55" stroke-width="1.3" stroke-linecap="round"/>`,
        );
      } else {
        out.push(
          `<circle cx="${n(cx)}" cy="${n(cyy)}" r="${n(fs * 0.22)}" fill="${p.tabInactiveFg}" fill-opacity="0.5"/>`,
        );
      }
    }

    tx += w;
  }

  if (style.tabActions) {
    const s2 = fs * 0.9;
    const ax = box.x + box.w - fs * 1.2;
    out.push(
      `<path d="M ${n(ax - s2 / 2)} ${n(box.y + h / 2)} h ${n(s2)} M ${n(ax)} ${n(box.y + h / 2 - s2 / 2)} v ${n(
        s2,
      )}" stroke="${p.tabInactiveFg}" stroke-opacity="0.8" stroke-width="1.4" stroke-linecap="round"/>`,
      `<rect x="${n(ax - fs * 2.6)}" y="${n(box.y + h / 2 - s2 / 2)}" width="${n(s2)}" height="${n(
        s2,
      )}" rx="1.5" fill="none" stroke="${p.tabInactiveFg}" stroke-opacity="0.7" stroke-width="1.2"/>`,
      `<path d="M ${n(ax - fs * 2.6 + s2 / 2)} ${n(box.y + h / 2 - s2 / 2)} v ${n(s2)}" stroke="${
        p.tabInactiveFg
      }" stroke-opacity="0.7" stroke-width="1.2"/>`,
    );
  }

  out.push(
    `<path d="M ${n(box.x)} ${n(box.y + h - 0.5)} H ${n(box.x + box.w)}" stroke="${p.border}" stroke-width="1" stroke-opacity="0.6"/>`,
  );

  return out.join("");
}

function breadcrumb(group: GroupBox, snippet: Snippet, p: ChromePalette): string {
  if (group.breadcrumbH === 0) return "";

  const fs = snippet.fontSize;
  const { box } = group;
  const y = box.y + group.tabBarH;
  const cy = y + group.breadcrumbH / 2 + fs * 0.28;
  const out: string[] = [
    `<rect x="${n(box.x)}" y="${n(y)}" width="${n(box.w)}" height="${n(group.breadcrumbH)}" fill="${p.editorBg}"/>`,
  ];

  const style = editorStyle(snippet.editor);
  const crumbs = [snippet.folder, "src", group.pane.title].filter(Boolean);
  let x = box.x + codePadX(fs);

  if (style.crumbSeparator === "slash") {
    // Zed writes the whole path as one line of text, not as chips.
    out.push(
      uiText(x, cy, fitText(crumbs.join("/"), fs * 0.74, box.x + box.w - codePadX(fs) - x), fs * 0.74, p.statusFg, ' opacity="0.65"'),
    );
    return out.join("");
  }

  if (style.jumpArrows) {
    out.push(
      glyph("M15 6l-6 6 6 6", x - fs * 0.2, cy - fs * 0.95, fs * 1.25, p.statusFg, 0.5, 2),
      glyph("M9 6l6 6-6 6", x + fs * 1.1, cy - fs * 0.95, fs * 1.25, p.statusFg, 0.3, 2),
    );
    x += fs * 2.9;
  }

  if (style.header === "jumpbar") {
    // Xcode's jump bar leads with the file's own icon.
    const ms = fs * 1.05;
    out.push(markGlyph(group.pane.shot ? IMAGE_MARK : iconFor(group.pane.title, group.pane.lang), x, cy - ms * 0.78, ms));
    x += ms + fs * 0.45;
  }

  const edge = box.x + box.w - codePadX(fs);
  crumbs.forEach((c, i) => {
    // Cut to whatever is left of the pane. A long last crumb used to run
    // straight out of the window, where the window's own rounded clip took it
    // off mid-word.
    const shown = fitText(c, fs * 0.74, edge - x);
    if (!shown) return;
    out.push(uiText(x, cy, shown, fs * 0.74, p.statusFg, i === crumbs.length - 1 ? ' opacity="0.95"' : ' opacity="0.72"'));
    x += shown.length * fs * 0.44 + fs * 0.5;
    if (i < crumbs.length - 1) {
      out.push(glyph(CHEVRON, x, cy - fs * 0.56, fs * 0.72, p.statusFg, 0.45, 2.6));
      x += fs * 0.85;
    }
  });

  return out.join("");
}

// ---------------------------------------------------------------------------
// Code
// ---------------------------------------------------------------------------

function codeBody(group: GroupBox, snippet: Snippet, m: Metrics, p: ChromePalette): string {
  const fs = snippet.fontSize;
  const font = monoFont(snippet.font);
  const out: string[] = [];
  const { box, lines } = group;
  const top = group.codeY;
  const bodyTop = box.y + group.tabBarH + group.breadcrumbH;
  const bodyH = box.h - group.tabBarH - group.breadcrumbH - group.captionH;

  out.push(
    `<rect x="${n(box.x)}" y="${n(bodyTop)}" width="${n(box.w)}" height="${n(bodyH)}" fill="${p.editorBg}"/>`,
  );

  /*
   * A picture, where this pane's code would be.
   *
   * Fitted or filled, never stretched. With no device the pane was measured
   * from the image's own proportions a moment ago, so the two are the same
   * thing. With one they are not: a phone screen is 19.5:9 and a monitor is
   * 16:9 whatever is put on them, so `screenFor` grows the screen to that
   * shape and anything told to fill it would be distorted to match. A wide
   * screenshot on a phone came out stretched tall; a tall one on a monitor
   * came out squashed.
   *
   * So `shotFit` chooses between covering the pane and losing the overflowing
   * edges, or showing all of it with the pane visible around it. What it never
   * does is squash: a distorted screenshot is wrong in a way the person
   * looking at it cannot see, where a cropped or a letterboxed one is obvious
   * and fixable in a click.
   */
  if (group.pane.shot) {
    /*
     * A picture sharing a window with code is fitted, never cropped.
     *
     * `shotFit` exists for the device case, where the screen has a shape of
     * its own and something has to give. Here the pane's shape is decided by
     * the code next to it and by a cap on how much room a picture may take,
     * so "fill" would crop somebody's screenshot to fit a rectangle they did
     * not choose and cannot see the edges of. Bands beside a picture are
     * obvious and fixable; a quietly cropped screenshot is neither.
     */
    const sharing = snippet.panes.some((pane) => !pane.shot);

    /*
     * A little air, but only when the picture is one file among others.
     *
     * A pane fills its half of the window exactly, so a picture drawn into one
     * runs flush into the window's own rounded corner and under the inset
     * hairline, and the corner shaves a bite out of it. Code never shows this
     * because its gutter and padding keep it away from the edge. An image file
     * open in a real editor has the same breathing room, so this is what it
     * should have looked like anyway.
     *
     * Not when the picture *is* the composition: there the window was measured
     * from the image, and an inset would letterbox a picture that fits its
     * window perfectly.
     */
    const air = sharing ? Math.round(snippet.fontSize * 0.55) : 0;
    const inner = {
      x: box.x + air,
      y: bodyTop + air,
      w: Math.max(1, box.w - air * 2),
      h: Math.max(1, bodyH - air * 2),
    };

    out.push(
      `<image href="${esc(group.pane.shot.src)}" x="${n(inner.x)}" y="${n(inner.y)}" width="${n(
        inner.w,
      )}" height="${n(inner.h)}" preserveAspectRatio="xMidYMid ${
        sharing || snippet.shotFit === "fit" ? "meet" : "slice"
      }"/>`,
      marks(group.pane.shot, inner, snippet),
    );
    if (group.captionH) out.push(caption(group, snippet, p));
    return out.join("");
  }

  /*
   * The cursorline, and the block cursor sitting on it.
   *
   * Both are on in a default Neovim and in very nearly every screenshot of
   * one, so a Vim window without them reads as a picture of an editor rather
   * than a picture of Vim. The band is drawn before the text and the block
   * after it, so the band sits behind the code and the cursor sits on top.
   *
   * The block goes just past the last character of the line. A real block
   * cursor sits *on* a character and inverts it, which would mean re-drawing
   * that one glyph in the background colour — a lot of machinery for a detail
   * that reads the same, and one that would obscure code if it got it wrong.
   */
  const style0 = editorStyle(snippet.editor);
  const cursor = style0.cursorLine && group.pane.kind !== "terminal" ? cursorRow(lines) : -1;
  if (cursor >= 0 && lines[cursor]) {
    out.push(
      `<rect x="${n(box.x)}" y="${n(top + cursor * m.lineHeight - m.lineHeight * 0.18)}" width="${n(
        box.w - group.minimapW,
      )}" height="${n(m.lineHeight)}" fill="${p.lineNumberActiveFg}" fill-opacity="0.07"/>`,
    );
  }

  // Mark bands first, so text sits over them.
  lines.forEach((line, i) => {
    if (!line.mark) return;
    const style = MARK_STYLE[line.mark];
    out.push(
      `<rect x="${n(box.x)}" y="${n(top + i * m.lineHeight)}" width="${n(box.w - group.minimapW)}" height="${n(
        m.lineHeight,
      )}" fill="${style.fill}" fill-opacity="${style.opacity}"/>`,
    );
  });

  // Indent guides: the faint verticals an editor draws every tab stop. A
  // terminal draws none — it has no idea what a tab stop means.
  if (snippet.indentGuides && group.pane.kind !== "terminal") {
    const stop = snippet.tabSize * m.advance;
    lines.forEach((line, i) => {
      const depth = Math.floor(line.indent / snippet.tabSize);
      for (let d = 1; d <= depth; d++) {
        const x = group.codeX + d * stop - m.advance * 0.5;
        out.push(
          `<path d="M ${n(x)} ${n(top + i * m.lineHeight)} v ${n(m.lineHeight)}" stroke="${
            p.indentGuide
          }" stroke-width="1"/>`,
        );
      }
    });
  }

  // Gutter.
  //
  // Vim counts from the cursor rather than from the top of the file, and shows
  // the real number only on the line the cursor is on. Drawing absolute
  // numbers in a Vim window is the giveaway that nobody checked.
  const style = editorStyle(snippet.editor);
  if (snippet.lineNumbers && group.pane.kind !== "terminal") {
    const numX = box.x + group.gutterW - fs * 0.95;
    const cursor = cursorRow(lines);

    lines.forEach((line, i) => {
      if (line.number === null) return;
      const y = top + i * m.lineHeight + m.baseline;
      const onCursor = style.relativeNumbers && i === cursor;
      const label = style.relativeNumbers
        ? onCursor
          ? String(line.number)
          : String(Math.abs(i - cursor))
        : String(line.number);

      out.push(
        `<text x="${n(onCursor ? box.x + fs * 0.75 : numX)}" y="${n(y)}" text-anchor="${
          onCursor ? "start" : "end"
        }" fill="${onCursor ? p.lineNumberActiveFg : p.lineNumberFg}"${
          line.dimmed ? ' fill-opacity="0.45"' : ""
        }>${label}</text>`,
      );
    });

    // Tildes on every row past the end of the buffer.
    if (style.filler) {
      const rows = Math.floor((bodyH - (top - bodyTop)) / m.lineHeight);
      for (let i = lines.length; i < rows; i++) {
        out.push(
          `<text x="${n(box.x + fs * 0.75)}" y="${n(top + i * m.lineHeight + m.baseline)}" fill="${
            p.lineNumberFg
          }" fill-opacity="0.75">${esc(style.filler)}</text>`,
        );
      }
    }
  }

  // Diff and flag signs, in the gutter's outer edge.
  lines.forEach((line, i) => {
    if (!line.mark) return;
    const style = MARK_STYLE[line.mark];
    if (!style.sign) return;
    const y = top + i * m.lineHeight + m.baseline;
    const x = snippet.lineNumbers && group.pane.kind !== "terminal" ? box.x + fs * 0.6 : box.x + fs * 0.45;
    out.push(`<text x="${n(x)}" y="${n(y)}" fill="${style.signColor}" fill-opacity="0.9">${esc(style.sign)}</text>`);
  });

  // The code itself. One <text> per row, one <tspan> per coloured run, each
  // placed at an absolute x — no reliance on whitespace handling or on how a
  // renderer collapses spaces.
  lines.forEach((line, i) => {
    if (line.pieces.length === 0) return;
    const y = top + i * m.lineHeight + m.baseline;
    const dim = line.dimmed ? ` opacity="0.32"` : "";

    const spans = line.pieces
      .map((piece) => {
        const { fill, opacity } = solid(piece.color);
        const attrs = [`x="${n(group.codeX + piece.col * m.advance)}"`, `fill="${fill}"`];
        if (opacity !== undefined && opacity < 1) attrs.push(`fill-opacity="${n(opacity)}"`);
        if (piece.bold) attrs.push(`font-weight="700"`);
        if (piece.italic && font.italic) attrs.push(`font-style="italic"`);
        if (piece.underline) attrs.push(`text-decoration="underline"`);
        return `<tspan ${attrs.join(" ")}>${esc(piece.text)}</tspan>`;
      })
      .join("");

    out.push(`<text y="${n(y)}"${dim} xml:space="preserve">${spans}</text>`);
  });

  // The block cursor, over the text, one character past the end of its line.
  if (cursor >= 0 && lines[cursor]) {
    const row = lines[cursor];
    const last = row.pieces[row.pieces.length - 1];
    const col = last ? last.col + columnsOf(last.text, snippet.tabSize, last.col) : 0;
    out.push(
      `<rect x="${n(group.codeX + col * m.advance)}" y="${n(
        top + cursor * m.lineHeight - m.lineHeight * 0.1,
      )}" width="${n(m.advance)}" height="${n(m.lineHeight * 0.86)}" fill="${p.lineNumberActiveFg}" fill-opacity="0.75"/>`,
    );
  }

  if (group.minimapW > 0) out.push(minimap(group, snippet, m, p));
  if (group.captionH > 0) out.push(caption(group, snippet, p));

  return out.join("");
}

/**
 * The minimap, drawn from the real tokens.
 *
 * Each run of code becomes a tiny bar in that run's own colour, so the shape
 * and the colour pattern genuinely match the code beside it. Faking it with
 * random bars is the kind of detail that looks right in a thumbnail and wrong
 * the moment anybody studies the picture.
 */
function minimap(group: GroupBox, snippet: Snippet, m: Metrics, p: ChromePalette): string {
  const { box } = group;
  const x = box.x + box.w - group.minimapW;
  const bodyTop = box.y + group.tabBarH + group.breadcrumbH;
  const bodyH = box.h - group.tabBarH - group.breadcrumbH - group.captionH;

  const out: string[] = [
    `<rect x="${n(x)}" y="${n(bodyTop)}" width="${n(group.minimapW)}" height="${n(bodyH)}" fill="${p.editorBg}"/>`,
  ];

  // A real minimap puts roughly four pixels per line and tops out there. For
  // the short files this product deals in that means the map never fills the
  // pane, which is exactly what VS Code shows, so it is left alone.
  const rowH = Math.min(4.2, Math.max(1.6, (bodyH - 14) / Math.max(group.lines.length, 1)));
  const inset = 6;
  const colW = (group.minimapW - inset * 2) / Math.max(group.maxColumns, 24);
  const mx = x + inset;
  const my = bodyTop + 7;

  group.lines.forEach((line, i) => {
    const y = my + i * rowH;
    if (y > bodyTop + bodyH - rowH) return;
    for (const piece of line.pieces) {
      const text = piece.text.trimEnd();
      if (!text.trim()) continue;
      const { fill } = solid(piece.color);
      out.push(
        `<rect x="${n(mx + piece.col * colW)}" y="${n(y)}" width="${n(Math.max(0.8, text.length * colW))}" height="${n(
          Math.max(1, rowH * 0.74),
        )}" fill="${fill}" fill-opacity="${line.dimmed ? 0.3 : 0.85}" rx="0.3"/>`,
      );
    }
  });

  // The viewport block: everything on screen is, by definition, all of it.
  out.push(
    `<rect x="${n(x)}" y="${n(my - 5)}" width="${n(group.minimapW)}" height="${n(
      Math.min(bodyH - 10, group.lines.length * rowH + 10),
    )}" fill="${p.editorFg}" fill-opacity="0.06"/>`,
  );

  return out.join("");
}

function caption(group: GroupBox, snippet: Snippet, p: ChromePalette): string {
  const text = group.pane.caption.trim();
  if (!text) return "";
  const fs = snippet.fontSize;
  const { box } = group;
  const y = box.y + box.h - group.captionH;
  const size = fs * 0.82;
  // Centred text that is wider than its pane spills out of the window on both
  // sides, over the canvas, with the window's own rounded clip cutting it mid
  // letter. A caption is a label for the pane, so it lives inside the pane.
  const shown = fitText(text, size, box.w - fs * 1.6);
  if (!shown) return "";
  return (
    `<rect x="${n(box.x)}" y="${n(y)}" width="${n(box.w)}" height="${n(group.captionH)}" fill="${p.tabsBg}"/>` +
    uiText(box.x + box.w / 2, y + group.captionH / 2 + fs * 0.3, shown, size, p.statusFg, ' text-anchor="middle" opacity="0.92"')
  );
}

// ---------------------------------------------------------------------------
// Status bar
// ---------------------------------------------------------------------------

function statusBar(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (m.statusBarH === 0) return "";

  const style = editorStyle(snippet.editor);
  const fs = snippet.fontSize;
  const pane = snippet.panes[0];
  const lineCount = pane ? pane.code.split("\n").length : 0;

  // The same row the gutter puts the cursor on. Reporting the line count here
  // instead is what had a Vim window showing the cursor on 9 and saying 16:1.
  const firstLines = m.groups[0]?.lines ?? [];
  const cursorLine = firstLines.length ? (firstLines[cursorRow(firstLines)]?.number ?? lineCount) : lineCount;

  const ctx = {
    lines: lineCount,
    cursorLine,
    cursorColumn: firstLines.length ? cursorColumn(firstLines, snippet.tabSize) : 1,
    tabSize: snippet.tabSize,
    indent: indentStyleOf(pane?.code ?? "", pane?.lang ?? "text"),
    language: languageLabel(pane?.lang ?? "text"),
    file: pane?.title ?? "",
    branch: snippet.branch,
  };

  const commandH = style.commandLine ? Math.round(fs * 1.6) : 0;
  const barH = m.statusBarH - commandH;
  const y = m.windowH - m.statusBarH;
  const cy = y + barH / 2;
  const text = cy + fs * 0.27;
  const icon = fs * 0.95;

  if (style.status === "powerline") {
    return powerlineStatus(snippet, m, p, ctx, y, barH, commandH);
  }

  const out: string[] = [`<rect y="${n(y)}" width="${n(m.windowW)}" height="${n(barH)}" fill="${p.statusBg}"/>`];
  let x = fs * 0.9;

  /*
   * A navigation bar set to the bottom takes over the left of the status bar,
   * which is exactly what JetBrains' documentation describes: the left part
   * is the navigation bar, or else it shows recent messages.
   */
  if (style.navBar === "bottom") {
    const crumbs = [snippet.folder, "src", pane?.title].filter((c): c is string => Boolean(c?.trim()));
    const size = fs * 0.76;
    crumbs.forEach((c, i) => {
      out.push(uiText(x, text, c, size, p.statusFg, i === crumbs.length - 1 ? ' opacity="0.9"' : ' opacity="0.6"'));
      x += uiWidth(c, size) + fs * 0.4;
      if (i < crumbs.length - 1) {
        out.push(glyph(CHEVRON, x, cy - fs * 0.52, fs * 0.68, p.statusFg, 0.4, 2.6));
        x += fs * 0.8;
      }
    });
  } else if (style.statusDiagnosticsLeft) {
    if (snippet.branch.trim() && style.branchIn === "status" && style.status !== "minimal") {
      out.push(glyph(STATUS_ICONS.branch, x, cy - icon / 2, icon, p.statusFg, 0.85, 1.9));
      x += icon + fs * 0.35;
      out.push(uiText(x, text, snippet.branch, fs * 0.74, p.statusFg, ' opacity="0.88"'));
      x += snippet.branch.length * fs * 0.42 + fs * 1.3;
    }

    /*
     * Only a warning mark is a problem.
     *
     * A `remove` mark used to count as an error, which conflated two
     * unrelated things: the diff marks say a line was added or taken away, and
     * the status bar counts say the language server is unhappy. Showing a
     * deleted line as an error states something about the code that is not
     * true, and there is no error mark to count in the first place — so the
     * error reading stays at zero, which is the honest number for a picture.
     */
    const flagged = snippet.panes.reduce(
      (acc, q) => {
        for (const v of Object.values(q.marks)) {
          if (v === "warn") acc.warn += 1;
        }
        return acc;
      },
      { error: 0, warn: 0 },
    );

    out.push(glyph(STATUS_ICONS.error, x, cy - icon / 2, icon, p.statusFg, 0.8, 1.8));
    out.push(uiText(x + icon + fs * 0.25, text, String(flagged.error), fs * 0.74, p.statusFg, ' opacity="0.85"'));
    x += icon + fs * 1.1;
    out.push(glyph(STATUS_ICONS.warn, x, cy - icon / 2, icon, p.statusFg, 0.8, 1.8));
    out.push(uiText(x + icon + fs * 0.25, text, String(flagged.warn), fs * 0.74, p.statusFg, ' opacity="0.85"'));
  }

  // The right-hand group, laid in from the right until it would reach the
  // left-hand one. A narrow window used to print the two groups on top of
  // each other — "main Ln 1, Col 1" with the diagnostics counts inside the
  // position — so the least important labels are dropped instead. They are
  // ordered least important first, which is the order they are dropped in.
  const size = fs * 0.74;
  const floor = x + fs * 1.4;
  const right = [...style.statusRight(ctx)];
  while (right.length > 1 && m.windowW - fs * 0.9 - rightGroupWidth(right, size, fs) < floor) {
    right.shift();
  }

  let rx = m.windowW - fs * 0.9;
  for (const label of [...right].reverse()) {
    const w = uiWidth(label, size);
    if (rx - w < floor) break;
    rx -= w;
    out.push(uiText(rx, text, label, size, p.statusFg, ' opacity="0.85"'));
    rx -= fs * 1.1;
  }

  return out.join("");
}

/**
 * A modeline, as Neovim with lualine draws it.
 *
 * Blocks butted against one another with chevron separators, the first of them
 * naming the current mode in the theme's strongest colour. It is the single
 * most recognisable piece of chrome in any editor, which is why drawing Vim
 * with a VS Code status bar fools nobody.
 */
function powerlineStatus(
  snippet: Snippet,
  m: Metrics,
  p: ChromePalette,
  ctx: StatusContext,
  y: number,
  barH: number,
  commandH: number,
): string {
  const fs = snippet.fontSize;
  const out: string[] = [`<rect y="${n(y)}" width="${n(m.windowW)}" height="${n(barH)}" fill="${p.statusBg}"/>`];
  const text = y + barH / 2 + fs * 0.27;
  const accent = p.tabTopAccent ?? p.accent;

  // Left: mode, branch, file. Each step quieter than the last.
  const blocks = modeSegments(ctx).map((seg, i) => ({
    ...seg,
    bg: i === 0 ? accent : mix(p.statusBg, p.statusFg, i === 1 ? 0.2 : 0.09),
    fg: i === 0 ? (luminance(accent) > 0.5 ? "#101216" : "#FFFFFF") : p.statusFg,
  }));

  let x = 0;
  for (const b of blocks) {
    const w = b.text.length * fs * 0.48 + fs * 1.5;
    const chev = barH * 0.42;
    out.push(
      `<path d="M ${n(x)} ${n(y)} h ${n(w)} l ${n(chev)} ${n(barH / 2)} l ${n(-chev)} ${n(barH / 2)} H ${n(
        x,
      )} Z" fill="${b.bg}"/>`,
      uiText(x + fs * 0.75, text, b.text, fs * 0.74, b.fg, b.weight === 0 ? ' font-weight="700"' : ""),
    );
    x += w + chev;
  }

  // Right: language, encoding, position, scroll percentage — dropped from the
  // least important end rather than drawn over the mode blocks on the left.
  const chevW = barH * 0.42;
  const segW = (label: string) => uiWidth(label, fs * 0.72) + fs * 1.4 + chevW;
  const right = [...editorStyle(snippet.editor).statusRight(ctx)];
  while (right.length > 1 && right.reduce((t, l) => t + segW(l), 0) > m.windowW - x - fs) {
    right.shift();
  }

  let rx = m.windowW;
  for (const label of [...right].reverse()) {
    const w = uiWidth(label, fs * 0.72) + fs * 1.4;
    const chev = chevW;
    if (rx - w - chev < x) break;
    rx -= w;
    out.push(
      `<path d="M ${n(rx)} ${n(y)} h ${n(w)} v ${n(barH)} H ${n(rx)} l ${n(-chev)} ${n(-barH / 2)} Z" fill="${mix(
        p.statusBg,
        p.statusFg,
        0.12,
      )}"/>`,
      uiText(rx + fs * 0.6, text, label, fs * 0.72, p.statusFg, ' opacity="0.9"'),
    );
    rx -= chev;
  }

  // The command line below it, where Vim echoes what it just did.
  if (commandH > 0) {
    const cy2 = y + barH + commandH / 2 + fs * 0.27;
    out.push(
      `<rect y="${n(y + barH)}" width="${n(m.windowW)}" height="${n(commandH)}" fill="${p.editorBg}"/>`,
      `<text x="${n(fs * 0.8)}" y="${n(cy2)}" font-size="${n(fs * 0.8)}" fill="${p.editorFg}" fill-opacity="0.6">${esc(
        `"${ctx.file}" ${ctx.lines}L, ${snippet.panes[0]?.code.length ?? 0}B`,
      )}</text>`,
    );
  }

  return out.join("");
}

// ---------------------------------------------------------------------------
// Device shells
// ---------------------------------------------------------------------------

/**
 * The device shell, ported from devices.css (MIT, © 2017 Yan Zhu).
 *
 * Every number and every layer here comes from that reference rather than from
 * my own idea of what a laptop looks like, because my own idea was wrong in a
 * way that is obvious once you see the two side by side: I painted the lid as
 * a slab of silver, and a real lid is a black panel with a two-pixel silver
 * ring around it. The only broad metal you see from the front is the base.
 *
 * The recipe, for a 600px-wide screen:
 *   lid      #0d0d0d, radius 20, with an inset 2px ring of silver-dark
 *   chin     24px of linear-gradient(lighten(panel,10%) -> panel) at the bottom
 *   notch    64x12 of panel, hanging into the top of the screen, radius 4
 *   base     740 wide, 24 tall, tucked 10px under the lid,
 *            radial-gradient(silver 85% -> silver-dark), radius 2 2 12 12,
 *            a 1px top and 2px side border of darken(silver,25%),
 *            an inset shadow along the bottom,
 *            a 120x10 thumb notch and three small feet
 *
 *
 * There were handset shells here too. They are gone: a phone body is mostly
 * screen, so a short snippet floated in a sea of empty pixels and the result
 * never read as a photograph of anything. Shipping a device that looks wrong
 * is worse than not offering it, and the laptop does the job this product
 * actually needs.
 */
/**
 * A phone: a body, a screen cut into it, and the two details that say which
 * kind of phone it is.
 *
 * The body is drawn as a single rounded rectangle with the screen's own
 * rounded rectangle sitting inside it, concentric — that concentricity is
 * most of what makes a drawn phone read as a phone rather than as a rounded
 * rectangle. The cut-out and the button layout do the rest.
 */
function phoneShell(
  snippet: Snippet,
  m: Metrics,
  uid: string,
  c: ShellColors,
): { defs: string; under: string; over: string } {
  const spec = deviceSpecFor(snippet.device);
  const screenW = m.windowW;
  const k = screenW / 390;
  const bodyW = m.lidW;
  const bodyH = m.lidH;
  const bodyR = screenW * spec.bodyRadius;
  const rim = Math.max(1.2, 1.6 * k);

  const defs = [
    /*
     * The frame, across the body rather than diagonally down it.
     *
     * A phone's side is a polished band curving away from you, so almost all
     * of the light it returns comes from the two or three millimetres right at
     * the edge — it is brilliant at the very outside and gone a moment later.
     * The old fill was a corner-to-corner gradient, which is what you reach
     * for when you are thinking of the body as a flat shape rather than as
     * something with sides, and it made the phone look printed on.
     *
     * The right rail is a shade dimmer than the left throughout, because the
     * light in every other object on this canvas comes from the upper left and
     * a phone lit from both sides equally is a phone lit by nothing.
     */
    `<linearGradient id="${uid}pb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(
      c.chassis,
      "#FFFFFF",
      0.55,
    )}"/><stop offset="0.035" stop-color="${c.chassis}"/><stop offset="0.1" stop-color="${
      c.chassisEdge
    }"/><stop offset="0.45" stop-color="${c.chassisDark}"/><stop offset="0.9" stop-color="${
      c.chassisEdge
    }"/><stop offset="0.968" stop-color="${mix(c.chassis, "#FFFFFF", 0.2)}"/><stop offset="1" stop-color="${mix(
      c.chassisDark,
      "#000000",
      0.25,
    )}"/></linearGradient>`,
    // The same band seen from top to bottom: lit along the top edge, in its
    // own shadow along the bottom.
    `<linearGradient id="${uid}pbv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.3"/><stop offset="0.08" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.9" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.35"/></linearGradient>`,
    // The sheen lying across the glass, off the top-left corner.
    `<linearGradient id="${uid}sheen" x1="0" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.07"/><stop offset="0.26" stop-color="#FFFFFF" stop-opacity="0.015"/><stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`,
  ];

  const under = [
    // The body, and a brighter rim where the metal edge catches the light.
    `<rect x="${n(m.lidX)}" y="0" width="${n(bodyW)}" height="${n(bodyH)}" rx="${n(bodyR)}" fill="url(#${uid}pb)"/>`,
    `<rect x="${n(m.lidX)}" y="0" width="${n(bodyW)}" height="${n(bodyH)}" rx="${n(
      bodyR,
    )}" fill="url(#${uid}pbv)"/>`,
    `<rect x="${n(m.lidX + rim / 2)}" y="${n(rim / 2)}" width="${n(bodyW - rim)}" height="${n(
      bodyH - rim,
    )}" rx="${n(Math.max(0, bodyR - rim / 2))}" fill="none" stroke="${mix(
      c.rim,
      "#FFFFFF",
      0.2,
    )}" stroke-opacity="0.55" stroke-width="${n(rim)}"/>`,
    // The black panel the screen sits in.
    `<rect x="${n(m.lidX + rim * 1.5)}" y="${n(rim * 1.5)}" width="${n(bodyW - rim * 3)}" height="${n(
      bodyH - rim * 3,
    )}" rx="${n(Math.max(0, bodyR - rim * 1.5))}" fill="${c.panel}"/>`,
    // The shadow the frame casts onto the glass along the top and left, which
    // is the only thing that says the screen is set *into* the body.
    `<rect x="${n(m.lidX + rim * 1.5)}" y="${n(rim * 1.5)}" width="${n(bodyW - rim * 3)}" height="${n(
      bodyH - rim * 3,
    )}" rx="${n(Math.max(0, bodyR - rim * 1.5))}" fill="none" stroke="#000000" stroke-opacity="0.45" stroke-width="${n(
      Math.max(0.8, k * 1.1),
    )}"/>`,
  ];

  const over: string[] = [];
  const cx = m.lidX + bodyW / 2;

  if (spec.cutout === "pill") {
    // A wide rounded pill hanging into the top of the display.
    const pw = 120 * k;
    const ph = 35 * k;
    over.push(
      `<rect x="${n(cx - pw / 2)}" y="${n(m.windowInShellY + 10 * k)}" width="${n(pw)}" height="${n(
        ph,
      )}" rx="${n(ph / 2)}" fill="${c.panel}"/>`,
      `<circle cx="${n(cx + pw / 2 - ph * 0.55)}" cy="${n(m.windowInShellY + 10 * k + ph / 2)}" r="${n(
        ph * 0.26,
      )}" fill="${mix(c.panel, "#4C6FA5", 0.45)}"/>`,
    );
  } else {
    // One small circular camera, punched through the display.
    const r = 11 * k;
    over.push(
      `<circle cx="${n(cx)}" cy="${n(m.windowInShellY + 19 * k)}" r="${n(r)}" fill="${c.panel}"/>`,
      `<circle cx="${n(cx)}" cy="${n(m.windowInShellY + 19 * k)}" r="${n(r * 0.6)}" fill="${mix(
        c.panel,
        "#4C6FA5",
        0.45,
      )}"/>`,
    );
  }

  /*
   * The status row, in the safe area either side of the cut-out.
   *
   * This is the detail that decides whether a drawn phone reads as a phone or
   * as a tall rectangle: a screen with nothing along its top edge looks like
   * a render, and one with the time on the left and the usual indicators on
   * the right looks like somebody's handset. The time is the conventional
   * placeholder rather than the viewer's clock, because an export is a file —
   * it would be wrong by the time anybody opened it.
   */
  {
    const sfs = Math.max(9, 13 * k);
    const sy = m.windowInShellY + (spec.cutout === "pill" ? 27 * k : 19 * k) + sfs * 0.36;
    const fg = "#FFFFFF";
    const st = snippet.status;
    if (st.time.trim()) {
      over.push(
        uiText(
          m.windowInShellX + screenW * 0.085,
          sy,
          st.time.trim(),
          sfs,
          fg,
          ' font-weight="600" opacity="0.92"',
        ),
      );
    }

    // Signal, then wifi, then a battery: drawn, not lettered, so they do not
    // depend on an emoji font being present wherever this is opened.
    let ix = m.windowInShellX + screenW - sfs * 0.9;
    const bw = sfs * 1.7;
    const bh = sfs * 0.8;
    /*
     * The battery fills to the charge it is given, and turns red when low.
     *
     * The fill used to be a fixed 62% of the shell whatever the number said,
     * which is the kind of detail that is invisible until somebody sets 10 and
     * sees a battery that is nearly full.
     */
    const charge = Math.max(0, Math.min(100, st.battery));
    const low = charge <= 20;
    const inner = bw - bh * 0.4;
    over.push(
      `<rect x="${n(ix - bw)}" y="${n(sy - bh * 0.85)}" width="${n(bw)}" height="${n(bh)}" rx="${n(
        bh * 0.3,
      )}" fill="none" stroke="${fg}" stroke-opacity="0.65" stroke-width="${n(Math.max(0.8, k))}"/>`,
      // The cap on the end, which is what makes it read as a battery rather
      // than as a rounded rectangle with something in it.
      `<rect x="${n(ix + bh * 0.06)}" y="${n(sy - bh * 0.52)}" width="${n(bh * 0.14)}" height="${n(
        bh * 0.34,
      )}" rx="${n(bh * 0.07)}" fill="${fg}" fill-opacity="0.65"/>`,
      charge > 0
        ? `<rect x="${n(ix - bw + bh * 0.2)}" y="${n(sy - bh * 0.65)}" width="${n(
            Math.max(bh * 0.18, inner * (charge / 100)),
          )}" height="${n(bh * 0.6)}" rx="${n(bh * 0.16)}" fill="${
            low ? "#FF453A" : fg
          }" fill-opacity="${low ? 1 : 0.85}"/>`
        : "",
    );
    ix -= bw + sfs * 0.5;

    /*
     * The optional indicators, in the order a handset puts them: nearest the
     * battery first, working left.
     *
     * Each is drawn in a 24-unit box and scaled, so one number sets the size
     * of all of them and they line up without being nudged individually. They
     * are off by default: a status row carrying every symbol at once is not a
     * phone anybody is holding.
     */
    const glyph = (d: string, width = 1.0, filled = "") => {
      const g = `<g transform="translate(${n(ix - sfs)} ${n(sy - sfs * 0.78)}) scale(${n(
        sfs / 24,
      )})" fill="none" stroke="${fg}" stroke-opacity="0.8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}${filled}</g>`;
      ix -= sfs * width + sfs * 0.28;
      return g;
    };

    if (st.bluetooth) {
      // The rune, as one continuous stroke.
      over.push(glyph(`<path d="M7 7l10 10-5 5V2l5 5L7 17"/>`, 0.9));
    }
    if (st.music) {
      over.push(
        glyph(
          `<path d="M9 18V5l11-2v13"/>`,
          1.0,
          `<circle cx="6" cy="18" r="3" fill="${fg}" fill-opacity="0.8" stroke="none"/><circle cx="17" cy="16" r="3" fill="${fg}" fill-opacity="0.8" stroke="none"/>`,
        ),
      );
    }
    if (st.silent) {
      over.push(
        glyph(
          `<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/><path d="M3 3l18 18"/>`,
          1.05,
        ),
      );
    }

    // Wifi: three arcs and a dot. Dropped entirely when it is off rather than
    // drawn struck through, which is what a phone does.
    if (st.wifi) {
      over.push(
        `<g transform="translate(${n(ix - sfs)} ${n(sy - sfs * 0.78)}) scale(${n(sfs / 24)})" fill="none" stroke="${fg}" stroke-opacity="0.75" stroke-width="2.2" stroke-linecap="round"><path d="M2 8.5a16 16 0 0 1 20 0M5.5 12.5a11 11 0 0 1 13 0M9 16.5a6 6 0 0 1 6 0"/><circle cx="12" cy="20" r="1.1" fill="${fg}" stroke="none"/></g>`,
      );
      ix -= sfs * 1.6;
    }

    // Signal: four rising bars, lit up to the strength given. The unlit ones
    // stay, faintly, because a phone with two bars shows four and lights two.
    const bars = Math.max(0, Math.min(4, Math.round(st.signal)));
    for (let i = 0; i < 4; i++) {
      const h = sfs * (0.26 + i * 0.18);
      over.push(
        `<rect x="${n(ix - sfs + i * sfs * 0.27)}" y="${n(sy - h)}" width="${n(sfs * 0.17)}" height="${n(
          h,
        )}" rx="${n(sfs * 0.06)}" fill="${fg}" fill-opacity="${i < bars ? 0.85 : 0.28}"/>`,
      );
    }
  }

  if (spec.homeBar) {
    const w = screenW * 0.35;
    over.push(
      `<rect x="${n(cx - w / 2)}" y="${n(m.windowInShellY + m.windowH - 11 * k)}" width="${n(w)}" height="${n(
        Math.max(2, 4 * k),
      )}" rx="${n(Math.max(1, 2 * k))}" fill="#FFFFFF" fill-opacity="0.45"/>`,
    );
  }

  // Buttons, on the edges where they actually are: volume up and down on one
  // side, the side button lower down on the other.
  const bw = Math.max(1.5, 3 * k);
  /*
   * A nub standing proud of the rail, not a dark tick drawn on it.
   *
   * Two rectangles: the button in the frame's own metal, and a hairline of
   * shadow where it leaves the body. At the sizes anybody exports at this is
   * four pixels of difference, and it is the four pixels that stop the side of
   * the phone looking like it has been scored with a pen.
   */
  defs.push(
    `<linearGradient id="${uid}btn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(
      c.chassis,
      "#FFFFFF",
      0.15,
    )}"/><stop offset="0.55" stop-color="${c.chassisEdge}"/><stop offset="1" stop-color="${mix(
      c.chassisDark,
      "#000000",
      0.4,
    )}"/></linearGradient>`,
  );
  const btn = (x: number, y: number, h: number) =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(bw)}" height="${n(h)}" rx="${n(
      bw / 2,
    )}" fill="url(#${uid}btn)" stroke="#000000" stroke-opacity="0.35" stroke-width="${n(
      Math.max(0.4, k * 0.5),
    )}"/>`;
  over.push(
    btn(m.lidX - bw * 0.6, bodyH * 0.17, bodyH * 0.045),
    btn(m.lidX - bw * 0.6, bodyH * 0.24, bodyH * 0.075),
    btn(m.lidX - bw * 0.6, bodyH * 0.335, bodyH * 0.075),
    btn(m.lidX + bodyW - bw * 0.4, bodyH * 0.26, bodyH * 0.11),
  );

  /*
   * The sheen, last, so it lies across the glass and the cut-out alike.
   *
   * One soft wedge off the top-left corner at seven per cent. Any stronger and
   * it is a glare effect; any weaker and the screen is a hole. It is the
   * cheapest three-dimensionality there is, because a flat surface that
   * returns no light at all is the one thing a photograph never shows.
   */
  over.push(
    `<rect x="${n(m.windowInShellX)}" y="${n(m.windowInShellY)}" width="${n(screenW)}" height="${n(
      m.windowH,
    )}" rx="${n(screenW * spec.screenRadius)}" fill="url(#${uid}sheen)" pointer-events="none"/>`,
  );

  return { defs: defs.join(""), under: under.join(""), over: over.join("") };
}

/**
 * What a device adds around the window, in three buckets.
 *
 * `under` and `over` sandwich the editor and lean with it. `planted` does not:
 * it is the part of the machine that stays where it was put, which for a
 * monitor is its stand.
 *
 * The split exists because a shear cannot turn an object. Leaning the whole
 * monitor sheared the stand along with the panel, and a sheared ellipse still
 * reads as a horizontal ellipse — so the base went on facing squarely forward
 * while the screen above it was plainly rotated, and the two looked joined at
 * the wrong angle. A monitor does have that degree of freedom; it is just not
 * the one that was being drawn. Real ones swivel and tilt *on* the stand. So
 * the lean is applied to the panel, about the top of the stand, and the stand
 * stays planted — at which point the base facing forward is no longer a
 * mistake, it is the truth.
 */
type Shell = { defs: string; under: string; over: string; planted: string };

function deviceShell(snippet: Snippet, m: Metrics, uid: string): Shell {
  const c = SHELLS[snippet.shell] ?? SHELLS.graphite;
  const defs: string[] = [];
  const under: string[] = [];
  const over: string[] = [];
  const planted: string[] = [];

  if (snippet.device === "none" || snippet.device === "browser") {
    return { defs: "", under: "", over: "", planted: "" };
  }

  if (snippet.device === "phone" || snippet.device === "phone-wide") {
    return { ...phoneShell(snippet, m, uid, c), planted: "" };
  }

  const { lidX, lidW, lidH, shellW } = m;
  const spec = deviceSpecFor(snippet.device);
  const screenW = m.windowW;
  // The reference is drawn at a 600px screen; everything scales from there.
  const k = screenW / 600;
  const bodyR = Math.round(screenW * spec.bodyRadius);

  if (snippet.device === "laptop") {
    const ring = Math.max(1.5, 2 * k);
    const chinH = m.bezel.bottom;

    defs.push(
      `<linearGradient id="${uid}chin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(
        c.panel,
        "#FFFFFF",
        0.1,
      )}"/><stop offset="1" stop-color="${c.panel}"/></linearGradient>`,
      // Across the base, not out from its middle. The base is a cylinder of
      // metal seen almost edge-on, so its brightness falls off towards both
      // ends; a radial fill made it a flat slab with a rim, which is what was
      // reading as a separate white bar under the screen rather than as the
      // bottom half of the same object.
      /*
       * The base, darker than the lid rather than brighter.
       *
       * It used to be painted in `chassis` straight — the finish's lightest
       * value — which on a dark canvas made the base the brightest object in
       * the picture and the screen the second brightest. A laptop deck is
       * below the display and angled away from the room, so it is in shadow;
       * every value here is mixed a quarter of the way to black, which is what
       * stops the thing reading as a screen balanced on a white bar.
       */
      `<linearGradient id="${uid}base" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.35,
      )}"/><stop offset="0.1" stop-color="${mix(c.chassisEdge, "#000000", 0.25)}"/><stop offset="0.45" stop-color="${mix(
        c.chassis,
        "#000000",
        0.22,
      )}"/><stop offset="0.9" stop-color="${mix(c.chassisEdge, "#000000", 0.3)}"/><stop offset="1" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.45,
      )}"/></linearGradient>`,
      // The sliver of deck you see above the front edge, catching the room.
      `<linearGradient id="${uid}deck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.55,
      )}"/><stop offset="1" stop-color="${mix(c.chassis, "#FFFFFF", 0.12)}"/></linearGradient>`,
      `<linearGradient id="${uid}baseShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="${
        c.chassisDark
      }" stop-opacity="0"/><stop offset="1" stop-color="${mix(c.chassisDark, "#000000", 0.35)}" stop-opacity="0.85"/></linearGradient>`,
    );

    // The lid: a black panel with a silver ring, not a silver slab.
    under.push(
      `<rect x="${n(lidX)}" y="0" width="${n(lidW)}" height="${n(lidH)}" rx="${n(bodyR)}" fill="${c.panel}"/>`,
      `<rect x="${n(lidX + ring / 2)}" y="${n(ring / 2)}" width="${n(lidW - ring)}" height="${n(lidH - ring)}" rx="${n(
        Math.max(0, bodyR - ring / 2),
      )}" fill="none" stroke="${c.chassisEdge}" stroke-width="${n(ring)}"/>`,
      // The chin, a shade lighter at its top edge.
      `<path d="M ${n(lidX + ring)} ${n(lidH - chinH)} h ${n(lidW - ring * 2)} v ${n(
        chinH - bodyR,
      )} a ${n(bodyR)} ${n(bodyR)} 0 0 1 ${n(-bodyR)} ${n(bodyR)} H ${n(lidX + ring + bodyR)} a ${n(bodyR)} ${n(
        bodyR,
      )} 0 0 1 ${n(-bodyR)} ${n(-bodyR)} Z" fill="url(#${uid}chin)"/>`,
      // The screen's own 2px inner border, a touch lighter than the panel.
      `<rect x="${n(m.windowInShellX - 2 * k)}" y="${n(m.windowInShellY - 2 * k)}" width="${n(
        screenW + 4 * k,
      )}" height="${n(m.windowH + 4 * k)}" rx="${n(10 * k)}" fill="${mix(c.panel, "#FFFFFF", 0.02)}"/>`,
    );

    // A camera, centred in the top bezel.
    //
    // There was a notch here, drawn as a tab of panel hanging down over the
    // top of the screen. At full size it read as a black rectangle sitting on
    // the title bar — the panel black and the theme's title bar are two
    // different darks, so the tab had a visible edge and looked like a
    // rendering fault rather than a part of the machine. The bezel is far too
    // shallow to hold a notch honestly, and a notch is a particular
    // manufacturer's signature besides. A camera is neither, and it fits.
    const camR = Math.max(1.1, 1.8 * k);
    over.push(
      `<circle cx="${n(shellW / 2)}" cy="${n(m.windowInShellY / 2)}" r="${n(camR)}" fill="${mix(
        c.panel,
        "#FFFFFF",
        0.22,
      )}"/>`,
      `<circle cx="${n(shellW / 2)}" cy="${n(m.windowInShellY / 2)}" r="${n(camR * 0.45)}" fill="${mix(
        c.panel,
        "#4C6FA5",
        0.5,
      )}"/>`,
    );

    // The base: 24 tall at reference scale, tucked 10 behind the lid.
    const baseH = 24 * k;
    const baseY = lidH - 10 * k;
    const r1 = 2 * k;
    const r2 = 12 * k;
    const deckH = 5 * k;
    over.push(
      /*
       * The deck, and the shadow the lid drops onto it.
       *
       * Straight on you see almost none of a laptop's top surface — five
       * pixels at reference scale — but those five pixels are the difference
       * between a body with a top and a bar with a gradient. The lid's shadow
       * falls across them, which is the only cue in the whole drawing that the
       * screen is standing in front of the base rather than beside it.
       */
      `<path d="M ${n(r1)} ${n(baseY)} H ${n(shellW - r1)} a ${n(r1)} ${n(r1)} 0 0 1 ${n(r1)} ${n(
        r1,
      )} V ${n(baseY + deckH)} H ${n(-r1)} V ${n(baseY + r1)} a ${n(r1)} ${n(r1)} 0 0 1 ${n(r1)} ${n(
        -r1,
      )} Z" fill="url(#${uid}deck)"/>`,
      `<rect x="${n(lidX)}" y="${n(baseY)}" width="${n(lidW)}" height="${n(
        deckH * 0.85,
      )}" fill="#000000" fill-opacity="0.4"/>`,
    );
    over.push(
      `<path d="M 0 ${n(baseY + deckH)} H ${n(shellW)} V ${n(
        baseY + baseH - r2,
      )} a ${n(r2)} ${n(r2)} 0 0 1 ${n(-r2)} ${n(r2)} H ${n(r2)} a ${n(r2)} ${n(r2)} 0 0 1 ${n(-r2)} ${n(
        -r2,
      )} Z" fill="url(#${uid}base)" stroke="${mix(c.chassisDark, "#000000", 0.5)}" stroke-width="${n(1.2 * k)}"/>`,
      // The lit edge between deck and front, the same note the monitor foot
      // ends on.
      `<path d="M ${n(r2)} ${n(baseY + deckH)} H ${n(shellW - r2)}" stroke="${mix(
        c.chassis,
        "#FFFFFF",
        0.3,
      )}" stroke-opacity="0.4" stroke-width="${n(Math.max(0.7, k * 0.8))}" stroke-linecap="round"/>`,
      // The inset shadow along the base's underside.
      `<path d="M 0 ${n(baseY + deckH)} H ${n(shellW)} V ${n(
        baseY + baseH - r2,
      )} a ${n(r2)} ${n(r2)} 0 0 1 ${n(-r2)} ${n(r2)} H ${n(r2)} a ${n(r2)} ${n(r2)} 0 0 1 ${n(-r2)} ${n(
        -r2,
      )} Z" fill="url(#${uid}baseShade)"/>`,
      // The recess you put a thumb in to lift the lid. It was filled lighter
      // than the base, which made it read as a patch stuck on the front; a
      // recess is a hollow, so it takes the shadow it would actually have.
      `<rect x="${n((shellW - 120 * k) / 2)}" y="${n(baseY + deckH)}" width="${n(120 * k)}" height="${n(
        10 * k,
      )}" rx="${n(5 * k)}" fill="${mix(c.chassisDark, "#000000", 0.25)}" fill-opacity="0.38"/>`,
      // and the light catching its lower lip.
      `<path d="M ${n((shellW - 120 * k) / 2 + 8 * k)} ${n(baseY + deckH + 10 * k)} h ${n(104 * k)}" stroke="${mix(
        c.chassis,
        "#FFFFFF",
        0.4,
      )}" stroke-opacity="0.38" stroke-width="${n(Math.max(0.8, k))}" stroke-linecap="round"/>`,
    );

    // The shadow the base casts on whatever it is standing on. This used to be
    // three short dashes, one per foot — but the feet are underneath, so from
    // the front all that is ever visible is the dark line where the metal
    // meets the surface.
    over.push(
      `<rect x="${n(r2)}" y="${n(baseY + baseH - 1.5 * k)}" width="${n(shellW - r2 * 2)}" height="${n(
        1.5 * k,
      )}" fill="${mix(c.chassisDark, "#000000", 0.55)}" fill-opacity="0.6"/>`,
    );
  }

  /*
   * The monitor: a panel, a column and a foot.
   *
   * Simpler than the laptop on purpose. A desk display is an even bezel with
   * no chin and no hinge, so there is nothing here to get wrong except the
   * proportions — and the proportions are the whole of what makes it read as a
   * monitor rather than as a window with a grey border.
   *
   * The stand is drawn first and the panel over it, which is what `overlap`
   * in MONITOR_STAND buys: the top of the column disappears behind the body
   * instead of meeting it on a shared edge.
   */
  const s = standFor(spec);
  if (s) {
    const ring = Math.max(1, 1.5 * k);
    const neckW = screenW * s.neckWidth;
    const neckH = screenW * s.neckHeight;
    const footW = screenW * s.footWidth;
    const footH = screenW * s.footHeight;
    const footR = screenW * s.footRadius;
    const cx = shellW / 2;
    const neckY = lidH - screenW * s.overlap;
    const flareY = neckY + neckH * s.flareAt;
    const baseY = neckY + neckH;
    const nHalf = neckW / 2;
    // The column's half-width where it meets the foot, which is the same as at
    // the top unless the stand tapers.
    const bHalf = (screenW * (s.neckWidthBottom ?? s.neckWidth)) / 2;
    const fHalf = footW / 2;
    const topH = footH * s.footTop;
    const inset = footW * s.footInset;
    // A disc is measured from its own centre line, which is where the flare
    // lands, so half of its face sits above that line and the side below it.
    const discRy = footH * s.footTop;
    const frontH = footH * (1 - s.footTop);

    /*
     * The stand, in one path: a column that sweeps out into its foot.
     *
     * The sweep is two quadratics whose control point sits at the corner the
     * curve is cutting — the standard way to round a join, and here it draws
     * the concave flare every monitor arm has where it meets its base. Drawn
     * as two rectangles instead, which is what this was, the join is a step
     * and the whole thing reads as stacked blocks.
     */
    /*
     * Where the flare lands, and how it beds into the plate.
     *
     * On a slab the column meets a flat top face, so its bottom is a straight
     * line and lands at the plate's own width — where it is invisible, because
     * the face begins at exactly that line. On a disc it lands short of the
     * plate's edge and its bottom is an arc of the column's own footprint,
     * bulging towards the viewer the way a circle resting on a surface does.
     * Drawn flat to full width instead, which is how this started, the column
     * cut a visible chord across the round plate.
     */
    const gHalf = s.flareWidth ? (screenW * s.flareWidth) / 2 : fHalf;
    const bedRy = s.footShape === "disc" ? discRy * (gHalf / fHalf) : 0;
    const bed =
      bedRy > 0
        ? `A ${n(gHalf)} ${n(bedRy)} 0 0 0 ${n(cx + gHalf)} ${n(baseY)}`
        : `H ${n(cx + gHalf)}`;

    const stand =
      `M ${n(cx - nHalf)} ${n(neckY)} L ${n(cx - bHalf)} ${n(flareY)} ` +
      `Q ${n(cx - bHalf)} ${n(baseY)} ${n(cx - gHalf)} ${n(baseY)} ` +
      `${bed} ` +
      `Q ${n(cx + bHalf)} ${n(baseY)} ${n(cx + bHalf)} ${n(flareY)} ` +
      `L ${n(cx + nHalf)} ${n(neckY)} Z`;

    /*
     * Darker than the body it hangs off.
     *
     * The finish names the colour of the *panel*, and a stand painted the same
     * silver was the brightest thing in the picture — a white column with the
     * screenshot balanced on top. Real aluminium below a lit display is in its
     * own shadow. Everything here is mixed well down towards black, and the
     * highlight is a narrow stripe left of centre rather than a broad face.
     */
    const lit = mix(c.chassis, "#000000", 0.3);
    const mid = mix(c.chassisEdge, "#000000", 0.42);
    const deep = mix(c.chassisDark, "#000000", 0.55);

    defs.push(
      // Across the column, not down it: a round-backed extrusion seen head on
      // is bright along one stripe and falls away to both edges.
      `<linearGradient id="${uid}neck" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${deep}"/><stop offset="0.3" stop-color="${lit}"/><stop offset="0.62" stop-color="${mid}"/><stop offset="1" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.72,
      )}"/></linearGradient>`,
      // The top face catches the room; the front face is in the base's own
      // shadow and is the darkest thing in the picture after the panel.
      `<linearGradient id="${uid}footTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.5,
      )}"/><stop offset="1" stop-color="${lit}"/></linearGradient>`,
      `<linearGradient id="${uid}footFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.75,
      )}"/></linearGradient>`,
      // The post is redrawn over its own cast shadow, clipped to itself, so
      // the shadow lands on the base and not up the column.
      `<clipPath id="${uid}clipPost"><path d="${stand}"/></clipPath>`,
      `<filter id="${uid}standBlur" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="${n(
        Math.max(1.2, topH * 0.34),
      )}"/></filter>`,
    );

    // The stand goes in `planted`, not `under`: it stays where it is put
    // when the panel leans. See the note on `Shell`.
    planted.push(
      /*
       * The foot, as two planes rather than one bar.
       *
       * `topH` is the top surface, seen at the shallow angle anything on a
       * desk is seen at, so it is drawn as a trapezoid narrowing towards the
       * back. `frontH` is the front edge, seen straight on, so it is a plain
       * rounded strip. The line where they meet is the whole of the depth:
       * without it the base is a sticker, and the post standing on it is a
       * lolly stick, which is exactly what this looked like.
       */
      ...(s.footShape === "disc"
        ? [
            // A shallow plate seen almost edge-on: an ellipse for the face,
            // and the strip between that ellipse and a copy of it dropped by
            // the plate's thickness for the side. The same two shapes anything
            // cylindrical is drawn with.
            `<ellipse cx="${n(cx)}" cy="${n(baseY)}" rx="${n(fHalf)}" ry="${n(
              discRy,
            )}" fill="url(#${uid}footTop)"/>`,
            `<path d="M ${n(cx - fHalf)} ${n(baseY)} A ${n(fHalf)} ${n(discRy)} 0 0 0 ${n(
              cx + fHalf,
            )} ${n(baseY)} V ${n(baseY + frontH)} A ${n(fHalf)} ${n(discRy)} 0 0 1 ${n(cx - fHalf)} ${n(
              baseY + frontH,
            )} Z" fill="url(#${uid}footFront)"/>`,
            // The lit rim along the plate's leading edge.
            `<path d="M ${n(cx - fHalf)} ${n(baseY)} A ${n(fHalf)} ${n(discRy)} 0 0 0 ${n(cx + fHalf)} ${n(
              baseY,
            )}" fill="none" stroke="${mix(lit, "#FFFFFF", 0.3)}" stroke-opacity="0.5" stroke-width="${n(
              Math.max(0.7, k * 0.8),
            )}"/>`,
          ]
        : [
            // A rectangular plate: a trapezoid for the top surface, narrowing
            // towards the back, and a straight strip for the front edge.
            `<path d="M ${n(cx - fHalf + inset)} ${n(baseY)} H ${n(cx + fHalf - inset)} L ${n(
              cx + fHalf,
            )} ${n(baseY + topH)} H ${n(cx - fHalf)} Z" fill="url(#${uid}footTop)"/>`,
            `<path d="M ${n(cx - fHalf)} ${n(baseY + topH)} H ${n(cx + fHalf)} V ${n(
              baseY + footH - footR,
            )} a ${n(footR)} ${n(footR)} 0 0 1 ${n(-footR)} ${n(footR)} H ${n(
              cx - fHalf + footR,
            )} a ${n(footR)} ${n(footR)} 0 0 1 ${n(-footR)} ${n(-footR)} Z" fill="url(#${uid}footFront)"/>`,
            // The lit edge between the two planes. One pixel, and it is the
            // difference between a slab and a drawing of one.
            `<path d="M ${n(cx - fHalf + footR)} ${n(baseY + topH)} H ${n(cx + fHalf - footR)}" stroke="${mix(
              lit,
              "#FFFFFF",
              0.25,
            )}" stroke-opacity="0.55" stroke-width="${n(Math.max(0.7, k * 0.8))}" stroke-linecap="round"/>`,
          ]),
      // The post, over the base, so the join is a post standing on a surface
      // rather than two shapes meeting at an edge.
      `<path d="${stand}" fill="url(#${uid}neck)"/>`,
      /*
       * The shadow the post drops onto the top face.
       *
       * Blurred, and much fainter than it first was. A hard ellipse at a third
       * opacity did not read as a shadow at all — it read as a hole cut in the
       * base, because a shadow with a crisp edge on a surface this close to
       * the thing casting it is not something the eye has ever seen.
       */
      `<ellipse cx="${n(cx)}" cy="${n(baseY + topH * 0.6)}" rx="${n(Math.max(bHalf, gHalf * 0.9) * 1.35)}" ry="${n(
        topH * 0.62,
      )}" fill="#000000" fill-opacity="0.26" filter="url(#${uid}standBlur)"/>`,
      `<path d="${stand}" fill="url(#${uid}neck)" clip-path="url(#${uid}clipPost)"/>`,
      // The dark line where the foot meets the surface, the same note the
      // laptop base ends on. It follows the plate's own leading edge, so on a
      // disc it is a curve and on a slab it is a rule.
      s.footShape === "disc"
        ? `<path d="M ${n(cx - fHalf + 1)} ${n(baseY + frontH)} A ${n(fHalf)} ${n(discRy)} 0 0 0 ${n(
            cx + fHalf - 1,
          )} ${n(baseY + frontH)}" fill="none" stroke="#000000" stroke-opacity="0.5" stroke-width="${n(
            Math.max(1, k),
          )}"/>`
        : `<rect x="${n(cx - fHalf + footR)}" y="${n(baseY + footH - Math.max(1, k))}" width="${n(
            footW - footR * 2,
          )}" height="${n(Math.max(1, k))}" fill="#000000" fill-opacity="0.55"/>`,
    );

    under.push(
      /*
       * The panel, in three layers rather than one.
       *
       * A monitor's front is not a single black slab. There is a chassis
       * frame in whatever the body is finished in, a black mask belonging to
       * the panel inside that, and the glass inside that again — and the two
       * joins are what give the thing depth. Drawn as one rectangle with a
       * hairline round it, which is what this was, it reads as a border on a
       * div: correct proportions, no material.
       */
      `<rect x="${n(lidX)}" y="0" width="${n(lidW)}" height="${n(lidH)}" rx="${n(bodyR)}" fill="url(#${uid}body)"/>`,
      // The outer frame, catching light along the top and losing it at the
      // bottom, which is where a lit room puts it.
      `<rect x="${n(lidX + ring / 2)}" y="${n(ring / 2)}" width="${n(lidW - ring)}" height="${n(
        lidH - ring,
      )}" rx="${n(Math.max(0, bodyR - ring / 2))}" fill="none" stroke="url(#${uid}rim)" stroke-width="${n(ring)}"/>`,
      // The panel's own black mask, set in from the chassis.
      `<rect x="${n(m.windowInShellX - 3.2 * k)}" y="${n(m.windowInShellY - 3.2 * k)}" width="${n(
        screenW + 6.4 * k,
      )}" height="${n(m.windowH + 6.4 * k)}" rx="${n(6 * k)}" fill="${mix(c.panel, "#000000", 0.45)}"/>`,
      // The hairline where the mask meets the glass. Half a pixel of light is
      // the whole difference between a screen set into something and a
      // rectangle painted on it.
      `<rect x="${n(m.windowInShellX - 1 * k)}" y="${n(m.windowInShellY - 1 * k)}" width="${n(
        screenW + 2 * k,
      )}" height="${n(m.windowH + 2 * k)}" rx="${n(4 * k)}" fill="none" stroke="${mix(
        c.panel,
        "#FFFFFF",
        0.14,
      )}" stroke-width="${n(Math.max(0.6, k * 0.7))}"/>`,
    );

    defs.push(
      // The body: a shade lighter at the top than at the bottom.
      `<linearGradient id="${uid}body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(
        c.panel,
        "#FFFFFF",
        0.09,
      )}"/><stop offset="0.5" stop-color="${c.panel}"/><stop offset="1" stop-color="${mix(
        c.panel,
        "#000000",
        0.3,
      )}"/></linearGradient>`,
      // The frame: the finish, brightest along the top edge.
      `<linearGradient id="${uid}rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(
        c.chassisEdge,
        "#FFFFFF",
        0.25,
      )}"/><stop offset="0.45" stop-color="${c.chassisEdge}"/><stop offset="1" stop-color="${mix(
        c.chassisDark,
        "#000000",
        0.4,
      )}"/></linearGradient>`,
    );

    /*
     * What is in the bezel, which is most of what tells the three apart.
     *
     * A camera over the screen and a power light under it are the two things
     * a monitor's front can have, and which it has says what kind of monitor
     * it is. Drawing a camera on all three made them one monitor at three
     * sizes.
     */
    if (spec.bezelMark === "camera") {
      const camR = Math.max(0.8, 1.2 * k);
      over.push(
        `<circle cx="${n(cx)}" cy="${n(m.windowInShellY / 2)}" r="${n(camR)}" fill="${mix(
          c.panel,
          "#FFFFFF",
          0.3,
        )}"/>`,
        `<circle cx="${n(cx)}" cy="${n(m.windowInShellY / 2)}" r="${n(camR * 0.45)}" fill="${mix(
          c.panel,
          "#4C6FA5",
          0.45,
        )}"/>`,
      );
    } else if (spec.bezelMark === "power-led") {
      // Off-centre, because that is where it is: beside the power button on
      // the right of the chin, not centred like a logo.
      const ledR = Math.max(0.7, 1.1 * k);
      const ledY = lidH - m.bezel.bottom / 2;
      over.push(
        `<circle cx="${n(lidX + lidW - m.bezel.side - 14 * k)}" cy="${n(ledY)}" r="${n(
          ledR,
        )}" fill="#9BE8B8" fill-opacity="0.55"/>`,
      );
    }
  }

  return { defs: defs.join(""), under: under.join(""), over: over.join(""), planted: planted.join("") };
}

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

export type FontFaceSpec = { url: string; weight: number; italic: boolean };

export function requiredFaces(groups: GroupBox[], snippet: Snippet): FontFaceSpec[] {
  const font = monoFont(snippet.font);
  let bold = false;
  let italic = false;
  for (const g of groups) {
    for (const line of g.lines) {
      for (const piece of line.pieces) {
        if (piece.bold) bold = true;
        if (piece.italic) italic = true;
      }
    }
  }
  const faces: FontFaceSpec[] = [{ url: `/fonts/${font.id}-400-normal.woff2`, weight: 400, italic: false }];
  if (font.weights.includes(700)) faces.push({ url: `/fonts/${font.id}-700-normal.woff2`, weight: 700, italic: false });
  if (italic && font.italic) faces.push({ url: `/fonts/${font.id}-400-italic.woff2`, weight: 400, italic: true });
  if (bold && italic && font.italic && font.weights.includes(700)) {
    faces.push({ url: `/fonts/${font.id}-700-italic.woff2`, weight: 700, italic: true });
  }
  return faces;
}

async function fontStyleMarkup(groups: GroupBox[], snippet: Snippet, options: SvgOptions): Promise<string> {
  const font = monoFont(snippet.font);
  if (!options.embedFonts || !options.loadFont) return "";

  const faces = requiredFaces(groups, snippet);
  const rules = await Promise.all(
    faces.map(async (f) => {
      try {
        const b64 = await options.loadFont!(f.url);
        return `@font-face{font-family:'${font.family}';font-weight:${f.weight};font-style:${
          f.italic ? "italic" : "normal"
        };src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
      } catch {
        return "";
      }
    }),
  );

  // The chrome is set in the UI face. An export has to carry it too, or the
  // tab labels fall back to whatever the viewer has installed.
  const ui = await options
    .loadFont("/fonts/ui-400.woff2")
    .then((b64) => `@font-face{font-family:'CS UI';font-weight:400;src:url(data:font/woff2;base64,${b64}) format('woff2');}`)
    .catch(() => "");

  return [...rules, ui].filter(Boolean).join("");
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

export type RenderInput = {
  snippet: Snippet;
  paneLines: PaneLines[];
  palette: ChromePalette;
};

export type RenderedSvg = { svg: string; width: number; height: number; metrics: Metrics };

export async function renderSvg(input: RenderInput, options: SvgOptions = { embedFonts: false }): Promise<RenderedSvg> {
  const { snippet, paneLines } = input;
  // Glass is a property of the window's surfaces, so it is applied once here
  // and every part of the chrome draws itself translucent without knowing.
  const p = glassify(input.palette, snippet.glass);
  const m = measure(snippet, paneLines);
  const font = monoFont(snippet.font);
  const uid = options.uid ?? "cs";

  const bg = getBackground(snippet.background);
  const bgDef =
    options.transparent || snippet.background === "none"
      ? { defs: "", body: "" }
      : backgroundSvg(bg, m.width, m.height, `${uid}b`, { image: snippet.backgroundImage || undefined });

  const shadow = SHADOW_EXTENT[snippet.shadow];
  const defs: string[] = [bgDef.defs];

  if (shadow) {
    defs.push(
      `<filter id="${uid}s" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="${n(
        shadow.dy,
      )}" stdDeviation="${n(shadow.blur / 2)}" flood-color="#000000" flood-opacity="${n(shadow.opacity)}"/></filter>`,
    );
  }

  /*
   * Everything inside the window is clipped to its rounded rectangle.
   *
   * On a device the window is not a window, it is the screen — so the corner
   * it is cut to is the screen's, not the one the corner-radius control sets.
   * A phone screen is rounded by about a quarter of its own width; clipping
   * the content to twelve pixels inside it left the code sitting in a hard
   * rectangle with the display curving away around each corner, which is
   * exactly the join nobody would see on a real handset.
   */
  const screenRadius = deviceSpecFor(snippet.device).screenRatio !== null
    ? m.windowW * deviceSpecFor(snippet.device).screenRadius
    : snippet.radius;
  defs.push(
    `<clipPath id="${uid}c"><rect width="${n(m.windowW)}" height="${n(m.windowH)}" rx="${n(screenRadius)}"/></clipPath>`,
  );

  // --- The window ----------------------------------------------------------
  /*
   * A screenshot, where the editor would be.
   *
   * Everything around it is untouched: the same clip, the same sheen, the same
   * inset hairline, the same device shell, the same canvas, lean, reflection
   * and export. That is the whole reason this feature is small. The window was
   * never "the code", it was a rectangle, and a rectangle does not care.
   *
   * Fitted or filled, never stretched.
   *
   * With no device the window was measured from the image's own proportions a
   * moment ago, so fitting and filling are the same thing. With one they are
   * not: a phone screen is 19.5:9 and a monitor is 16:9 whatever is put on
   * them, so `screenFor` grows the screen to that shape and anything told to
   * fill it is distorted to match. A wide screenshot on a phone came out
   * stretched tall; a tall one on a monitor came out squashed.
   *
   * So `shotFit` chooses between covering the screen and losing the
   * overflowing edges, or showing all of it with the screen visible around it.
   * What it never does is squash: a distorted screenshot is wrong in a way the
   * person looking at it cannot see, where a cropped or a letterboxed one is
   * obvious and fixable in a click.
   */
  const windowInner = [
    `<rect width="${n(m.windowW)}" height="${n(m.windowH)}" fill="${p.editorBg}"/>`,
    titleBar(snippet, m, p),
    browserBar(snippet, m, p),
    navBar(snippet, m, p),
    activityBar(snippet, m, p),
    explorer(snippet, m, p),
    ...m.groups.flatMap((g) => [tabStrip(g, snippet, p), breadcrumb(g, snippet, p), codeBody(g, snippet, m, p)]),
    // Hairlines between split groups.
    ...m.groups.slice(1).map((g) =>
      snippet.split === "row"
        ? `<path d="M ${n(g.box.x - 0.5)} ${n(g.box.y)} V ${n(g.box.y + g.box.h)}" stroke="${p.border}" stroke-width="1"/>`
        : `<path d="M ${n(g.box.x)} ${n(g.box.y - 0.5)} H ${n(g.box.x + g.box.w)}" stroke="${p.border}" stroke-width="1"/>`,
    ),
    statusBar(snippet, m, p),
    langBadge(snippet, m, p),
  ].join("");

  const sheen = windowSheen(snippet, m, uid, screenRadius);
  if (sheen.defs) defs.push(sheen.defs);

  const windowGroup =
    `<g clip-path="url(#${uid}c)">${windowInner}</g>` +
    sheen.body +
    (snippet.inset
      ? `<rect x="0.5" y="0.5" width="${n(m.windowW - 1)}" height="${n(m.windowH - 1)}" rx="${n(
          Math.max(0, screenRadius - 0.5),
        )}" fill="none" stroke="${p.dark ? "#ffffff" : "#000000"}" stroke-opacity="${p.dark ? 0.11 : 0.1}"/>`
      : "");

  // --- The shell around it --------------------------------------------------
  const shell = deviceShell(snippet, m, uid);
  if (shell.defs) defs.push(shell.defs);
  const assembly =
    `<g transform="translate(${n(m.windowInShellX)} ${n(m.windowInShellY)})">${windowGroup}</g>`;

  const tilt = TILT_BY_ID.get(snippet.tilt) ?? TILT_BY_ID.get("flat")!;

  /*
   * The lean, applied to the part of the machine that actually leans.
   *
   * With no planted part — a bare window, a browser, a phone, a laptop — the
   * whole thing leans together, about its own centre, exactly as before.
   *
   * With one, the stand stays put and the panel turns about the top of it.
   * `lidH` is the panel's bottom edge, which is where the stand meets it, so
   * that point is the hinge. The result is a monitor doing the one thing a
   * monitor can do, instead of a whole machine sliding sideways through the
   * air while its base stayed square to the viewer.
   */
  const leaning = shell.planted
    ? `<g transform="${tiltTransform(tilt, m.shellW, m.shellH, snippet.rotate, {
        x: m.shellW / 2,
        y: m.lidH,
      })}">${shell.under + assembly + shell.over}</g>`
    : shell.under + assembly + shell.over;

  defs.push(`<g id="${uid}w">${shell.planted}${leaning}</g>`);

  // --- Reflection ----------------------------------------------------------
  /*
   * The reflection fades over exactly the band the canvas reserved for it, so
   * the fade finishes before the picture's edge rather than being cut by it.
   *
   * It is also blurred, and the window gets a contact shadow where it meets
   * the floor. A sharp mirrored copy reads as a mirrored copy; a real surface
   * scatters what it reflects, and anything standing on one is darkest right
   * where it touches. Those two details are the whole difference between
   * "there is a second window upside down" and "this is standing on
   * something".
   */
  const reflectionH = reflectionDepth(m.shellH, snippet.reflection);
  let reflection = "";
  if (reflectionH > 0) {
    const fadeId = `${uid}r`;
    defs.push(
      `<filter id="${fadeId}b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${n(
        1 + snippet.reflection * 2.5,
      )}"/></filter>`,
      /*
       * A lit pool of floor, and the contact shadow that falls on it.
       *
       * The shadow used to be drawn straight onto the canvas, and on a canvas
       * this dark it did nothing: black at half opacity over a near-black
       * background is the same near-black. So the control reserved space,
       * spent it, and showed nothing — which is why "Standing on" looked
       * broken rather than subtle.
       *
       * The fix is the one every good mockup uses: do not put the shadow on
       * the backdrop, put a lit surface under the object first and let the
       * shadow fall on *that*. A shadow is only ever visible as light that is
       * missing, so there has to be light there to miss.
       *
       * The pool is wide and very flat, as a pool of light on a floor seen
       * almost edge-on is. The shadow is flatter still and much tighter,
       * because anything standing on a surface is darkest exactly where it
       * touches and loses that within a few centimetres.
       */
      `<radialGradient id="${fadeId}p" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity="${n(
        0.1 * snippet.reflection,
      )}"/><stop offset="0.55" stop-color="#FFFFFF" stop-opacity="${n(
        0.035 * snippet.reflection,
      )}"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>`,
      `<radialGradient id="${fadeId}c" cx="50%" cy="50%" r="55%"><stop offset="0" stop-color="#000000" stop-opacity="${n(
        0.62 * snippet.reflection,
      )}"/><stop offset="0.45" stop-color="#000000" stop-opacity="${n(
        0.22 * snippet.reflection,
      )}"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>`,
      `<filter id="${fadeId}cb" x="-30%" y="-120%" width="160%" height="340%"><feGaussianBlur stdDeviation="${n(
        Math.max(2, reflectionH * 0.07),
      )}"/></filter>`,
    );
    defs.push(
      `<linearGradient id="${fadeId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${n(
        // Was half, which at the middle of the slider came out as a smear
        // nobody could see against a canvas — a control that reserved space
        // and then spent it on nothing.
        snippet.reflection * 0.85,
      )}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
      `<mask id="${fadeId}m"><rect y="${n(m.shellH)}" width="${n(m.shellW)}" height="${n(
        reflectionH,
      )}" fill="url(#${fadeId})"/></mask>`,
    );
    /*
     * In the order a photograph has them: the floor, then what it reflects,
     * then the dark where the object meets it.
     *
     * The contact shadow last and on top matters. Underneath the reflection it
     * is a smudge behind glass; over it, it does the one job it has, which is
     * to stop the object and its mirror image reading as one continuous
     * thing floating in space.
     */
    reflection =
      /*
       * The lit floor: the lower half of an ellipse, not a whole one.
       *
       * A full ellipse centred on the floor line puts half of itself above
       * that line, which is inside the device — so the first version drew a
       * bright lens across the bottom of the screen, as though a torch were
       * shining out of the desk. A floor has nothing above the floor.
       */
      `<path d="M ${n(m.shellW / 2 - m.shellW * 0.72)} ${n(m.shellH)} A ${n(m.shellW * 0.72)} ${n(
        reflectionH * 1.05,
      )} 0 0 0 ${n(m.shellW / 2 + m.shellW * 0.72)} ${n(m.shellH)} Z" fill="url(#${fadeId}p)"/>` +
      /*
       * What it reflects, mirrored about the object's own bottom edge — with
       * nothing in between.
       *
       * This is the whole of why it did not read as standing on anything.
       * There used to be a six-pixel gap here, on the reasoning that a little
       * separation looks tidier. It does not: a reflection that starts six
       * pixels below the object is not a reflection, it is a second picture
       * underneath one, and the eye reads the space between them as air. Every
       * tool that gets this right says the same thing about it — the mockup
       * "meets its reflection all along its bottom edge" — and the moment the
       * two touch, the object is on a floor instead of above one.
       */
      /*
       * The mask goes on an outer group with no transform of its own.
       *
       * This is not tidiness, it is correctness, and it is why the reflection
       * was invisible rather than merely faint. A `mask` is resolved in the
       * user space established *by the element it sits on* — so with the mask
       * and the flip on the same group, the mask rectangle running from the
       * contact line downwards was interpreted in flipped coordinates and
       * covered the region running *upwards* from that line, which is where
       * the device is and where the mirror image is not. It masked away
       * everything it was meant to reveal.
       *
       * Splitting them leaves the mask in screen space, where the numbers
       * mean what they say.
       */
      `<g mask="url(#${fadeId}m)">` +
      `<g filter="url(#${fadeId}b)" transform="translate(0 ${n(m.shellH * 2)}) scale(1 -1)">` +
      `<use href="#${uid}w"/></g></g>` +
      /*
       * The dark where it touches, straddling the contact line.
       *
       * Centred *on* the line rather than below it, because the darkness where
       * an object meets a surface is on both: the last millimetres of the
       * object are in their own shadow too. An ellipse sitting entirely below
       * the line draws a separate dark band, which is the gap all over again.
       */
      `<ellipse cx="${n(m.shellW / 2)}" cy="${n(m.shellH)}" rx="${n(m.shellW * 0.42)}" ry="${n(
        Math.max(4, reflectionH * 0.14),
      )}" fill="url(#${fadeId}c)" filter="url(#${fadeId}cb)"/>`;
  }

  const stageW = m.shellW;
  const stageH = m.shellH + reflectionH;

  // Already applied to the panel alone when something is planted, so the
  // outer group must not apply it a second time.
  const stageTilt = shell.planted
    ? ""
    : ` transform="${tiltTransform(tilt, stageW, stageH, snippet.rotate)}"`;

  const stage =
    `<g transform="translate(${n(m.shellX)} ${n(m.shellY)})">` +
    `<g${stageTilt}>` +
    `<g${shadow ? ` filter="url(#${uid}s)"` : ""}><use href="#${uid}w"/></g>` +
    reflection +
    `</g></g>`;

  const fontCss = await fontStyleMarkup(m.groups, snippet, options);

  const sizeAttrs =
    options.scale !== undefined
      ? ` width="${Math.round(m.width * options.scale)}" height="${Math.round(m.height * options.scale)}"`
      : ` width="${m.width}" height="${m.height}"`;

  const ligatures = snippet.ligatures && font.ligatures;

  const light = canvasLight(snippet, m, uid);
  const vignette = canvasVignette(snippet, m, uid);
  const grain = canvasGrain(snippet, m, uid, Boolean(options.transparent) || snippet.background === "none");
  for (const layer of [light, vignette, grain]) if (layer.defs) defs.push(layer.defs);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"${sizeAttrs} viewBox="0 0 ${m.width} ${m.height}" ` +
    `font-family="'${font.family}', ui-monospace, SFMono-Regular, Menlo, monospace" ` +
    `font-size="${n(snippet.fontSize)}" ` +
    `style="--cs-ui: 'CS UI', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-variant-ligatures:${
      ligatures ? "contextual" : "none"
    }" ` +
    `font-feature-settings="${ligatures ? "'calt' 1, 'liga' 1" : "'calt' 0, 'liga' 0"}">` +
    (fontCss ? `<style>${fontCss}</style>` : "") +
    `<defs>${defs.join("")}</defs>` +
    bgDef.body +
    light.body +
    stage +
    vignette.body +
    grain.body +
    signature(snippet, m, p) +
    credit(snippet, m, p) +
    `</svg>`;

  return { svg, width: m.width, height: m.height, metrics: m };
}

/**
 * The light, the vignette and the grain: three layers over the canvas.
 *
 * These are what the screenshot tools all have and this did not, and between
 * them they are most of the difference between a picture that looks
 * photographed and one that looks generated. A flat gradient with a window
 * on it has no light in it, nothing for the window's edge to catch, no
 * falloff at the frame and no surface texture — so it reads as artwork
 * assembled out of shapes, which is exactly what it is.
 *
 * The light is one source with a direction, and that direction is shared: the
 * same angle places the wash on the canvas and decides which edge of the
 * window is lit. Two separate controls would let somebody light the backdrop
 * from the left and the window from the right, which is the kind of freedom
 * that only produces mistakes.
 */
function lightCentre(angle: number): { x: number; y: number } {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: 50 + Math.cos(rad) * 34, y: 50 + Math.sin(rad) * 34 };
}

function canvasLight(snippet: Snippet, m: Metrics, uid: string): { defs: string; body: string } {
  if (snippet.light <= 0) return { defs: "", body: "" };
  const c = lightCentre(snippet.lightAngle);
  return {
    defs:
      `<radialGradient id="${uid}lt" cx="${n(c.x)}%" cy="${n(c.y)}%" r="78%">` +
      `<stop offset="0" stop-color="#ffffff" stop-opacity="${n(snippet.light * 0.42)}"/>` +
      `<stop offset="0.45" stop-color="#ffffff" stop-opacity="${n(snippet.light * 0.12)}"/>` +
      `<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>` +
      `</radialGradient>`,
    body: `<rect width="${m.width}" height="${m.height}" fill="url(#${uid}lt)"/>`,
  };
}

/** The lit edge of the window: a hairline on the side the light falls on. */
function windowSheen(snippet: Snippet, m: Metrics, uid: string, radius: number): { defs: string; body: string } {
  if (snippet.light <= 0) return { defs: "", body: "" };
  const rad = ((snippet.lightAngle - 90) * Math.PI) / 180;
  // The gradient runs from the lit side to the far side of the window.
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  return {
    defs:
      `<linearGradient id="${uid}sh" x1="${n(x1)}%" y1="${n(y1)}%" x2="${n(100 - x1)}%" y2="${n(100 - y1)}%">` +
      `<stop offset="0" stop-color="#ffffff" stop-opacity="${n(Math.min(0.7, snippet.light * 0.75))}"/>` +
      `<stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/>` +
      `</linearGradient>`,
    body:
      `<rect x="0.75" y="0.75" width="${n(m.windowW - 1.5)}" height="${n(m.windowH - 1.5)}" rx="${n(
        Math.max(0, radius - 0.75),
      )}" fill="none" stroke="url(#${uid}sh)" stroke-width="1.5"/>`,
  };
}

function canvasVignette(snippet: Snippet, m: Metrics, uid: string): { defs: string; body: string } {
  if (snippet.vignette <= 0) return { defs: "", body: "" };
  return {
    defs:
      `<radialGradient id="${uid}vg" cx="50%" cy="50%" r="72%">` +
      `<stop offset="0.45" stop-color="#000000" stop-opacity="0"/>` +
      `<stop offset="1" stop-color="#000000" stop-opacity="${n(snippet.vignette * 0.62)}"/>` +
      `</radialGradient>`,
    body: `<rect width="${m.width}" height="${m.height}" fill="url(#${uid}vg)"/>`,
  };
}

/**
 * Film grain.
 *
 * Generated with `feTurbulence` rather than a tiled image, so it stays grain
 * at any export scale instead of becoming visible repeating tiles — the same
 * reason every background here is drawn rather than bundled.
 */
function canvasGrain(snippet: Snippet, m: Metrics, uid: string, transparent: boolean): { defs: string; body: string } {
  // Over a transparent export the noise would be the only thing in the file,
  // which is not grain, it is dirt.
  if (snippet.grain <= 0 || transparent) return { defs: "", body: "" };
  return {
    defs:
      `<filter id="${uid}gr" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" result="n"/>` +
      `<feColorMatrix in="n" type="saturate" values="0"/>` +
      `</filter>`,
    body: `<rect width="${m.width}" height="${m.height}" filter="url(#${uid}gr)" opacity="${n(
      snippet.grain * 0.22,
    )}" style="mix-blend-mode:overlay"/>`,
  };
}

function langBadge(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (!snippet.langBadge) return "";
  const pane = snippet.panes[0];
  if (!pane) return "";
  const label = languageLabel(pane.lang).toUpperCase();
  const fs = snippet.fontSize * 0.68;
  const y = m.windowH - m.statusBarH - fs * 1.1;
  return uiText(m.windowW - snippet.fontSize * 1.4, y, label, fs, p.editorFg, ' text-anchor="end" opacity="0.32" letter-spacing="0.14em"');
}

function signature(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  const text = snippet.signature.trim();
  if (!text || snippet.padding < 26) return "";

  const bg = getBackground(snippet.background);
  const onDark = bg.prefers ? bg.prefers === "dark" : p.dark;
  const fs = Math.max(11, snippet.fontSize * 0.8);
  const inset = Math.min(snippet.padding * 0.5, 24);

  return uiText(
    m.width - inset,
    m.height - inset,
    text,
    fs,
    onDark ? "#ffffff" : "#17181C",
    ' text-anchor="end" opacity="0.45"',
  );
}

/**
 * The Codeshots mark, in the corner of the export.
 *
 * Bottom left, because a signature is bottom right and the two must never
 * collide — somebody's handle is theirs and takes the better corner.
 *
 * It is the wordmark's own glyph rather than a word on its own: three crop
 * marks around a filled square, the same shape as the favicon and the header,
 * so a reader who has seen the product recognises it and a reader who has not
 * has something to search for. Drawn at the same opacity as a signature,
 * which is quiet enough to stay out of the picture and solid enough to survive
 * a feed's recompression.
 *
 * Skipped when the canvas has no margin to put it in: at padding below 26 the
 * only place left is on top of the code, and a mark that damages the picture
 * is a mark people turn off.
 */
function credit(snippet: Snippet, m: Metrics, p: ChromePalette): string {
  if (!snippet.credit || snippet.padding < 26) return "";

  const bg = getBackground(snippet.background);
  const onDark = bg.prefers ? bg.prefers === "dark" : p.dark;
  const ink = onDark ? "#ffffff" : "#17181C";

  const fs = Math.max(10, snippet.fontSize * 0.72);
  const inset = Math.min(snippet.padding * 0.5, 24);
  const size = fs * 1.15;
  const x = inset;
  const baseline = m.height - inset;
  const top = baseline - size * 0.82;
  const u = size / 20;

  return (
    // Marked so the geometry sweep can find it: it is the one thing drawn on
    // the bare canvas that is not a direct text child of the root.
    `<g data-cs="credit" opacity="0.42">` +
    // Three corners of a crop frame, open at the bottom right — the same gap
    // the snippet sits in on the wordmark.
    `<g fill="none" stroke="${ink}" stroke-width="${n(1.6 * u)}" stroke-linecap="square">` +
    `<path d="M ${n(x + u)} ${n(top + 6 * u)} V ${n(top + u)} h ${n(5 * u)}"/>` +
    `<path d="M ${n(x + 19 * u)} ${n(top + 6 * u)} V ${n(top + u)} h ${n(-5 * u)}"/>` +
    `<path d="M ${n(x + u)} ${n(top + 14 * u)} V ${n(top + 19 * u)} h ${n(5 * u)}"/>` +
    `</g>` +
    `<rect x="${n(x + 6.5 * u)}" y="${n(top + 6.5 * u)}" width="${n(7 * u)}" height="${n(7 * u)}" fill="#CE3B1E"/>` +
    uiText(x + size + fs * 0.5, baseline, "Codeshots", fs, ink) +
    `</g>`
  );
}

export { mix };
