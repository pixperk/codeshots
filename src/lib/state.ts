import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { CustomTheme } from "./themes";
import { DEFAULT_SNIPPET, DEFAULT_WRAP, type LineMark, type Pane, type Snippet, newPane } from "./snippet";

/**
 * A composition, packed small enough to live in a link.
 *
 * There is no database behind a shared Codeshots link. The whole thing — every
 * pane's code, the theme, the marks, every setting, and a custom theme if one
 * is in use — is deflated and base64url'd into the URL, so a link needs no
 * account, cannot rot, works offline once the page is cached, and keeps the
 * code on the two machines that were always going to see it. Nothing anyone
 * pastes is stored on a server.
 *
 * An uploaded background is the one thing deliberately left out: a wallpaper
 * is megabytes of base64 and would blow past what any client will carry.
 *
 * The trade is length: a 40-line snippet packs to roughly 700 characters, which
 * browsers and chat clients handle, though it is not pretty in a tweet.
 * `fits()` says when a link has grown past what is reasonable to paste.
 */

const VERSION = 2;

const MARK_CODES: Record<LineMark, string> = { focus: "f", add: "a", remove: "r", warn: "w" };
const MARK_FROM: Record<string, LineMark> = { f: "focus", a: "add", r: "remove", w: "warn" };

/** Short keys, because every byte shows up in the URL. */
type PackedPane = {
  c: string;
  l?: string;
  t?: string;
  g?: string[];
  m?: Record<string, string>;
  s?: number;
  w?: number;
  k?: "terminal";
  cp?: string;
};

type Packed = {
  v: number;
  p: PackedPane[];
  sp?: string;
  th?: string;
  ct?: CustomTheme;
  fo?: string;
  fs?: number;
  lh?: number;
  lg?: 0 | 1;
  ts?: number;
  ed?: string;
  fr?: string;
  ti?: string;
  flags?: number;
  fd?: string;
  br?: string;
  dv?: string;
  sh?: string;
  url?: string;
  tl?: string;
  rot?: number;
  refl?: number;
  bg?: string;
  pd?: number;
  rd?: number;
  shd?: number;
  shp?: string;
  sg?: string;
  /** 0 when the Codeshots mark is switched off. Absent means on. */
  cr?: number;
  gl?: number;
  li?: number;
  la?: number;
  gr?: number;
  vg?: number;
  // `inset` and `langBadge` ride in `flags`.
};

/** Booleans packed into one integer; eight fields for two or three characters. */
const FLAGS: Array<keyof Snippet> = [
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
];

function packFlags(s: Snippet): number {
  return FLAGS.reduce((bits, key, i) => (s[key] ? bits | (1 << i) : bits), 0);
}

function unpackFlags(bits: number | undefined): Partial<Snippet> {
  if (bits === undefined) return {};
  const out: Record<string, boolean> = {};
  FLAGS.forEach((key, i) => {
    out[key] = Boolean(bits & (1 << i));
  });
  return out as Partial<Snippet>;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  const b64 = typeof btoa === "function" ? btoa(binary) : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  if (typeof atob === "function") {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, "base64"));
}

/** Only values that differ from the default are written. */
function diff<T>(value: T, fallback: T): T | undefined {
  return value === fallback ? undefined : value;
}

export function encodeSnippet(snippet: Snippet, customTheme?: CustomTheme): string {
  const d = DEFAULT_SNIPPET;
  const dp = d.panes[0];

  const packed: Packed = {
    v: VERSION,
    p: snippet.panes.map((pane) => {
      const marks = Object.entries(pane.marks)
        .filter(([, v]) => v)
        .reduce<Record<string, string>>((acc, [line, mark]) => {
          acc[line] = MARK_CODES[mark];
          return acc;
        }, {});

      const out: PackedPane = { c: pane.code };
      if (pane.lang !== dp.lang) out.l = pane.lang;
      if (pane.title) out.t = pane.title;
      if (pane.ghostTabs.length) out.g = pane.ghostTabs;
      if (Object.keys(marks).length) out.m = marks;
      if (pane.startLine !== 1) out.s = pane.startLine;
      // Always written, including the zero that means "do not wrap".
      // Leaving it out when it was zero made "absent" and "off" the same
      // thing, and a restored draft therefore came back unwrapped however the
      // default was set — which is why turning wrapping on by default had no
      // effect on anybody who had already used the studio once.
      out.w = pane.wrapAt;
      if (pane.kind === "terminal") out.k = "terminal";
      if (pane.caption) out.cp = pane.caption;
      return out;
    }),
    sp: diff(snippet.split, d.split),
    th: diff(snippet.theme, d.theme),
    ct: customTheme,
    fo: diff(snippet.font, d.font),
    fs: diff(snippet.fontSize, d.fontSize),
    lh: diff(snippet.lineHeight, d.lineHeight),
    lg: snippet.ligatures === d.ligatures ? undefined : snippet.ligatures ? 1 : 0,
    ts: diff(snippet.tabSize, d.tabSize),
    ed: diff(snippet.editor, d.editor),
    fr: diff(snippet.frame, d.frame),
    ti: diff(snippet.title, d.title) || undefined,
    flags: packFlags(snippet) === packFlags(d) ? undefined : packFlags(snippet),
    fd: diff(snippet.folder, d.folder) || undefined,
    br: diff(snippet.branch, d.branch) || undefined,
    dv: diff(snippet.device, d.device),
    sh: diff(snippet.shell, d.shell),
    url: diff(snippet.url, d.url) || undefined,
    tl: diff(snippet.tilt, d.tilt),
    rot: diff(snippet.rotate, d.rotate),
    refl: diff(snippet.reflection, d.reflection),
    bg: diff(snippet.background, d.background),
    pd: diff(snippet.padding, d.padding),
    rd: diff(snippet.radius, d.radius),
    shd: diff(snippet.shadow, d.shadow),
    shp: diff(snippet.shape, d.shape),
    sg: diff(snippet.signature, d.signature) || undefined,
    // Written only when switched off, so the common case costs no characters.
    cr: snippet.credit ? undefined : 0,
    gl: diff(snippet.glass, d.glass),
    li: diff(snippet.light, d.light),
    la: diff(snippet.lightAngle, d.lightAngle),
    gr: diff(snippet.grain, d.grain),
    vg: diff(snippet.vignette, d.vignette),
  };

  const json = JSON.stringify(packed);
  return toBase64Url(deflateSync(strToU8(json), { level: 9 }));
}

export type Decoded = { snippet: Snippet; customTheme?: CustomTheme };

export function decodeSnippet(encoded: string): Decoded | null {
  try {
    const json = strFromU8(inflateSync(fromBase64Url(encoded)));
    const p = JSON.parse(json) as Packed;
    if (typeof p !== "object" || p === null || !Array.isArray(p.p) || p.p.length === 0) return null;

    const d = DEFAULT_SNIPPET;

    const panes: Pane[] = p.p.slice(0, 4).map((pp) => {
      const marks: Record<number, LineMark> = {};
      for (const [line, code] of Object.entries(pp.m ?? {})) {
        const mark = MARK_FROM[code];
        const num = Number(line);
        if (mark && Number.isInteger(num) && num > 0) marks[num] = mark;
      }
      return newPane({
        kind: pp.k === "terminal" ? "terminal" : "code",
        code: typeof pp.c === "string" ? pp.c : "",
        lang: str(pp.l, d.panes[0].lang),
        title: str(pp.t, "").slice(0, 120),
        ghostTabs: Array.isArray(pp.g) ? pp.g.slice(0, 6).map((t) => String(t).slice(0, 60)) : [],
        marks,
        startLine: num(pp.s, 1, 0, 1_000_000),
        // A link or draft that never said anything about wrapping predates
        // this setting, and gets today's default rather than "off".
        wrapAt: pp.w === undefined ? DEFAULT_WRAP : num(pp.w, DEFAULT_WRAP, 0, 400),
        caption: str(pp.cp, "").slice(0, 160),
      });
    });

    const snippet: Snippet = {
      ...d,
      panes,
      split: pick(p.sp, ["none", "row", "column"], d.split),
      theme: str(p.th, d.theme),
      font: str(p.fo, d.font),
      fontSize: num(p.fs, d.fontSize, 8, 48),
      lineHeight: num(p.lh, d.lineHeight, 1, 3),
      ligatures: bool(p.lg, d.ligatures),
      tabSize: num(p.ts, d.tabSize, 1, 8),
      editor: pick(p.ed, ["vscode", "jetbrains", "xcode", "zed", "sublime"], d.editor),
      frame: pick(p.fr, ["none", "mac", "win"], d.frame),
      title: str(p.ti, d.title).slice(0, 120),
      ...unpackFlags(p.flags),
      folder: str(p.fd, d.folder).slice(0, 48),
      branch: str(p.br, d.branch).slice(0, 48),
      device: pick(p.dv, ["none", "browser", "laptop"], d.device),
      shell: pick(p.sh, ["white", "silver", "graphite", "midnight", "black"], d.shell),
      url: str(p.url, d.url).slice(0, 160),
      tilt: str(p.tl, d.tilt),
      rotate: num(p.rot, d.rotate, -20, 20),
      reflection: num(p.refl, d.reflection, 0, 1),
      background: str(p.bg, d.background),
      backgroundImage: "",
      glass: num(p.gl, d.glass, 0, 1),
      light: num(p.li, d.light, 0, 1),
      lightAngle: num(p.la, d.lightAngle, 0, 360),
      grain: num(p.gr, d.grain, 0, 1),
      vignette: num(p.vg, d.vignette, 0, 1),
      padding: num(p.pd, d.padding, 0, 320),
      radius: num(p.rd, d.radius, 0, 48),
      shadow: num(p.shd, d.shadow, 0, 3) as Snippet["shadow"],
      shape: pick(p.shp, ["auto", "16:9", "4:3", "1:1", "1.91:1", "3:4"], d.shape),
      signature: str(p.sg, d.signature).slice(0, 48),
      credit: p.cr === 0 ? false : d.credit,
    };

    return { snippet, customTheme: validCustomTheme(p.ct) };
  } catch {
    return null;
  }
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function bool(v: unknown, fallback: boolean): boolean {
  if (v === 1 || v === true) return true;
  if (v === 0 || v === false) return false;
  return fallback;
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/**
 * A custom theme arrives from a URL somebody else wrote, so every field is
 * checked before it reaches the highlighter. The colours end up in generated
 * SVG, and a value that is not a colour has no business getting there.
 */
function validCustomTheme(v: unknown): CustomTheme | undefined {
  if (!v || typeof v !== "object") return undefined;
  const t = v as Record<string, unknown>;
  const hex = /^#[0-9a-fA-F]{6}$/;
  const keys: Array<keyof CustomTheme> = [
    "bg",
    "fg",
    "comment",
    "keyword",
    "string",
    "number",
    "func",
    "variable",
    "type",
    "constant",
    "operator",
    "punctuation",
  ];
  for (const k of keys) {
    if (typeof t[k] !== "string" || !hex.test(t[k] as string)) return undefined;
  }
  if (typeof t.name !== "string" || t.name.length === 0 || t.name.length > 40) return undefined;

  return {
    name: (t.name as string).replace(/[^\w \-.]/g, "").slice(0, 40) || "Imported",
    dark: t.dark !== false,
    ...(Object.fromEntries(keys.map((k) => [k, t[k]])) as Omit<CustomTheme, "name" | "dark">),
  };
}

/** Links much past this get mangled by clients that wrap long URLs. */
export const SAFE_URL_LENGTH = 7000;

export function fits(encoded: string, origin = ""): boolean {
  return origin.length + encoded.length + 10 < SAFE_URL_LENGTH;
}

export function studioUrl(snippet: Snippet, origin: string, customTheme?: CustomTheme): string {
  return `${origin}/studio#${encodeSnippet(snippet, customTheme)}`;
}

export function embedUrl(snippet: Snippet, origin: string, customTheme?: CustomTheme): string {
  return `${origin}/embed#${encodeSnippet(snippet, customTheme)}`;
}

/** The snippet of HTML somebody pastes into their own page. */
export function embedSnippetHtml(
  snippet: Snippet,
  origin: string,
  height: number,
  customTheme?: CustomTheme,
): string {
  const src = embedUrl(snippet, origin, customTheme);
  const title = snippet.panes[0]?.title || "Code snippet";
  return (
    `<iframe src="${src}" title="${title}" loading="lazy"` +
    ` style="border:0;width:100%;height:${Math.round(height)}px;color-scheme:normal"` +
    ` sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>`
  );
}
