import { DEFAULT_BACKGROUND } from "./backgrounds";
import { DEFAULT_FONT_ID } from "./fonts";
import type { EditorStyleId } from "./editors";
import type { DeviceId, ShellId } from "./frames";
import { DEFAULT_THEME } from "./themes";

/** Per-line emphasis. One line holds at most one of these. */
export type LineMark = "focus" | "add" | "remove" | "warn";

export type Frame = "auto" | "16:9" | "4:3" | "1:1" | "1.91:1" | "3:4";

/** OS window controls drawn in the title bar. */
export type WindowFrame = "none" | "mac" | "win";

/** How the editor area is divided. */
export type Split = "none" | "row" | "column";

export type PaneKind = "code" | "terminal";

/**
 * One editor group: a file open in a pane.
 *
 * A pane carries its own code, language and tabs, which is what makes a
 * before-and-after, or a request beside its response, one picture instead of
 * two that someone has to mentally staple together.
 */
export type Pane = {
  id: string;
  kind: PaneKind;
  code: string;
  lang: string;
  /** The active tab's label, and the file name in the breadcrumb. */
  title: string;
  /** Inactive tabs drawn beside the active one. Appearance only. */
  ghostTabs: string[];
  marks: Record<number, LineMark>;
  startLine: number;
  /** Soft-wrap column. 0 leaves long lines long. */
  wrapAt: number;
  /** A line of text under the pane, for labelling a comparison. */
  caption: string;
};

/**
 * Everything about one picture.
 *
 * This is the only state in the product. The editor edits it, the renderer
 * draws it, and the URL codec packs it — so a link restores a composition
 * exactly, and an export can never drift from what the preview showed.
 */
export type Snippet = {
  panes: Pane[];
  split: Split;

  theme: string;
  font: string;
  fontSize: number;
  /** Line height as a multiple of font size. */
  lineHeight: number;
  ligatures: boolean;
  tabSize: number;

  // --- Editor chrome. Each part is independent, and presets set them together.
  /** Which editor's chrome to draw. The theme supplies the colours. */
  editor: EditorStyleId;
  frame: WindowFrame;
  /** The window title, shown centred when there is no tab row. */
  title: string;
  tabs: boolean;
  sidebar: boolean;
  activityBar: boolean;
  statusBar: boolean;
  breadcrumbs: boolean;
  minimap: boolean;
  lineNumbers: boolean;
  indentGuides: boolean;
  /** Project name, shown in the sidebar header and the title bar. */
  folder: string;
  /** Git branch, shown in the status bar. */
  branch: string;

  // --- Presentation
  /** A shell drawn around the window: browser, laptop, phone, tablet. */
  device: DeviceId;
  shell: ShellId;
  /** URL shown when `device` is `browser`. */
  url: string;
  /** Id from `TILTS`. Affine, never faked perspective. */
  tilt: string;
  /** Degrees, -20 to 20. */
  rotate: number;
  /** Mirrored fade beneath the window, 0 to 1. */
  reflection: number;
  /**
   * How much of the canvas shows through the window, 0 to 1.
   *
   * Every screenshot tool that deals in code has this and calls it something
   * different — window opacity, glass, frost. It is the one effect that ties
   * the window to the canvas instead of laying it on top, because the colour
   * behind genuinely reaches through.
   */
  glass: number;
  /** A light ring just inside the window edge, as screenshot tools draw it. */
  inset: boolean;

  // --- Canvas
  background: string;
  /** A data URL for an uploaded background. Never leaves the browser. */
  backgroundImage: string;
  /**
   * A light source on the canvas, 0 to 1.
   *
   * Screenshot tools call this a glow or a highlight; what it really is, is
   * the thing that makes a flat canvas read as a surface somebody pointed a
   * lamp at. It washes the backdrop and catches the edge of the window facing
   * it, so the window sits in the light rather than on top of a gradient.
   */
  light: number;
  /** Where the light comes from, in degrees. 0 is above, 90 is to the right. */
  lightAngle: number;
  /** Film grain over the whole picture, 0 to 1. */
  grain: number;
  /** Darkening towards the canvas edges, 0 to 1. */
  vignette: number;
  /** Space between the canvas edge and the window, in px. */
  padding: number;
  /** Window corner radius, in px. */
  radius: number;
  /** 0 none, 1 close, 2 lifted, 3 dramatic. */
  shadow: 0 | 1 | 2 | 3;
  /** Forces the canvas to an aspect ratio by adding space, never by cropping. */
  shape: Frame;
  /** A handle drawn bottom-right of the canvas. Theirs, or empty. */
  signature: string;
  /** Language name in the corner of the editor. */
  langBadge: boolean;
};

export const SAMPLE_CODE = `export async function retry<T>(
  work: () => Promise<T>,
  { tries = 3, base = 200 } = {},
): Promise<T> {
  let last: unknown;

  for (let i = 0; i < tries; i++) {
    try {
      return await work();
    } catch (err) {
      last = err;
      // Full jitter: spread the herd instead of
      // sending every client back at the same moment.
      const wait = Math.random() * base * 2 ** i;
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  throw last;
}`;

// A counter, not a timestamp. Ids only have to be unique inside one
// composition, and reading the clock here would make every render of a static
// page a different page, which a prerender quite reasonably refuses to do.
let paneSeq = 0;

export function newPane(partial: Partial<Pane> = {}): Pane {
  paneSeq += 1;
  return {
    id: `p${paneSeq}`,
    kind: "code",
    code: "",
    lang: "typescript",
    title: "snippet.ts",
    ghostTabs: [],
    marks: {},
    startLine: 1,
    wrapAt: 0,
    caption: "",
    ...partial,
  };
}

export const DEFAULT_SNIPPET: Snippet = {
  panes: [
    {
      id: "p0",
      kind: "code",
      code: SAMPLE_CODE,
      lang: "typescript",
      title: "retry.ts",
      ghostTabs: ["client.ts", "index.ts"],
      marks: {},
      startLine: 1,
      wrapAt: 0,
      caption: "",
    },
  ],
  split: "none",

  theme: DEFAULT_THEME,
  font: DEFAULT_FONT_ID,
  fontSize: 14,
  lineHeight: 1.6,
  ligatures: true,
  tabSize: 2,

  editor: "vscode",
  frame: "mac",
  title: "",
  tabs: true,
  sidebar: false,
  activityBar: false,
  statusBar: false,
  breadcrumbs: false,
  minimap: false,
  lineNumbers: true,
  indentGuides: true,
  folder: "api",
  branch: "main",

  device: "none",
  shell: "silver",
  url: "localhost:3000",
  tilt: "flat",
  rotate: 0,
  reflection: 0,
  glass: 0,
  inset: true,

  background: DEFAULT_BACKGROUND,
  backgroundImage: "",
  light: 0,
  lightAngle: 20,
  grain: 0,
  vignette: 0,
  padding: 56,
  radius: 12,
  shadow: 2,
  shape: "auto",
  signature: "",
  langBadge: false,
};

/**
 * The snippet as the chosen device actually requires it.
 *
 * A phone screen is three hundred points across and twice as tall as it is
 * wide. A file explorer, an activity rail and a minimap do not go in there —
 * put them in and the code is left about eighty points wide, which is how the
 * first attempt at phones ended up being dropped as unachievable. It was not
 * unachievable; it was being asked to draw a desktop window at phone size.
 *
 * So the device overrides the chrome rather than the person having to know to
 * turn six things off. Applied in one place, before anything measures or
 * draws, so the layout and the renderer cannot disagree about what is there.
 */
export function forDevice(snippet: Snippet): Snippet {
  if (snippet.device !== "phone" && snippet.device !== "phone-wide") return snippet;

  return {
    ...snippet,
    sidebar: false,
    activityBar: false,
    minimap: false,
    breadcrumbs: false,
    split: "none",
    panes: snippet.panes.slice(0, 1).map((pane) => ({
      ...pane,
      // One file, named once. A row of background tabs with close crosses and
      // unsaved dots is a desktop idea; on a phone it is clutter in the one
      // place there is no room for any.
      ghostTabs: [],
      // Long lines are wrapped rather than allowed to widen the screen: a
      // phone that grows sideways to fit a line of code is not a phone.
      wrapAt: pane.wrapAt > 0 ? Math.min(pane.wrapAt, 46) : 46,
    })),
  };
}

export const FRAME_RATIOS: Record<Exclude<Frame, "auto">, number> = {
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "1:1": 1,
  "1.91:1": 1.91,
  "3:4": 3 / 4,
};

export const MARK_CYCLE: Array<LineMark | undefined> = [undefined, "focus", "add", "remove", "warn"];

export function nextMark(current: LineMark | undefined): LineMark | undefined {
  const i = MARK_CYCLE.indexOf(current);
  return MARK_CYCLE[(i + 1) % MARK_CYCLE.length];
}

/**
 * When any line is marked `focus`, the unmarked lines are dimmed rather than
 * the focused ones brightened — the eye finds the exception, not the rule.
 */
export function focusActive(marks: Record<number, LineMark>): boolean {
  return Object.values(marks).includes("focus");
}

export function totalMarks(snippet: Snippet): number {
  return snippet.panes.reduce((n, p) => n + Object.keys(p.marks).length, 0);
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

/**
 * Whole looks, in one click.
 *
 * Every control in the studio can reach these settings individually, but
 * nobody wants to make eleven decisions before posting a snippet. A preset is
 * the set of decisions somebody who had thought about it would have made.
 */
export type Preset = {
  id: string;
  label: string;
  note: string;
  apply: Partial<Snippet>;
};

export const PRESETS: Preset[] = [
  {
    id: "editor",
    label: "Editor capture",
    note: "Looks like a screenshot of the real thing. Tabs, tree, status bar.",
    apply: {
      frame: "mac",
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      breadcrumbs: true,
      minimap: true,
      lineNumbers: true,
      indentGuides: true,
      radius: 10,
      shadow: 3,
      padding: 64,
      fontSize: 13,
      device: "none",
      tilt: "flat",
      inset: true,
    },
  },
  {
    id: "thread",
    label: "Social post",
    note: "Big type, no clutter. Reads at feed size on a phone.",
    apply: {
      frame: "mac",
      tabs: false,
      sidebar: false,
      activityBar: false,
      statusBar: false,
      breadcrumbs: false,
      minimap: false,
      lineNumbers: false,
      indentGuides: false,
      radius: 14,
      shadow: 2,
      padding: 60,
      fontSize: 17,
      lineHeight: 1.62,
      device: "none",
      tilt: "flat",
      reflection: 0,
    },
  },
  {
    id: "docs",
    label: "Docs",
    note: "A light, quiet block that sits inside a written page.",
    apply: {
      theme: "github-light-default",
      background: "paper",
      frame: "none",
      tabs: true,
      sidebar: false,
      activityBar: false,
      statusBar: false,
      breadcrumbs: false,
      minimap: false,
      lineNumbers: true,
      indentGuides: true,
      radius: 8,
      shadow: 1,
      padding: 28,
      fontSize: 14,
      device: "none",
      tilt: "flat",
      reflection: 0,
      inset: false,
    },
  },
  {
    id: "slide",
    label: "Slide",
    note: "16:9, generous margins, sized to be read from the back row.",
    apply: {
      shape: "16:9",
      frame: "mac",
      tabs: false,
      sidebar: false,
      statusBar: false,
      breadcrumbs: false,
      minimap: false,
      activityBar: false,
      lineNumbers: false,
      padding: 80,
      fontSize: 18,
      lineHeight: 1.7,
      shadow: 3,
      device: "none",
      tilt: "flat",
    },
  },
  {
    id: "bare",
    label: "Bare",
    note: "Code and nothing else, on a transparent canvas.",
    apply: {
      frame: "none",
      tabs: false,
      sidebar: false,
      activityBar: false,
      statusBar: false,
      breadcrumbs: false,
      minimap: false,
      lineNumbers: false,
      indentGuides: false,
      background: "none",
      padding: 0,
      radius: 0,
      shadow: 0,
      device: "none",
      tilt: "flat",
      reflection: 0,
      inset: false,
    },
  },
  {
    id: "desk",
    label: "On a laptop",
    note: "The editor filling a laptop screen, with a reflection under it.",
    apply: {
      device: "laptop",
      shell: "silver",
      tilt: "flat",
      rotate: 0,
      reflection: 0.22,
      frame: "mac",
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      breadcrumbs: false,
      minimap: true,
      lineNumbers: true,
      padding: 72,
      radius: 8,
      shadow: 3,
      fontSize: 12,
    },
  },
  {
    id: "browser",
    label: "In a browser",
    note: "An address bar on top. For anything that runs on a page.",
    apply: {
      device: "browser",
      tilt: "flat",
      frame: "mac",
      tabs: true,
      sidebar: false,
      activityBar: false,
      statusBar: false,
      breadcrumbs: false,
      minimap: false,
      lineNumbers: true,
      padding: 60,
      radius: 11,
      shadow: 3,
      reflection: 0.22,
      fontSize: 14,
    },
  },
];
