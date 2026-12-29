import type { ThemedToken } from "shiki";
import { editorStyle } from "../editors";
import { monoFont } from "../fonts";
import {
  TILT_BY_ID,
  bezelFor,
  device as deviceSpec,
  laptopBaseHeight,
  laptopBaseOverhang,
  monitorStandHeight,
  screenFor,
  transformedBounds,
} from "../frames";
import { FRAME_RATIOS, type LineMark, type Pane, type Snippet, focusActive } from "../snippet";

/**
 * Where everything goes, worked out as arithmetic.
 *
 * Because every face Codeshots ships is true monospace with a known advance
 * width, the position of every glyph is a multiplication rather than a
 * measurement. That one fact is what makes the renderer honest: the same
 * numbers come out in the editor, on the server and inside an exported file, so
 * the preview is not an approximation of the export — it is the export, drawn
 * at a different scale.
 *
 * It also means there is no html-to-canvas step anywhere, which is where every
 * other tool of this kind loses fidelity: no missing webfont, no dropped
 * shadow, no 1px drift between what somebody saw and what they downloaded.
 */

// ---------------------------------------------------------------------------
// Text measurement
// ---------------------------------------------------------------------------

/** Columns a character occupies. East Asian and emoji glyphs take two. */
export function charWidth(cp: number): number {
  if (cp === 9) return -1; // tab, resolved against tabSize by the caller
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  ) {
    return 2;
  }
  return 1;
}

/** Column width of a string, resolving tabs against `tabSize`. */
export function columnsOf(text: string, tabSize: number, startColumn = 0): number {
  let col = startColumn;
  for (const ch of text) {
    const w = charWidth(ch.codePointAt(0)!);
    col += w === -1 ? tabSize - (col % tabSize) : w;
  }
  return col - startColumn;
}

export type Piece = {
  text: string;
  col: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
};

export type RenderLine = {
  /** Number printed in the gutter, or null for a wrapped continuation. */
  number: number | null;
  pieces: Piece[];
  mark?: LineMark;
  /** Dimmed because other lines are focused. */
  dimmed: boolean;
  continuation: boolean;
  /** Leading whitespace in columns, used to draw indent guides. */
  indent: number;
};

const BOLD = 1;
const ITALIC = 2;
const UNDERLINE = 4;

function expandTabs(text: string, tabSize: number, startColumn: number): string {
  if (!text.includes("\t")) return text;
  let out = "";
  let col = startColumn;
  for (const ch of text) {
    if (ch === "\t") {
      const pad = tabSize - (col % tabSize);
      out += " ".repeat(pad);
      col += pad;
    } else {
      out += ch;
      col += charWidth(ch.codePointAt(0)!);
    }
  }
  return out;
}

/**
 * Where a line may be broken, if it must be broken somewhere.
 *
 * A space was the only break this knew about, which is fine for prose and
 * wrong for code: `.buttonStyle(.borderedProminent)` contains no space at all,
 * so on a narrow pane it was cut in the middle of a word and the reader was
 * left to reassemble an identifier across two rows.
 *
 * These are the two lists every editor keeps — break *after* a closer or a
 * separator, break *before* an opener — plus the leading dot of a method
 * chain, which is where a person writing the line by hand would have put the
 * newline themselves.
 */
const BREAK_AFTER = new Set([" ", "\t", ")", "}", "]", ",", ";", "&", "|", "?", ">"]);
const BREAK_BEFORE = new Set(["(", "[", "{", "."]);

/** The last break opportunity at or before `idx`, or -1 if there is none. */
function breakOpportunity(flat: string, idx: number): number {
  for (let i = Math.min(idx, flat.length); i > 0; i--) {
    const before = flat[i - 1];
    if (BREAK_AFTER.has(before)) return i;
    const at = flat[i];
    if (at !== undefined && BREAK_BEFORE.has(at)) return i;
  }
  return -1;
}

/**
 * Split a run of pieces at `limit` columns, carrying the remainder onto a new
 * row. Wrapping breaks at the nearest sensible point within reach of the
 * limit, and mid-token otherwise, which is what an editor does and what a
 * reader expects.
 */
function wrapPieces(pieces: Piece[], limit: number, indent: number): Piece[][] {
  const rows: Piece[][] = [];
  let pending = pieces;
  let offset = 0;
  let firstRow = true;

  while (pending.length > 0) {
    const budget = Math.max(8, limit - (firstRow ? 0 : indent));
    const end = offset + budget;
    const last = pending[pending.length - 1];
    const lineEnd = last.col + columnsOf(last.text, 1, last.col);

    if (lineEnd <= end) {
      rows.push(pending.map((p) => ({ ...p, col: p.col - offset + (firstRow ? 0 : indent) })));
      break;
    }

    let breakAt = end;
    const flat = pending.map((p) => p.text).join("");
    const flatStart = pending[0].col;
    const idx = end - flatStart;
    if (idx > 0 && idx <= flat.length) {
      // Within reach, or not at all. A break opportunity half a line back
      // leaves a ragged stub and is worse than cutting the token.
      const at = breakOpportunity(flat, idx);
      if (at > 0 && idx - at < budget * 0.35) breakAt = flatStart + at;
    }

    const head: Piece[] = [];
    const tail: Piece[] = [];
    for (const p of pending) {
      const pEnd = p.col + columnsOf(p.text, 1, p.col);
      if (pEnd <= breakAt) head.push(p);
      else if (p.col >= breakAt) tail.push(p);
      else {
        const cut = breakAt - p.col;
        head.push({ ...p, text: p.text.slice(0, cut) });
        tail.push({ ...p, text: p.text.slice(cut), col: breakAt });
      }
    }

    rows.push(head.map((p) => ({ ...p, col: p.col - offset + (firstRow ? 0 : indent) })));
    if (tail.length === 0) break;
    pending = tail;
    offset = breakAt - (firstRow ? 0 : indent);
    firstRow = false;
  }

  return rows.length > 0 ? rows : [[]];
}

function leadingIndent(pieces: Piece[]): number {
  const flat = pieces.map((p) => p.text).join("");
  return flat.match(/^\s*/)?.[0].length ?? 0;
}

/**
 * Where this pane's lines actually wrap, once the layout has had its say.
 *
 * A pane's own `wrapAt` is a statement about one pane. Side by side, two of
 * them are a statement about the picture: eighty columns each plus a divider
 * is a window twice as wide as a single file's, and since the picture is
 * usually looked at at a fixed width, that halves the size of the type. The
 * whole reason for a split is comparing two pieces of code, which is hard to
 * do when neither can be read.
 *
 * So a row split gets a narrower wrap per pane, chosen so the pair comes out
 * near the width one unsplit pane would have had — the picture grows downwards
 * instead, which costs nothing, rather than sideways, which costs legibility.
 * A column split stacks already and
 * needs none of this. Nought still means "do not wrap", in a split or out of
 * one: it was asked for explicitly and this is not the place to overrule it.
 */
export function effectiveWrap(pane: Pane, snippet: Snippet, paneCount: number): number {
  if (pane.wrapAt <= 0) return 0;
  if (snippet.split !== "row" || paneCount < 2) return pane.wrapAt;
  /*
   * Columns of one listing keep their own wrap.
   *
   * The narrowing below exists for panes holding different files, where the
   * window gets wider with every pane and the wrap is what keeps the total
   * sane. Columns are the opposite trade: somebody has deliberately spent
   * width to buy height back, and rewrapping at a third of the columns hands
   * the height straight back — four hundred lines split three ways came out
   * barely shorter than it started, because every line had become two.
   */
  if (oneListing(snippet.panes)) return pane.wrapAt;
  return Math.max(32, Math.min(pane.wrapAt, Math.floor(80 / paneCount)));
}

/**
 * Whether these panes are one file running across them, rather than several.
 *
 * Derived rather than flagged, because it is already written down: a column
 * starts at the line its neighbour stopped at, which is exactly what makes the
 * gutter numbers carry on across the break. Nothing else produces that
 * chain, and a pane that is genuinely a different file has no reason to.
 */
export function oneListing(panes: Pane[]): boolean {
  if (panes.length < 2) return false;
  for (let i = 1; i < panes.length; i++) {
    const before = panes[i - 1];
    if (panes[i].startLine !== before.startLine + before.code.split("\n").length) return false;
  }
  return true;
}

/**
 * Which rendered row the cursor is on.
 *
 * One answer, used by everything that draws a cursor. The gutter's relative
 * numbers counted from here already; the statusline was reporting the line
 * *count* instead, so a Vim window showed the cursor on line 9 and said 16:1
 * underneath it. Those are the two places a Vim user looks first.
 *
 * A focused line is the cursor. Failing that, the middle of the buffer, which
 * is the least surprising place for it to be in a picture of a file.
 */
export function cursorRow(lines: RenderLine[]): number {
  const focused = lines.findIndex((l) => l.mark === "focus");
  return Math.max(0, focused >= 0 ? focused : Math.floor(lines.length / 2));
}

/**
 * Which column the cursor sits in, one past the end of its line.
 *
 * The same place the block cursor is drawn, so the statusline's `6:38` names
 * the cell the block is actually on rather than column one — which is the
 * mismatch this pair of numbers exists to avoid.
 */
export function cursorColumn(lines: RenderLine[], tabSize: number): number {
  const row = lines[cursorRow(lines)];
  const last = row?.pieces[row.pieces.length - 1];
  return last ? last.col + columnsOf(last.text, tabSize, last.col) + 1 : 1;
}

export function buildLines(tokenLines: ThemedToken[][], pane: Pane, snippet: Snippet): RenderLine[] {
  // Bounded by the code actually in front of us, so a mark left over from
  // longer code cannot dim every line of shorter code.
  const dimOthers = focusActive(pane.marks, tokenLines.length);
  const out: RenderLine[] = [];
  const wrapAt = effectiveWrap(pane, snippet, snippet.panes.length);

  tokenLines.forEach((tokens, i) => {
    const lineNo = pane.startLine + i;
    const mark = pane.marks[i + 1];

    let col = 0;
    const pieces: Piece[] = [];
    for (const t of tokens) {
      const text = expandTabs(t.content, snippet.tabSize, col);
      if (text.length > 0) {
        pieces.push({
          text,
          col,
          color: t.color ?? "currentColor",
          bold: Boolean(t.fontStyle && t.fontStyle & BOLD),
          italic: Boolean(t.fontStyle && t.fontStyle & ITALIC),
          underline: Boolean(t.fontStyle && t.fontStyle & UNDERLINE),
        });
        col += columnsOf(text, snippet.tabSize, col);
      }
    }

    const indent = leadingIndent(pieces);
    const base = {
      mark,
      // An explicitly marked line is never dimmed. Focus answers "look here";
      // a diff mark is already an answer of its own, so dimming it would be
      // the renderer arguing with the person who placed it.
      dimmed: dimOthers && mark === undefined,
      indent,
    };

    if (wrapAt > 0 && col > wrapAt) {
      const rows = wrapPieces(pieces, wrapAt, Math.min(indent, 24));
      rows.forEach((row, r) => {
        out.push({ ...base, number: r === 0 ? lineNo : null, pieces: row, continuation: r > 0 });
      });
    } else {
      out.push({ ...base, number: lineNo, pieces, continuation: false });
    }
  });

  /*
   * Trailing blank lines are kept.
   *
   * They used to be popped off here, so that a pasted file's final newline did
   * not add an empty row to the picture. That was the right goal and the wrong
   * place: the code box is a textarea laid over this drawing, and a textarea
   * counts `"a\n"` as two lines. Dropping the second one meant pressing Enter
   * at the end of a file put the caret on a line the picture did not have — so
   * it hung below the window, half outside its own bottom edge, until the next
   * character arrived and the two agreed again.
   *
   * The trim now happens where the blank line comes from: paste strips the
   * trailing newline every file on disk ends with, and the formatters already
   * did. What is left here is a line somebody made on purpose, by pressing
   * Enter, and an editor shows you that line.
   */
  return out;
}

// ---------------------------------------------------------------------------
// Chrome sizing
// ---------------------------------------------------------------------------

export type Box = { x: number; y: number; w: number; h: number };

export type GroupBox = {
  pane: Pane;
  lines: RenderLine[];
  /** Position within the editor area. */
  box: Box;
  tabBarH: number;
  breadcrumbH: number;
  captionH: number;
  gutterW: number;
  gutterDigits: number;
  minimapW: number;
  /** Where the first character of line 1 sits, relative to the window. */
  codeX: number;
  codeY: number;
  codeW: number;
  codeH: number;
  maxColumns: number;
};

export type Metrics = {
  // Text metrics
  advance: number;
  lineHeight: number;
  baseline: number;

  // Window interior
  titleBarH: number;
  browserBarH: number;
  /** JetBrains' navigation bar, 0 for every other editor. */
  navBarH: number;
  activityBarW: number;
  sidebarW: number;
  statusBarH: number;
  editorArea: Box;
  groups: GroupBox[];
  /** Thickness of the line between split groups. */
  dividerW: number;

  // Window and canvas
  windowW: number;
  windowH: number;
  /** Device shell box, relative to the canvas, before any tilt. */
  shellX: number;
  shellY: number;
  shellW: number;
  shellH: number;
  /** Where the window sits inside the shell. */
  windowInShellX: number;
  windowInShellY: number;
  /** Bezel thickness, so the renderer draws the same shell the layout reserved. */
  bezel: { top: number; side: number; bottom: number };
  /** Room reserved at the top of the screen for a handset's island. */
  topInset: number;
  /** The body (laptop lid, phone body) inside the shell box. */
  lidX: number;
  lidW: number;
  lidH: number;
  /** Height of the laptop base below the lid, 0 for everything else. */
  baseH: number;
  /** How far the laptop base overhangs the lid on each side. */
  overhang: number;
  /** Whether the device permits the window's own title bar. */
  windowChrome: boolean;

  width: number;
  height: number;
  lineCount: number;
};

function titleBarHeight(snippet: Snippet, fs: number): number {
  // A phone has no traffic lights, so the bar is dropped rather than drawn
  // somewhere it would never appear.
  if (snippet.frame === "none" || !deviceSpec(snippet.device).windowChrome) return 0;
  return Math.round(Math.max(26, fs * 2.3));
}

function browserBarHeight(snippet: Snippet, fs: number): number {
  return snippet.device === "browser" ? Math.round(Math.max(32, fs * 2.7)) : 0;
}

function navBarHeight(snippet: Snippet, fs: number): number {
  // Only a navigation bar set to the top takes a row of its own. One set to
  // the bottom lives inside the status bar, which is already there.
  return editorStyle(snippet.editor).navBar === "top" ? Math.round(Math.max(22, fs * 1.9)) : 0;
}

function tabBarHeight(snippet: Snippet, fs: number): number {
  const style = editorStyle(snippet.editor);
  // A modeline editor has no header strip at all; Xcode's jump bar is its
  // header and is drawn there whether or not tabs are switched on.
  if (style.header === "none") return 0;
  if (style.header === "jumpbar") return Math.round(Math.max(26, fs * style.headerScale));
  return snippet.tabs ? Math.round(Math.max(28, fs * style.headerScale)) : 0;
}

function breadcrumbHeight(snippet: Snippet, fs: number): number {
  const style = editorStyle(snippet.editor);
  // Zed and Xcode show the path whether or not breadcrumbs were asked for:
  // in those editors it is not an option, it is where the file name lives.
  if (style.pathRow || style.header === "jumpbar") return Math.round(Math.max(20, fs * 1.75));
  // And an editor that already shows the path somewhere else does not get a
  // second copy of it under the tabs.
  if (style.suppressesBreadcrumb) return 0;
  return snippet.breadcrumbs ? Math.round(Math.max(20, fs * 1.7)) : 0;
}

function statusBarHeight(snippet: Snippet, fs: number): number {
  const style = editorStyle(snippet.editor);
  if (!snippet.statusBar || style.status === "none") return 0;
  const bar = Math.round(Math.max(22, fs * (style.status === "powerline" ? 2 : 1.75)));
  return style.commandLine ? bar + Math.round(fs * 1.6) : bar;
}

/**
 * The explorer is sized to its longest row rather than to a fixed width, so a
 * project called `api` does not get the same sidebar as one called
 * `platform-services-gateway`.
 */
function sidebarWidth(snippet: Snippet, fs: number): number {
  if (!snippet.sidebar || editorStyle(snippet.editor).suppressesSidebar) return 0;
  const longest = Math.max(
    snippet.folder.length,
    ...snippet.panes.flatMap((p) => [p.title.length, ...p.ghostTabs.map((t) => t.length)]),
    10,
  );
  return Math.round(Math.min(Math.max(fs * 11, longest * fs * 0.62 + fs * 3.6), fs * 18));
}

function activityBarWidth(snippet: Snippet, fs: number): number {
  // Only editors that actually have a vertical icon rail get one. Drawing VS
  // Code's rail beside Zed or Sublime is the single thing that made every
  // editor here look like VS Code.
  if (!snippet.activityBar || editorStyle(snippet.editor).rail === "none") return 0;
  return Math.round(Math.max(36, fs * 3.1));
}

function minimapWidth(snippet: Snippet, fs: number): number {
  const on = snippet.minimap || editorStyle(snippet.editor).forcesMinimap;
  return on ? Math.round(Math.max(52, fs * 5)) : 0;
}

export type PaneLines = { pane: Pane; lines: RenderLine[] };

/**
 * How far below the shell the mirrored image reaches, in px.
 *
 * This single number has to serve two jobs that used to be written out
 * separately: the canvas reserves it, and the reflection's mask fades over
 * exactly it. When those were two formulas they disagreed, and the mirror was
 * being cut off by the bottom edge of the picture in every permutation that
 * used one — a hard horizontal line across a fade, which is the one thing a
 * reflection must never have.
 *
 * It scales with the strength, so a faint reflection is short and a strong one
 * is long, rather than every setting reserving the same deep band of empty
 * canvas and fading out well before reaching the bottom of it.
 */
/**
 * The four shadow presets, as a drop-shadow filter's own parameters.
 *
 * They live here rather than beside the code that draws them because the
 * canvas has to be big enough to hold one, and a renderer and a layout that
 * each keep their own copy of a number eventually disagree about it — which
 * is exactly how the reflection ended up being cropped.
 */
export const SHADOW_EXTENT: Array<{ dy: number; blur: number; opacity: number } | null> = [
  null,
  { dy: 2, blur: 9, opacity: 0.2 },
  { dy: 16, blur: 36, opacity: 0.34 },
  { dy: 40, blur: 84, opacity: 0.5 },
];

/**
 * The canvas room a drop shadow needs, in px.
 *
 * A shadow is drawn by a filter under an opaque window, so the only part of
 * it anybody ever sees is the part that falls on bare canvas. With the
 * padding at zero there is no bare canvas, and "dramatic" — a forty-pixel
 * offset under an eighty-four-pixel blur — came out as a faint smudge in the
 * corners or as nothing at all.
 *
 * So the padding has a floor when a shadow is asked for: enough for the blur
 * to finish and the offset to clear. Growing the picture is the smaller
 * surprise. Somebody who turns a shadow on and sees no shadow has been given
 * a broken control; somebody who turns it on and sees the canvas make room
 * for it has been given the thing they asked for.
 *
 * Kept here beside the reflection's own reserve, because they are the same
 * mistake waiting to be made twice.
 */
export function shadowRoom(shadow: 0 | 1 | 2 | 3): number {
  const spec = SHADOW_EXTENT[shadow];
  return spec ? Math.round(spec.blur * 0.7 + spec.dy) : 0;
}

export function reflectionDepth(shellH: number, reflection: number): number {
  if (reflection <= 0) return 0;
  return Math.round(shellH * 0.34 * reflection + 6);
}


/** Roughly how wide a run of interface text is. Mirrors `uiWidth` in svg.ts. */
function labelWidth(text: string, size: number): number {
  return text.length * size * 0.58;
}

/**
 * The narrowest the window can be and still have room for its own chrome.
 *
 * A window is sized by the code in it, which is right until the code is two
 * characters long or empty. Then the pane shrinks to about ninety points and
 * every row above it is drawn into a space that cannot hold it: the file name
 * lands on top of the traffic lights, the tab strip disappears, and the status
 * bar is cut off mid-reading. The chrome is not optional furniture — it is
 * what makes the picture read as an editor — so it sets a floor that the code
 * is never allowed to take the window below.
 *
 * Deliberately an estimate. It is a lower bound on a window that is otherwise
 * free to grow, so being a few points generous costs an empty margin, while
 * being a few points mean costs a collision.
 */
function chromeMinWidth(snippet: Snippet, fs: number): number {
  const style = editorStyle(snippet.editor);
  let needed = 0;

  // The title row: traffic lights on the left, the title centred, and enough
  // clear space on the right that the title is not pushed into them.
  if (titleBarHeight(snippet, fs) > 0) {
    const title = snippet.title || `${snippet.panes[0]?.title ?? ""} — ${snippet.folder}`;
    const lights = fs * 5.2;
    needed = Math.max(needed, lights * 2 + labelWidth(title, fs * 0.92) + fs * 2);
  }

  // The tab strip: the open file, then whatever sits behind it.
  if (tabBarHeight(snippet, fs) > 0 && snippet.tabs) {
    const pane = snippet.panes[0];
    const tabs = pane ? [pane.title, ...pane.ghostTabs] : [];
    const strip = tabs.reduce((n, t) => n + labelWidth(t, fs * 0.92) + fs * 3.4, 0);
    needed = Math.max(needed, strip + fs * 1.5);
  }

  // The status bar, which is the widest row in most windows: a branch on the
  // left and four or five readings on the right, none of which may be clipped.
  if (statusBarHeight(snippet, fs) > 0) {
    const left = labelWidth(snippet.branch, fs * 0.82) + fs * 6;
    const right = ["Ln 00, Col 00", "Spaces: 2", "UTF-8", "LF"].reduce(
      (n, l) => n + labelWidth(l, fs * 0.82) + fs * 1.1,
      0,
    );
    needed = Math.max(needed, left + right + fs * 2);
  }

  if (style.filler) needed = Math.max(needed, fs * 24);

  return Math.ceil(needed);
}

/**
 * The widest a pasted screenshot is drawn at, in points.
 *
 * Taken at face value a 5K screenshot makes a 5120-point window, and the
 * canvas, the padding and the shadow are all computed from that, so the export
 * comes out at a size no message will carry. Nothing is lost by capping it:
 * the image is placed into the picture rather than resampled, so the exported
 * PNG at 2x is still 2800 points of real detail.
 */
const SHOT_MAX_WIDTH = 1400;

export function measure(snippet: Snippet, paneLines: PaneLines[]): Metrics {
  const font = monoFont(snippet.font);
  const fs = snippet.fontSize;
  const advance = fs * font.advance;
  const lineHeight = Math.round(fs * snippet.lineHeight * 100) / 100;
  const baseline = lineHeight / 2 + fs * 0.36;

  const titleBarH = titleBarHeight(snippet, fs);
  const browserBarH = browserBarHeight(snippet, fs);
  const navBarH = navBarHeight(snippet, fs);
  const activityBarW = activityBarWidth(snippet, fs);
  const sidebarW = sidebarWidth(snippet, fs);
  const statusBarH = statusBarHeight(snippet, fs);
  const tabBarH = tabBarHeight(snippet, fs);
  const breadcrumbH = breadcrumbHeight(snippet, fs);
  const minimapW = minimapWidth(snippet, fs);
  const dividerW = snippet.split === "none" || paneLines.length < 2 ? 0 : 1;

  const codePadX = Math.round(fs * 1.35);
  const codePadTop = Math.round(fs * 0.8);
  const codePadBottom = Math.round(fs * (snippet.langBadge ? 2.3 : 1.1));

  // --- Natural size of each group ------------------------------------------
  const natural = paneLines.map(({ pane, lines }) => {
    const maxColumns = lines.reduce((m, l) => {
      const last = l.pieces[l.pieces.length - 1];
      if (!last) return m;
      return Math.max(m, last.col + columnsOf(last.text, snippet.tabSize, last.col));
    }, 1);

      const highest = lines.reduce((m, l) => Math.max(m, l.number ?? 0), 0);
    const gutterDigits = Math.max(2, String(highest).length);
    // A terminal has no line numbers. Nothing numbers the lines of a shell
    // session, so a gutter beside one is the single clearest sign that what is
    // being drawn is a text editor wearing a terminal's colours.
    const gutterW =
      snippet.lineNumbers && pane.kind !== "terminal" ? Math.round(gutterDigits * advance + fs * 1.9) : 0;

    /*
     * A terminal has no minimap and no breadcrumb path.
     *
     * Both are facts about a file — a scaled-down picture of the document, and
     * where that document sits in the project. A shell session is neither a
     * document nor anywhere in the tree, so stacking one under a code pane was
     * drawing it a path to a file it is not and a minimap of output it does
     * not have. It also put the two panes' content at different left edges,
     * which is the misalignment that made the pair look broken.
     */
    const paneMinimapW = pane.kind === "terminal" ? 0 : minimapW;
    const paneBreadcrumbH = pane.kind === "terminal" ? 0 : breadcrumbH;

    const captionH = pane.caption.trim() ? Math.round(fs * 2.2) : 0;

    /*
     * A picture pane is the size of its picture.
     *
     * Capped rather than taken at face value: a 5K screenshot is 5120 points
     * of window, and the canvas, the shadow and the padding are all computed
     * from that, so the export comes out at a size no message will carry.
     * 1400 is wider than anything this is viewed at and still leaves the
     * export sharp, because the image is placed, not resampled.
     *
     * Note what is *not* here. There is no branch further down for "the whole
     * window is a screenshot" any more. One pane holding a picture, with the
     * chrome stood down around it, produces exactly the numbers that branch
     * used to produce — so the case that was special is now the ordinary case
     * with one pane in it.
     */
    if (pane.shot) {
      const scale = Math.min(1, SHOT_MAX_WIDTH / Math.max(1, pane.shot.w));
      const shotW = Math.round(pane.shot.w * scale);
      const shotH = Math.round(pane.shot.h * scale);
      return {
        shotAspect: pane.shot.w / pane.shot.h,
        pane,
        lines: [],
        maxColumns: 1,
        gutterDigits: 2,
        gutterW: 0,
        codeW: shotW,
        codeH: shotH,
        captionH,
        // A picture has no minimap of itself and no path through a project.
        minimapW: 0,
        breadcrumbH: paneBreadcrumbH,
        w: shotW,
        h: tabBarH + paneBreadcrumbH + shotH + captionH,
      };
    }

    const codeW = Math.ceil(maxColumns * advance);
    // An editor that fills the rest of the buffer with tildes needs rows to
    // put them on, so its pane never shrinks to exactly the code.
    const minRows = editorStyle(snippet.editor).filler ? Math.max(lines.length + 4, 14) : lines.length;
    const codeH = Math.ceil(minRows * lineHeight);

    return {
      shotAspect: undefined as number | undefined,
      pane,
      lines,
      maxColumns,
      gutterDigits,
      gutterW,
      codeW,
      codeH,
      captionH,
      minimapW: paneMinimapW,
      breadcrumbH: paneBreadcrumbH,
      w: gutterW + codePadX + codeW + codePadX + paneMinimapW,
      h: tabBarH + paneBreadcrumbH + codePadTop + codeH + codePadBottom + captionH,
    };
  });

  // --- Compose the editor area ---------------------------------------------
  const split = paneLines.length > 1 ? snippet.split : "none";
  let areaW: number;
  let areaH: number;

  /*
   * Everything downstream of this point measures the same way it always did:
   * the window is a rectangle, the shell wraps the window, the canvas holds
   * the shell. Only what is *inside* the rectangle differs, which is why a
   * picture needed no change here at all.
   */
  /*
   * A picture beside code is sized to the code, not the other way round.
   *
   * Left alone, a pane takes its natural size, and a screenshot's natural size
   * is the screenshot: put a 1400-point one next to a 600-point code pane and
   * the window is 2800 points across, so the preview scales everything down to
   * fit and the code comes out half the size it was a moment ago. Nothing is
   * wrong with the code; it is being shown at a third of the room because the
   * picture took the rest.
   *
   * An editor with an image file open does not do that. The image fits the
   * pane it is in. So a picture pane beside code takes the code's height and
   * whatever width its proportions then ask for, and the code keeps the size
   * it had on its own.
   */
  const codeSide = natural.filter((g) => !g.pane.shot);
  const shotSide = natural.filter((g) => g.pane.shot);
  const mixed = codeSide.length > 0 && shotSide.length > 0;

  if (mixed) {
    /*
     * A picture never gets more room than the code it sits beside.
     *
     * Sizing it to the code's height and letting its proportions decide the
     * width is right for an ordinary screenshot and catastrophic for a wide
     * one: a 2400x700 capture next to a 531 point code pane asked for 1934
     * points of window, the composition went from 647 to 2465, and the preview
     * then scaled the whole thing to 0.45 to fit. Nothing had happened to the
     * code — same font, same measurements — but it was being shown at a third
     * of the size it had been a moment earlier, which is indistinguishable
     * from the tool having shrunk it.
     *
     * Capped at the widest code pane, the worst case is a window twice the
     * width of the code alone, which is what a split has always cost. The
     * picture is drawn `meet` inside its pane when the cap bites, so the cap
     * letterboxes rather than crops.
     */
    const widestCode = Math.max(...codeSide.map((c) => c.w));
    const tallestCode = Math.max(...codeSide.map((c) => c.h));

    for (const g of shotSide) {
      const chrome = tabBarH + g.breadcrumbH + g.captionH;
      const aspect = g.w / Math.max(1, g.h - chrome);
      if (split === "column") {
        /*
         * Stacked: the picture matches the code's width, and is capped at its
         * height.
         *
         * The cap is the same bargain as the one for side by side, turned
         * ninety degrees, and it was missing: a 700x2400 capture stacked under
         * a 570 point code pane took 1821 points of height, the composition
         * went from 647x653 to 647x2523, and the preview scaled it to 0.30 to
         * fit. Side by side the same picture cost nothing, because that
         * direction had already been fixed. A tall picture is exactly as able
         * to swallow a stacked layout as a wide one is to swallow a split.
         */
        g.w = widestCode;
        g.h = Math.min(tallestCode, Math.round(widestCode / aspect) + chrome);
      } else {
        g.w = Math.min(widestCode, Math.round(Math.max(1, tallestCode - chrome) * aspect));
        g.h = tallestCode;
      }
      g.codeW = g.w;
      g.codeH = g.h - chrome;
    }
  }

  if (split === "row") {
    /*
     * Equal columns, as a real split editor gives you. Comparing a before
     * with an after is the whole point of this layout, and two panels of
     * different widths make the comparison harder than it needs to be.
     *
     * Not when one of them is a picture, though: there the two panes are not
     * two versions of one thing, and widening the code pane to match a
     * letterboxed screenshot only pads the code with empty window and shrinks
     * everything to fit the result.
     */
    const widest = mixed ? 0 : Math.max(...natural.map((g) => g.w));
    if (!mixed) {
      natural.forEach((g) => {
        g.w = widest;
      });
    }
    areaW =
      (mixed ? natural.reduce((n, g) => n + g.w, 0) : widest * natural.length) +
      dividerW * (natural.length - 1);
    areaH = Math.max(...natural.map((g) => g.h));
  } else if (split === "column") {
    areaW = Math.max(...natural.map((g) => g.w));
    areaH = natural.reduce((n, g) => n + g.h, 0) + dividerW * (natural.length - 1);
  } else {
    areaW = natural[0].w;
    areaH = natural[0].h;
  }

  // A window with an explorer needs enough height for the tree to look right.
  const sidebarMinH = snippet.sidebar && !editorStyle(snippet.editor).suppressesSidebar
    ? Math.round(fs * 2.1) * (3 + snippet.panes.length + snippet.panes.reduce((n, p) => n + p.ghostTabs.length, 0)) +
      fs * 3
    : 0;
  areaH = Math.max(areaH, sidebarMinH);

  // A device with a screen of its own decides the size: the editor is let out
  // to fill it, rather than the device being stretched around the editor.
  // Doing it the other way round is what produced a square phone.
  const spec = deviceSpec(snippet.device);
  const chromeW = activityBarW + sidebarW;
  const chromeH = titleBarH + browserBarH + navBarH + statusBarH;

  // A laptop screen is far wider than a short snippet needs, and code pinned
  // to the top-left of all that space reads as a mistake. Where the device
  // added the height, the code is centred in what it added — except on a
  // device with a safe area, where it starts below the cut-out instead.
  const safe = spec.safe;
  // The screen's own width is not known yet — it depends on what the content
  // needs, which is what is being worked out here — so the safe area is taken
  // from the width the content already implies. The screen only ever grows
  // from there, so this under-estimates slightly rather than overlapping.
  const safeBasis = Math.max(chromeW + areaW, spec.minScreenWidth);
  const safeTop = safe ? Math.round(safeBasis * safe.top) : 0;
  const safeBottom = safe ? Math.round(safeBasis * safe.bottom) : 0;
  // The safe area moves the editor box, so the code must not also be pushed
  // down inside it — doing both left a band of empty editor between the file
  // name and the first line.
  const topInset = 0;
  const naturalAreaH = areaH;

  const screen = screenFor(spec, chromeW + areaW, chromeH + areaH + safeTop + safeBottom);

  areaW = Math.max(areaW, screen.w - chromeW);
  areaH = Math.max(areaH + safeTop + safeBottom, screen.h - chromeH);

  // The chrome's own floor, applied last so a device screen can only ever make
  // the window wider than this, never narrower.
  areaW = Math.max(areaW, chromeMinWidth(snippet, fs) - chromeW);

  /*
   * Every device top-aligns its code. None of them centres it.
   *
   * Laptops and monitors used to centre, on the reasoning that code pinned to
   * the top-left of a screen much taller than the snippet reads as a mistake.
   * That reasoning was wrong, and looking at a monitor is what shows it: a
   * real editor on a real screen starts at the top left, always, and a file
   * that does not fill the window leaves its space at the bottom. Centring
   * swaps one empty band for two, and puts one of them *above* line one —
   * which does not look like a short file, it looks like the first lines
   * failed to draw.
   *
   * The emptiness a short file leaves is dealt with where it comes from:
   * `screenFor` lets the screen itself be no taller than it has to be.
   */
  const centreY = 0;

  /*
   * A picture's width, settled against the height it will actually get.
   *
   * The first pass sized each picture against the code's own height, which is
   * the right idea and the wrong number: the area grows afterwards, for a
   * sidebar taller than the code, for a device screen, for the chrome's own
   * minimum. The pane then ends up taller than the width was computed for, and
   * `slice` crops the picture to fit — hard. Reported as a photo turning into
   * a narrow slice of itself the moment the file explorer was switched on, and
   * that is exactly what it was.
   *
   * Done again here, against the final height, so the pane really is the
   * picture's shape and there is nothing left for `slice` to cut.
   */
  const innerH = safe ? areaH - safeTop - safeBottom : areaH;
  if (mixed && split === "row") {
    // The cap from the first pass applies here too, and this is the pass that
    // decides: without it the width was recomputed from the final height and
    // the limit was quietly undone.
    const widestCode = Math.max(...natural.filter((g) => !g.shotAspect).map((g) => g.w));
    for (const g of natural) {
      if (!g.shotAspect) continue;
      const wanted = Math.round((innerH - tabBarH - g.breadcrumbH - g.captionH) * g.shotAspect);
      g.w = Math.max(1, Math.min(widestCode, wanted));
    }
    areaW = Math.max(areaW, natural.reduce((n, g) => n + g.w, 0) + dividerW * (natural.length - 1));
  }

  // The inset moves the whole editor box, not just the code inside it. Moving
  // only the code left the tab strip at the very top of the display, directly
  // underneath the cut-out, with the pill sitting over two of the tabs.
  const editorArea: Box = {
    x: chromeW,
    y: titleBarH + browserBarH + navBarH + (safe ? safeTop : 0),
    w: areaW,
    h: safe ? areaH - safeTop - safeBottom : areaH,
  };

  // --- Place each group ----------------------------------------------------
  const groups: GroupBox[] = [];
  let cursorX = editorArea.x;
  let cursorY = editorArea.y;

  /*
   * Share any room the device added, so the panes still divide the screen
   * rather than leaving a gap down one side.
   *
   * Evenly when the panes are alike, and in proportion when they are not: a
   * picture sized to sit beside code should stay that size when a monitor
   * makes the screen wider, and giving it an equal half of the extra would
   * grow it back into the thing it was stopped from being.
   */
  const roomW = areaW - dividerW * (natural.length - 1);
  /*
   * A picture gets exactly the width its proportions ask for, and the code
   * divides whatever is left.
   *
   * Sharing the spare room evenly, or in proportion, would put some of it back
   * into the picture — and every point of width a picture is given beyond its
   * own shape is a point `slice` has to cut off the top and bottom of it. The
   * code pane has no such opinion: it is happy wider.
   */
  const shotW = natural.reduce((n, g) => n + (g.shotAspect ? g.w : 0), 0);
  const codeW = natural.reduce((n, g) => n + (g.shotAspect ? 0 : g.w), 0);
  const spare = Math.max(0, roomW - shotW);
  const columnOf = (g: (typeof natural)[number]) => {
    if (split !== "row") return areaW;
    if (!mixed) return roomW / natural.length;
    if (g.shotAspect) return Math.min(g.w, roomW);
    return codeW > 0 ? (g.w / codeW) * spare : spare;
  };
  /*
   * The height panes actually divide is the editor area's, not the whole
   * area's.
   *
   * They differ by a handset's safe area, and only there. It never showed
   * while a pane held code, because code is drawn from its top edge down and
   * stops; it showed the moment a pane held a picture, which fills its box, so
   * the picture ran under the home indicator. The editor box is the box.
   */
  const extraH =
    split === "column"
      ? (editorArea.h - dividerW * (natural.length - 1) - natural.reduce((n, g) => n + g.h, 0)) /
        natural.length
      : 0;

  for (const g of natural) {
    const rowH = g.h + Math.max(0, extraH);
    const columnW = columnOf(g);
    const box: Box =
      split === "row"
        ? { x: cursorX, y: editorArea.y, w: columnW, h: editorArea.h }
        : split === "column"
          ? { x: editorArea.x, y: cursorY, w: areaW, h: rowH }
          : { x: editorArea.x, y: editorArea.y, w: editorArea.w, h: editorArea.h };

    groups.push({
      pane: g.pane,
      lines: g.lines,
      box,
      tabBarH,
      breadcrumbH: g.breadcrumbH,
      captionH: g.captionH,
      gutterW: g.gutterW,
      gutterDigits: g.gutterDigits,
      minimapW: g.minimapW,
      codeX: box.x + g.gutterW + codePadX,
      codeY: box.y + tabBarH + g.breadcrumbH + codePadTop + topInset + centreY,
      codeW: g.codeW,
      codeH: g.codeH,
      maxColumns: g.maxColumns,
    });

    if (split === "row") cursorX += columnOf(g) + dividerW;
    if (split === "column") cursorY += rowH + dividerW;
  }

  // --- Window, shell, canvas ------------------------------------------------
  const windowW = Math.ceil(activityBarW + sidebarW + areaW);
  const windowH = Math.ceil(titleBarH + browserBarH + navBarH + areaH + statusBarH);

  const bezel = bezelFor(spec, windowW);
  const lidW = windowW + bezel.side * 2;
  const lidH = windowH + bezel.top + bezel.bottom;

  /*
   * What hangs below the body, and how far the body is outgrown sideways.
   *
   * A laptop has both: its base is taller than the lid's bottom edge and wider
   * than the lid. A monitor has only the first — its stand is a column
   * narrower than the panel, so there is nothing to overhang.
   */
  const baseH =
    snippet.device === "laptop" ? laptopBaseHeight(windowW) : monitorStandHeight(spec, windowW);
  const overhang = snippet.device === "laptop" ? laptopBaseOverhang(lidW) : 0;

  // The shadow and the reflection both need bare canvas to fall on, so the
  // padding is lifted to whatever they require rather than being taken at
  // face value and then cropping them.
  const padding = Math.max(snippet.padding, shadowRoom(snippet.shadow));

  const shellW = lidW + overhang * 2;
  const shellH = lidH + baseH;

  const tilt = TILT_BY_ID.get(snippet.tilt) ?? TILT_BY_ID.get("flat")!;
  const reflectionH = reflectionDepth(shellH, snippet.reflection);
  const tilted = transformedBounds(shellW, shellH + reflectionH, tilt, snippet.rotate);

  let width = tilted.width + padding * 2;
  let height = tilted.height + padding * 2;

  // A shape adds canvas around the window. It never crops: a snippet cut off at
  // the edge is useless, so the ratio is reached by giving the window more room.
  if (snippet.shape !== "auto") {
    const ratio = FRAME_RATIOS[snippet.shape];
    if (width / height < ratio) width = Math.ceil(height * ratio);
    else height = Math.ceil(width / ratio);
  }

  const shellX = Math.round((width - shellW) / 2);
  const shellY = Math.round((height - shellH - reflectionH) / 2);

  return {
    advance,
    lineHeight,
    baseline,
    titleBarH,
    browserBarH,
    navBarH,
    activityBarW,
    sidebarW,
    statusBarH,
    editorArea,
    groups,
    dividerW,
    windowW,
    windowH,
    shellX,
    shellY,
    shellW,
    shellH,
    windowInShellX: overhang + bezel.side,
    windowInShellY: bezel.top,
    bezel,
    topInset,
    lidX: overhang,
    lidW,
    lidH,
    baseH,
    overhang,
    windowChrome: spec.windowChrome,
    width,
    height,
    lineCount: groups.reduce((n, g) => n + g.lines.length, 0),
  };
}

/** Horizontal padding inside a group, exposed so the renderer agrees with us. */
export function codePadX(fontSize: number): number {
  return Math.round(fontSize * 1.35);
}
