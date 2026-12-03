import type { Mark } from "./annotate";
import { DEFAULT_BACKGROUND } from "./backgrounds";
import { defaultFilename, extensionFor } from "./languages";
import { DEFAULT_FONT_ID } from "./fonts";
import type { EditorStyleId } from "./editors";
import type { DeviceId, ShellId } from "./frames";
import { DEFAULT_THEME } from "./themes";

/** Per-line emphasis. One line holds at most one of these. */
export type LineMark = "focus" | "add" | "remove" | "warn";

export type Frame = "auto" | "16:9" | "4:3" | "1:1" | "1.91:1" | "4:5" | "3:4" | "9:16";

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

  /**
   * A screenshot, in place of this pane's code.
   *
   * A pane holds a picture the same way an editor holds an image file: open
   * one in VS Code and you get a tab, a breadcrumb and the picture where the
   * text would be. That is why this lives on the pane rather than on the
   * composition — it makes a screenshot beside code free, because the split
   * layout already knows how to put two panes next to each other and does not
   * care what is in them.
   *
   * It also removed a special case rather than adding one: the whole-window
   * screenshot, which used to be its own branch through the layout and the
   * renderer, is now simply the case where the only pane holds a picture.
   *
   * The image is a data URL read in the tab. Like an uploaded background it
   * never reaches a server, which also means a composition holding one cannot
   * be shared by link: the whole picture would have to fit in the URL.
   */
  shot?: Shot;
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
  /**
   * A small "Codeshots" mark in the corner of the export.
   *
   * On by default, and one checkbox to turn off. Every exported picture goes
   * somewhere this product is not, and a mark is the only way anybody seeing
   * it finds out what made it. It is deliberately quiet — the code is the
   * subject — and it never overlaps the window or a signature, so leaving it
   * on costs the picture nothing.
   */
  credit: boolean;
  /** Language name in the corner of the editor. */
  langBadge: boolean;

  /** Only meaningful with a device, where the screen has its own shape. */
  shotFit: ShotFit;

  /**
   * The row along the top of a handset screen.
   *
   * Drawn over whatever is on the screen, code or screenshot alike, because on
   * a real phone it is. It was fixed at 9:41 with four bars and a full
   * battery, which is the Apple keynote default and fine until somebody wants
   * their own: a screenshot taken at 2am reads differently with 2:14 and a
   * red battery on it than with a showroom 9:41.
   */
  status: StatusBar;
};

export type StatusBar = {
  /** Whatever they type. Not a clock: an export is a file, and a file is read later. */
  time: string;
  /** 0 to 100. Under 20 it turns red, as a phone's does. */
  battery: number;
  /** Bars lit, 0 to 4. */
  signal: number;
  wifi: boolean;
  bluetooth: boolean;
  /** The bell with a line through it: the phone is on silent. */
  silent: boolean;
  /** Something is playing. */
  music: boolean;
};

/**
 * How a screenshot sits in a screen that is not its shape.
 *
 * With no device these are the same thing, because the window was measured
 * from the image. With one they are not: a phone screen is 19.5:9 and a
 * monitor is 16:9 whatever you put on them.
 *
 * `fill` covers the screen and loses the overflowing edges. `fit` shows all of
 * it and leaves the screen visible around it. Neither is right in general,
 * which is why it is a control: filling is what somebody picking a phone
 * wanted to see, and fitting is what somebody whose screenshot has something
 * important at the edge needs.
 */
export type ShotFit = "fit" | "fill";

export type Shot = {
  /** A data URL. Held in the tab, never uploaded. */
  src: string;
  /** The image's own pixel size, so the window takes its exact shape. */
  w: number;
  h: number;
  /** What a screen reader is told it is. */
  alt: string;
  /**
   * Boxes, arrows, text and highlights drawn over the picture.
   *
   * Vector, and kept that way: they are drawn by the renderer into the export
   * rather than painted into the raster, so they stay crisp at any size and
   * can still be moved afterwards. An arrow is almost never in the right place
   * the first time.
   *
   * Redaction is deliberately not one of these. Painting a black box over an
   * image leaves the image underneath it in the file, which is a covering
   * rather than a redaction, so that one burns into the pixels instead.
   */
  marks?: Mark[];
  /**
   * The image as it arrived, kept only while it has been cropped since.
   *
   * A crop here is destructive on purpose: the removed pixels are gone from
   * the data URL rather than hidden behind a viewBox, so an exported file
   * cannot be opened to recover what was cropped away. For a screenshot of a
   * dashboard that is the difference between cropping and pretending to.
   *
   * This is what makes that reversible inside the editor, and it is a field on
   * the shot rather than an undo entry because a crop outlives everything a
   * person does after it. "Undo twelve times to get your picture back" is not
   * an answer.
   *
   * It never reaches an export: the renderer embeds `src` and nothing else,
   * so the pixels a crop removed are absent from the SVG and from every raster
   * made out of it. This copy lives in the tab, for as long as the tab does.
   */
  original?: { src: string; w: number; h: number };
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

/**
 * Where a line wraps unless somebody says otherwise.
 *
 * It used to be "never", which is only the right answer for code that happens
 * to be narrow. One ordinary `fetch(...)` call with a template literal and a
 * headers object is 190 characters, and unwrapped that is a 2,000px picture
 * with text too small to read — the exact image nobody wants to post. Eighty
 * is the width the surrounding culture already agreed on, from punched cards
 * through to every linter's default, so it is also the width most code is
 * already written to.
 *
 * Zero still means "do not wrap", and a shared link that predates this carries
 * no wrap setting, so it keeps rendering exactly as it was made.
 */
export const DEFAULT_WRAP = 80;

/** Columns a phone wraps at. See `forDevice` for why it is not wider. */
const PHONE_WRAP = 36;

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
    wrapAt: DEFAULT_WRAP,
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
      wrapAt: DEFAULT_WRAP,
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
  /*
   * Graphite, not silver.
   *
   * Every canvas this tool ships is dark, and a near-white body on a dark
   * canvas is the brightest object in the picture — so the first thing anybody
   * saw when they turned a device on was the case, not their code. A dark
   * finish puts the screen back in charge, and the pale ones are still one tap
   * away for anyone who wants a laptop that looks like it is sitting in a
   * showroom.
   */
  shell: "graphite",
  url: "localhost:3000",
  tilt: "flat",
  rotate: 0,
  reflection: 0,
  glass: 0,
  inset: true,

  background: DEFAULT_BACKGROUND,
  backgroundImage: "",
  /*
   * Filling, not fitting.
   *
   * With no device they are identical, so this only decides what a screenshot
   * does once somebody puts it in a phone or on a monitor — and there, bars
   * down both sides read as the tool failing to do its job. Covering looks
   * like the thing it is meant to look like. Anyone who needs every pixel can
   * say so in one click.
   */
  shotFit: "fill",
  // 9:41 is the time Apple has shown in every keynote since the first iPhone,
  // so it is the one time nobody reads as a real one.
  status: { time: "9:41", battery: 100, signal: 4, wifi: true, bluetooth: false, silent: false, music: false },
  /*
   * The first picture anybody sees is this one, and the promise on the landing
   * page is "get one worth posting". A flat window on a flat canvas is not
   * that: it is the starting point somebody then has to go and improve, which
   * is work the product exists to save them. A little light across the canvas
   * and a little fall-off at the edges is the difference between a screenshot
   * and a photograph, and costs nothing to carry.
   */
  light: 0.4,
  lightAngle: 20,
  grain: 0,
  vignette: 0.14,
  padding: 56,
  radius: 12,
  // Deliberately not the deepest: a control is only meaningful if the default
  // is not already at the end of its range.
  shadow: 2,
  shape: "auto",
  signature: "",
  credit: true,
  langBadge: false,
};

/**
 * Whether every pane holds a picture.
 *
 * The test for "this composition is a screenshot" rather than "this
 * composition contains one", and the difference decides whether there is any
 * editor chrome. A lone screenshot is not a file, so a tab strip over it and a
 * gutter down its side are claims about it that are not true. A screenshot
 * *beside code* is a different thing: there, the window really is an editor,
 * and the picture is a file open in it — which is exactly what an editor looks
 * like with an image open, tab and all.
 */
export function isShotOnly(snippet: Snippet): boolean {
  return snippet.panes.length > 0 && snippet.panes.every((pane) => Boolean(pane.shot));
}

/** Whether anything here is a picture, which is what a link cannot carry. */
export function hasShot(snippet: Snippet): boolean {
  return snippet.panes.some((pane) => Boolean(pane.shot));
}

/** The first picture in the composition, for naming an export after it. */
export function firstShot(snippet: Snippet): Shot | undefined {
  return snippet.panes.find((pane) => pane.shot)?.shot;
}

/** A pane holding a picture, with the fields code panes need left sensible. */
export function shotPane(shot: Shot): Pane {
  return { ...newPane({ lang: "text", title: shot.alt }), shot };
}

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
  /*
   * A screenshot has no editor chrome, because it is not a file.
   *
   * A tab strip over somebody's dashboard, a gutter down the side of a
   * photograph, a status bar reading `Ln 1, Col 1` under a picture of
   * Figma: every one of those is the product claiming something about the
   * image that is not true. What a screenshot *can* keep is the window
   * itself, the traffic lights and the address bar, because a screenshot of
   * a web page in a browser frame is the single most common thing anybody
   * wants from a tool like this.
   */
  if (isShotOnly(snippet)) {
    return {
      ...snippet,
      sidebar: false,
      activityBar: false,
      statusBar: false,
      tabs: false,
      breadcrumbs: false,
      minimap: false,
      lineNumbers: false,
      indentGuides: false,
      langBadge: false,
      // Two screenshots side by side is a before and an after, and that is
      // worth having. Only a lone one has nothing to be split from.
      split: snippet.panes.length > 1 ? snippet.split : "none",
    };
  }

  if (snippet.device !== "phone" && snippet.device !== "phone-wide") return snippet;

  return {
    ...snippet,
    sidebar: false,
    activityBar: false,
    minimap: false,
    breadcrumbs: false,
    // A desktop status bar does not go on a phone. It is a single row of eight
    // separate readings sized for a thousand-point window, and at phone width
    // the right-hand half is cut off mid-word and the rest of it lands on top
    // of the home indicator. Nothing is lost by dropping it: every reading in
    // it is about an editing session, and this is a picture of a file.
    statusBar: false,
    split: "none",
    /*
     * Bigger type on a phone, and fewer columns to go with it.
     *
     * These are one change, not two. A phone screen is a fixed shape, so the
     * only thing that decides how much of it the code covers is how many
     * columns wide the code is: raising the point size on its own grows the
     * screen by exactly as much and leaves the picture identical. Dropping
     * from forty-six columns to thirty-six takes the code from filling about
     * two thirds of the screen to filling four fifths, and raising the point
     * size by a fifth puts the screen back to the size it was — so the phone
     * is the same phone, with larger, more legible text in it.
     *
     * It is also what a phone actually does. No editor on a 390-point screen
     * shows forty-six columns of eleven-point type; it shows about thirty-six
     * of something you can read at arm's length.
     */
    fontSize: Math.min(28, Math.max(16, Math.round(snippet.fontSize * 1.2))),
    panes: snippet.panes.slice(0, 1).map((pane) => ({
      ...pane,
      // One file, named once. A row of background tabs with close crosses and
      // unsaved dots is a desktop idea; on a phone it is clutter in the one
      // place there is no room for any.
      ghostTabs: [],
      // Long lines are wrapped rather than allowed to widen the screen: a
      // phone that grows sideways to fit a line of code is not a phone.
      wrapAt: pane.wrapAt > 0 ? Math.min(pane.wrapAt, PHONE_WRAP) : PHONE_WRAP,
    })),
  };
}

/**
 * The panes `forDevice` would leave behind, so the editor can say so.
 *
 * Dropping them is right — there is no honest way to show two files side by
 * side on a phone — but doing it silently is not. The pane stays in the
 * document and comes back the moment the device does, so this reports what is
 * hidden rather than what was destroyed.
 */
/**
 * A pane moved to another language, names and all.
 *
 * Changing the language used to leave `retry.ts` on screen with a TypeScript
 * icon beside it and `client.ts, index.ts` behind it, while the code in the
 * window was Go — three statements about the file, two of them now false. The
 * language is the only one of them anybody set deliberately, so it is the one
 * the others follow.
 *
 * The rule is the stem stays and the extension changes: `retry.ts` becomes
 * `retry.go`. An earlier attempt only renamed a file still carrying the name
 * the product had given it, which sounds more careful and is useless in
 * practice — the sample everybody starts from is called `retry.ts`, a name
 * nobody typed and that test could not tell from one somebody had. Keeping the
 * stem respects the part of the name a person actually chooses while letting
 * the part that is a fact about the file stay true.
 *
 * A name with no extension at all is left exactly as it is: `Dockerfile` and
 * `Makefile` are whole names, not stems waiting for a suffix.
 */
/**
 * `fresh` keeps nothing of the old name.
 *
 * The stem rule above is right when somebody picks a language from the rail —
 * they still have the file they had, in another language, and `api.ts`
 * becoming `api.py` is what they meant. It is wrong when the language was
 * *detected*, because then the code in the pane is not the code the name was
 * given to. Paste Zig over the JavaScript sample and the stem rule produces
 * `slug.zig`: a stem from a file that no longer exists, attached to an
 * extension from a file nobody has named. `main.zig` claims less and is true.
 */
export function forLanguage(pane: Pane, lang: string, options?: { fresh?: boolean }): Partial<Pane> {
  const ext = extensionFor(lang);
  const title = options?.fresh ? defaultFilename(lang) : retitle(pane.title, ext, lang);
  const patch: Partial<Pane> = { lang, title };
  if (pane.ghostTabs.length) {
    patch.ghostTabs = options?.fresh ? [] : pane.ghostTabs.map((t) => retitle(t, ext, lang));
  }
  return patch;
}

function retitle(name: string, ext: string, lang: string): string {
  const trimmed = name.trim();
  if (!trimmed) return defaultFilename(lang);

  const dot = trimmed.lastIndexOf(".");
  // No extension to swap. `Dockerfile` is the file's whole name.
  if (dot <= 0) return trimmed;
  // The language's own first choice already has no extension, so a name with
  // one cannot be carried across to it.
  if (!ext || ext === "Dockerfile") return defaultFilename(lang);
  return `${trimmed.slice(0, dot)}.${ext}`;
}

export function panesHiddenBy(snippet: Snippet): Pane[] {
  const kept = forDevice(snippet).panes;
  return snippet.panes.filter((p) => !kept.some((k) => k.id === p.id));
}

export const FRAME_RATIOS: Record<Exclude<Frame, "auto">, number> = {
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "1:1": 1,
  "1.91:1": 1.91,
  // 1080×1350. The portrait feed shape on Instagram, LinkedIn and Facebook,
  // and the one size every current guide names as the most versatile.
  "4:5": 4 / 5,
  "3:4": 3 / 4,
  // 1080×1920, for a story or a reel.
  "9:16": 9 / 16,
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
/**
 * Is a line singled out, and does that line still exist?
 *
 * The second half is the whole point. Marks are keyed by line number, so a
 * focus on line 9 of an eleven-line snippet survives pasting a four-line one —
 * and then every line is dimmed in deference to a line that is no longer
 * there, which looks like the renderer has failed rather than like a stale
 * mark. Dimming is only ever worth it if something is left undimmed.
 */
export function focusActive(marks: Record<number, LineMark>, lineCount?: number): boolean {
  return Object.entries(marks).some(
    ([line, mark]) =>
      mark === "focus" && (lineCount === undefined || (Number(line) >= 1 && Number(line) <= lineCount)),
  );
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
  /**
   * Applied to every pane, over the top of whatever is in them.
   *
   * Some looks are not expressible as window chrome. A terminal is not an
   * editor with the furniture switched off — it is a different kind of pane,
   * with no line numbers, no indent guides and a shell session in it rather
   * than a file. Never carries `code`: the whole point of a preset is that it
   * restyles what you already pasted.
   */
  pane?: Omit<Partial<Pane>, "code" | "id">;
};

/**
 * Every key a preset is responsible for.
 *
 * Presets used to set only the keys each one cared about, which meant they
 * leaked into each other: Docs turned the canvas to paper, and the next
 * preset, having no opinion about backgrounds, left it there — so "Social
 * post" came out as big type on notepaper. A preset is a complete answer to
 * "what should this picture look like", so each one states the whole answer,
 * and `base` is the list it has to answer.
 *
 * That includes the theme. An earlier version left it out, on the grounds
 * that a theme is a choice people make for themselves — but four of these
 * looks are colour stories that only work on a particular theme, and the
 * moment one of them set a light theme, every preset after it inherited it.
 * Half the list came out light and there was no way back except picking a
 * theme by hand. Either all of them state it or none can, and "none" would
 * mean no Docs, no Blueprint, no Print and no Glass. So all of them state it.
 *
 * The same argument caught the editor style a second time. The note here used
 * to say the editor was left out because no look depended on it — true when it
 * was written, and false the moment Vim Ninja was added. Vim Ninja sets
 * Neovim, and Neovim draws relative line numbers, a modeline, and tilde rows
 * past the end of the buffer; every preset chosen afterwards inherited all
 * three. "Editor capture" came out with a NORMAL statusline instead of VS
 * Code's tabs and tree, and Social post and Neon grew a field of empty space
 * underneath the code, which was Neovim's filler rows with nothing in them.
 *
 * So the editor is stated too. The typeface is the only thing left out, and
 * the rule for keeping it that way is simple: the moment a preset wants to
 * name a font, every preset has to name one.
 */
function base(over: Partial<Snippet>): Partial<Snippet> {
  return {
    theme: DEFAULT_THEME,
    editor: "vscode",
    background: DEFAULT_BACKGROUND,
    frame: "mac",
    tabs: false,
    sidebar: false,
    activityBar: false,
    statusBar: false,
    breadcrumbs: false,
    minimap: false,
    lineNumbers: true,
    indentGuides: true,
    radius: 12,
    shadow: 2,
    padding: 56,
    fontSize: 14,
    lineHeight: 1.6,
    device: "none",
    shell: "graphite",
    tilt: "flat",
    rotate: 0,
    reflection: 0,
    glass: 0,
    light: 0,
    grain: 0,
    vignette: 0,
    shape: "auto",
    inset: true,
    langBadge: false,
    ...over,
  };
}

export const PRESETS: Preset[] = [
  {
    id: "editor",
    label: "Editor capture",
    note: "Looks like a screenshot of the real thing. Tabs, tree, status bar.",
    apply: base({
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      breadcrumbs: true,
      minimap: true,
      radius: 10,
      shadow: 3,
      padding: 64,
      fontSize: 13,
    }),
  },
  {
    id: "thread",
    label: "Social post",
    // No forced aspect ratio here, deliberately. Every feed shows a code image
    // between about 2:1 and 3:4 without cropping it, and forcing a shape on a
    // near-square window cannot make the window bigger — it can only add dead
    // canvas down the sides. Shape is a control of its own for anyone who
    // needs an exact 16:9 or 1:1; a preset's job is the look.
    note: "Big type, no clutter, deep colour. Reads at feed size on a phone.",
    apply: base({
      background: "horizon-dusk",
      radius: 14,
      padding: 64,
      fontSize: 17,
      lineHeight: 1.65,
      lineNumbers: false,
      indentGuides: false,
      shadow: 3,
      light: 0.45,
      vignette: 0.12,
    }),
  },
  {
    id: "docs",
    label: "Docs",
    note: "A light, quiet block that sits inside a written page.",
    apply: base({
      theme: "github-light-default",
      background: "paper",
      frame: "none",
      tabs: true,
      radius: 8,
      shadow: 1,
      padding: 28,
      inset: false,
    }),
  },
  {
    id: "slide",
    label: "Slide",
    note: "16:9, generous margins, sized to be read from the back row.",
    apply: base({
      shape: "16:9",
      padding: 80,
      fontSize: 18,
      lineHeight: 1.7,
      shadow: 3,
      lineNumbers: false,
    }),
  },
  {
    id: "terminal",
    label: "Terminal",
    note: "A shell session: no line numbers, no gutter, just the prompt.",
    apply: base({
      theme: "vesper",
      background: "ink",
      tabs: true,
      lineNumbers: false,
      indentGuides: false,
      radius: 10,
      shadow: 3,
      padding: 52,
      fontSize: 14,
      lineHeight: 1.55,
    }),
    /*
     * Only the kind. Nothing else.
     *
     * This briefly also set the language to `shellsession` and the file name
     * to `zsh`, which looked right for exactly as long as the Terminal preset
     * was selected. Those are facts about your content, not about the look, so
     * overwriting them destroyed something a preset has no business touching —
     * and because the other presets had no opinion about file names, every
     * window after it was still called `zsh` and still highlighted as shell.
     * The kind is enough: it takes the gutter and the indent guides away,
     * which is the whole visual difference between an editor and a terminal.
     */
    pane: { kind: "terminal" },
  },
  {
    id: "vim-ninja",
    label: "Vim Ninja",
    /*
     * "Vim ninja" is not a formal term — it is what the Vim community calls
     * somebody fluent enough to edit, in their own words, "like lightning
     * without ever leaving the home row". It is a compliment about speed and
     * about never reaching for the mouse.
     *
     * So this preset removes everything a mouse would be for. No tab strip to
     * click, no file tree, no minimap to drag, no traffic lights, no window at
     * all. What is left is what Neovim actually puts on screen: relative line
     * numbers with the absolute one on the cursor line, tildes past the end of
     * the buffer, and a powerline statusline with the mode in the first block.
     */
    note: "Neovim as it really looks: relative numbers, tildes, a modeline. No mouse anywhere.",
    apply: base({
      editor: "neovim",
      theme: "gruvbox-dark-medium",
      background: "ink",
      frame: "none",
      tabs: false,
      sidebar: false,
      activityBar: false,
      minimap: false,
      breadcrumbs: false,
      // The statusline is the modeline, and the relative numbers are the
      // single most recognisable thing about a Vim window. Both stay.
      statusBar: true,
      lineNumbers: true,
      indentGuides: false,
      radius: 8,
      shadow: 2,
      padding: 48,
      fontSize: 14,
      lineHeight: 1.55,
      inset: false,
    }),
  },
  {
    id: "glass",
    label: "Glass",
    // The second preset that names a theme, for the same reason Docs does:
    // the whole effect is a colour story. Frosting a near-black window over a
    // near-black canvas transmits nothing — the alpha is applied, and there is
    // simply nothing behind it to see. It needs a bright canvas and a light
    // window before anyone can tell the glass is there at all.
    note: "The canvas showing through a frosted window, lit from one side.",
    apply: base({
      theme: "github-light-default",
      background: "ribbon-day",
      glass: 0.5,
      light: 0.7,
      lightAngle: 35,
      grain: 0.16,
      vignette: 0.18,
      radius: 18,
      shadow: 3,
      padding: 76,
      fontSize: 15,
      tabs: true,
    }),
  },
  {
    id: "perspective",
    label: "Perspective",
    // The one preset that uses the stage rather than the window. Everything
    // else here is a flat picture of an editor; this one puts the editor on a
    // surface, which is what the tilt and the reflection were built for.
    note: "Laid back on a surface, with the window reflected in it.",
    apply: base({
      background: "horizon-deep",
      tilt: "desk",
      rotate: -3,
      reflection: 0.3,
      tabs: true,
      radius: 12,
      shadow: 3,
      padding: 80,
      fontSize: 14,
      light: 0.5,
      vignette: 0.22,
    }),
  },
  {
    id: "blueprint",
    label: "Blueprint",
    // Ruled paper, a flat window and no shadow at all. Reads as a diagram
    // rather than as a screenshot, which is what you want beside prose that
    // is explaining the code rather than showing it off.
    note: "Flat on ruled paper. For code being explained, not shown off.",
    apply: base({
      theme: "github-light-default",
      background: "graph-light",
      frame: "none",
      lineNumbers: true,
      indentGuides: true,
      radius: 4,
      shadow: 0,
      padding: 40,
      fontSize: 14,
      inset: false,
    }),
  },
  {
    id: "neon",
    label: "Neon",
    note: "Hard light, deep colour, a heavy edge. Made to stop a scroll.",
    apply: base({
      theme: "synthwave-84",
      background: "bloom-violet",
      radius: 16,
      shadow: 3,
      padding: 72,
      fontSize: 16,
      lineHeight: 1.65,
      lineNumbers: false,
      indentGuides: false,
      light: 0.95,
      lightAngle: 310,
      vignette: 0.42,
      grain: 0.1,
    }),
  },
  {
    id: "print",
    label: "Print",
    // Paper stock rather than a canvas colour: the grain is the point, so the
    // window is flat and frameless and gets out of its way.
    note: "Newsprint and ink. A code block in something that was printed.",
    apply: base({
      theme: "github-light-default",
      background: "newsprint",
      frame: "none",
      tabs: false,
      lineNumbers: false,
      indentGuides: false,
      radius: 2,
      shadow: 0,
      padding: 48,
      fontSize: 15,
      lineHeight: 1.7,
      grain: 0.3,
      inset: false,
    }),
  },
  {
    id: "minimal",
    label: "Minimal",
    note: "No window, no numbers. A soft gradient and the code on it.",
    apply: base({
      background: "graphite",
      frame: "none",
      tabs: false,
      lineNumbers: false,
      indentGuides: false,
      radius: 16,
      shadow: 2,
      padding: 72,
      fontSize: 16,
      lineHeight: 1.7,
      inset: false,
    }),
  },
  {
    id: "desk",
    label: "On a laptop",
    note: "The editor filling a laptop screen, with a reflection under it.",
    apply: base({
      device: "laptop",
      reflection: 0.22,
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      minimap: true,
      padding: 72,
      radius: 8,
      shadow: 3,
      fontSize: 12,
    }),
  },
  {
    id: "monitor",
    label: "On a monitor",
    /*
     * The reflection is stronger here than on the laptop, and deliberately.
     *
     * A laptop's base sits flat on whatever it is on, so there is almost
     * nothing of it to mirror. A monitor stands on a stand: its foot meets the
     * surface at one small point and the whole panel is up in the air above
     * it, which is the shape a floor reflection actually reads from. Spending
     * more of it is what makes the thing look placed rather than pasted.
     */
    note: "A desktop display on its stand, standing on a reflective floor.",
    apply: base({
      device: "monitor",
      reflection: 0.42,
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      minimap: true,
      padding: 76,
      radius: 6,
      shadow: 3,
      fontSize: 12,
    }),
  },
  {
    id: "ultrawide",
    label: "On an ultrawide",
    note: "21:9, wide enough for two files. Explorer open, nothing squeezed.",
    apply: base({
      device: "monitor-wide",
      reflection: 0.38,
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      minimap: true,
      breadcrumbs: true,
      padding: 72,
      radius: 6,
      shadow: 3,
      fontSize: 12,
    }),
  },
  {
    id: "phone",
    label: "On a phone",
    // The device decides the rest: `forDevice` drops the desktop chrome, wraps
    // narrower and sizes the type up, so this only has to say "a phone".
    note: "A phone screen, held in the frame. The chrome adapts itself.",
    apply: base({
      device: "phone",
      background: "horizon-dawn",
      reflection: 0.18,
      padding: 64,
      shadow: 3,
    }),
  },
  {
    id: "browser",
    label: "In a browser",
    note: "An address bar on top. For anything that runs on a page.",
    apply: base({
      device: "browser",
      tabs: true,
      padding: 60,
      radius: 11,
      shadow: 3,
      reflection: 0.22,
    }),
  },
  {
    id: "bare",
    label: "Bare",
    note: "Code and nothing else, on a transparent canvas.",
    apply: base({
      frame: "none",
      background: "none",
      lineNumbers: false,
      indentGuides: false,
      padding: 0,
      radius: 0,
      shadow: 0,
      inset: false,
    }),
  },
];
