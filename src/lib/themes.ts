import type { ThemeRegistrationResolved } from "shiki";
import { bundledThemesInfo } from "shiki";

/**
 * Themes, and the editor chrome that goes with them.
 *
 * A VS Code theme is not only token colours: it also carries the colours of the
 * sidebar, the tab strip, the status bar, the line-number gutter and the indent
 * guides. Codeshots reads those straight out of the theme, which is why a
 * snippet here looks like a capture of a real editor rather than code sitting
 * in a coloured box. Where a theme leaves a key out, the value is derived from
 * its background and foreground instead of guessed at.
 */

export type ThemeMeta = {
  id: string;
  label: string;
  dark: boolean;
  group: "Essential" | "Warm" | "Cool" | "High contrast" | "Light";
  /** background, text, keyword, string — painted by the picker without loading the theme. */
  swatch: [string, string, string, string];
};

/** The shortlist. Everything Shiki ships is still reachable; see `allThemes`. */
export const THEMES: ThemeMeta[] = [
  { id: "vitesse-dark", label: "Vitesse Dark", dark: true, group: "Essential", swatch: ["#121212", "#dbd7ca", "#4d9375", "#c98a7d"] },
  { id: "github-dark-default", label: "GitHub Dark", dark: true, group: "Essential", swatch: ["#0d1117", "#e6edf3", "#ff7b72", "#a5d6ff"] },
  { id: "one-dark-pro", label: "One Dark Pro", dark: true, group: "Essential", swatch: ["#282c34", "#abb2bf", "#c678dd", "#98c379"] },
  { id: "dracula", label: "Dracula", dark: true, group: "Essential", swatch: ["#282a36", "#f8f8f2", "#ff79c6", "#f1fa8c"] },
  { id: "tokyo-night", label: "Tokyo Night", dark: true, group: "Essential", swatch: ["#1a1b26", "#a9b1d6", "#bb9af7", "#9ece6a"] },
  { id: "catppuccin-mocha", label: "Catppuccin Mocha", dark: true, group: "Essential", swatch: ["#1e1e2e", "#cdd6f4", "#cba6f7", "#a6e3a1"] },
  { id: "nord", label: "Nord", dark: true, group: "Cool", swatch: ["#2e3440", "#d8dee9", "#81a1c1", "#a3be8c"] },
  { id: "poimandres", label: "Poimandres", dark: true, group: "Cool", swatch: ["#1b1e28", "#a6accd", "#5de4c7", "#5fb3a1"] },
  { id: "night-owl", label: "Night Owl", dark: true, group: "Cool", swatch: ["#011627", "#d6deeb", "#c792ea", "#ecc48d"] },
  { id: "material-theme-ocean", label: "Material Ocean", dark: true, group: "Cool", swatch: ["#0f111a", "#8f93a2", "#c792ea", "#c3e88d"] },
  { id: "ayu-dark", label: "Ayu Dark", dark: true, group: "Cool", swatch: ["#0b0e14", "#bfbdb6", "#ff8f40", "#aad94c"] },
  { id: "vesper", label: "Vesper", dark: true, group: "Warm", swatch: ["#101010", "#ffffff", "#a0a0a0", "#99ffe4"] },
  { id: "gruvbox-dark-medium", label: "Gruvbox Dark", dark: true, group: "Warm", swatch: ["#282828", "#ebdbb2", "#fb4934", "#b8bb26"] },
  { id: "everforest-dark", label: "Everforest Dark", dark: true, group: "Warm", swatch: ["#2d353b", "#d3c6aa", "#e67e80", "#a7c080"] },
  { id: "rose-pine", label: "Rosé Pine", dark: true, group: "Warm", swatch: ["#191724", "#e0def4", "#31748f", "#f6c177"] },
  { id: "kanagawa-wave", label: "Kanagawa Wave", dark: true, group: "Warm", swatch: ["#1f1f28", "#dcd7ba", "#957fb8", "#98bb6c"] },
  { id: "monokai", label: "Monokai", dark: true, group: "High contrast", swatch: ["#272822", "#f8f8f2", "#f92672", "#e6db74"] },
  { id: "synthwave-84", label: "Synthwave '84", dark: true, group: "High contrast", swatch: ["#262335", "#ffffff", "#fede5d", "#ff8b39"] },
  { id: "github-dark-high-contrast", label: "GitHub High Contrast", dark: true, group: "High contrast", swatch: ["#0a0c10", "#f0f3f6", "#ff9492", "#addcff"] },
  { id: "laserwave", label: "Laserwave", dark: true, group: "High contrast", swatch: ["#27212e", "#e0dfe1", "#eb64b9", "#b4dce7"] },
  { id: "andromeeda", label: "Andromeeda", dark: true, group: "High contrast", swatch: ["#23262e", "#d5ced9", "#f92672", "#00e8c6"] },
  { id: "github-light-default", label: "GitHub Light", dark: false, group: "Light", swatch: ["#ffffff", "#1f2328", "#cf222e", "#0a3069"] },
  { id: "vitesse-light", label: "Vitesse Light", dark: false, group: "Light", swatch: ["#ffffff", "#393a34", "#1e754f", "#b56959"] },
  { id: "catppuccin-latte", label: "Catppuccin Latte", dark: false, group: "Light", swatch: ["#eff1f5", "#4c4f69", "#8839ef", "#40a02b"] },
  { id: "solarized-light", label: "Solarized Light", dark: false, group: "Light", swatch: ["#fdf6e3", "#657b83", "#859900", "#2aa198"] },
  { id: "min-light", label: "Min Light", dark: false, group: "Light", swatch: ["#ffffff", "#24292e", "#1976d2", "#22863a"] },
  { id: "rose-pine-dawn", label: "Rosé Pine Dawn", dark: false, group: "Light", swatch: ["#faf4ed", "#575279", "#286983", "#ea9d34"] },
  { id: "everforest-light", label: "Everforest Light", dark: false, group: "Light", swatch: ["#fdf6e3", "#5c6a72", "#f85552", "#8da101"] },
];

export const DEFAULT_THEME = "vitesse-dark";

const BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export const THEME_GROUPS = ["Essential", "Cool", "Warm", "High contrast", "Light", "Yours"] as const;

export type ThemeGroup = (typeof THEME_GROUPS)[number];

/** Every theme Shiki ships, for the "all themes" list. */
export function allThemes(): Array<{ id: string; label: string; dark: boolean; curated: boolean }> {
  return bundledThemesInfo.map((t) => ({
    id: t.id,
    label: t.displayName,
    dark: t.type !== "light",
    curated: BY_ID.has(t.id),
  }));
}

export function themeMeta(id: string): ThemeMeta | undefined {
  return BY_ID.get(id);
}

export function themeLabel(id: string): string {
  if (id.startsWith(CUSTOM_PREFIX)) return id.slice(CUSTOM_PREFIX.length);
  return BY_ID.get(id)?.label ?? bundledThemesInfo.find((t) => t.id === id)?.displayName ?? id;
}

export function isDarkTheme(id: string): boolean {
  const curated = BY_ID.get(id);
  if (curated) return curated.dark;
  return bundledThemesInfo.find((t) => t.id === id)?.type !== "light";
}

// ---------------------------------------------------------------------------
// Custom themes
// ---------------------------------------------------------------------------

export const CUSTOM_PREFIX = "custom:";

/**
 * A theme somebody built themselves.
 *
 * Twelve colours rather than the two hundred a real VS Code theme defines:
 * these are the ones that actually change how a snippet reads, and everything
 * else — sidebar, tabs, gutter, status bar — is derived from them, so a custom
 * theme gets the same complete editor chrome a bundled one does.
 */
export type CustomTheme = {
  /** Stored without the `custom:` prefix; `themeId()` adds it. */
  name: string;
  dark: boolean;
  bg: string;
  fg: string;
  comment: string;
  keyword: string;
  string: string;
  number: string;
  func: string;
  variable: string;
  type: string;
  constant: string;
  operator: string;
  punctuation: string;
};

export function themeId(custom: CustomTheme): string {
  return CUSTOM_PREFIX + custom.name;
}

export function isCustomTheme(id: string): boolean {
  return id.startsWith(CUSTOM_PREFIX);
}

export const STARTER_CUSTOM: CustomTheme = {
  name: "My theme",
  dark: true,
  bg: "#101216",
  fg: "#D6D9E0",
  comment: "#5E6472",
  keyword: "#E06C9F",
  string: "#8FCFA1",
  number: "#E5A663",
  func: "#71B7E8",
  variable: "#D6D9E0",
  type: "#64C9C4",
  constant: "#E5A663",
  operator: "#9AA2B1",
  punctuation: "#7A8190",
};

/** Build a TextMate theme Shiki can load from the twelve colours. */
export function buildCustomTheme(c: CustomTheme): ThemeRegistrationResolved {
  const scope = (scopes: string[], foreground: string, fontStyle?: string) => ({
    scope: scopes,
    settings: fontStyle ? { foreground, fontStyle } : { foreground },
  });

  return {
    name: themeId(c),
    displayName: c.name,
    type: c.dark ? "dark" : "light",
    bg: c.bg,
    fg: c.fg,
    colors: chromeColorsFor(c),
    settings: [
      { settings: { foreground: c.fg, background: c.bg } },
      scope(["comment", "punctuation.definition.comment", "string.comment"], c.comment, "italic"),
      scope(
        [
          "keyword",
          "storage",
          "storage.type",
          "storage.modifier",
          "keyword.control",
          "keyword.operator.new",
          "keyword.operator.expression",
          "constant.language",
          "variable.language.this",
          "variable.language.self",
        ],
        c.keyword,
      ),
      scope(["string", "string.quoted", "string.template", "punctuation.definition.string"], c.string),
      scope(["constant.numeric", "constant.character.numeric"], c.number),
      scope(
        ["entity.name.function", "support.function", "meta.function-call.generic", "variable.function"],
        c.func,
      ),
      scope(
        ["entity.name.type", "entity.name.class", "support.type", "support.class", "entity.other.inherited-class"],
        c.type,
      ),
      scope(["constant", "constant.language", "support.constant"], c.constant),
      scope(["keyword.operator", "storage.type.function.arrow"], c.operator),
      scope(["punctuation", "meta.brace", "punctuation.separator", "punctuation.terminator"], c.punctuation),
      scope(["variable", "variable.other", "meta.definition.variable"], c.variable),
      scope(["entity.name.tag", "support.type.property-name"], c.keyword),
      scope(["entity.other.attribute-name"], c.func),
      scope(["invalid", "invalid.illegal"], "#FF5555"),
    ],
    // Shiki fills these when it resolves the theme; they are declared so the
    // object satisfies the registration type.
    tokenColors: [],
  } as unknown as ThemeRegistrationResolved;
}

// ---------------------------------------------------------------------------
// Editor chrome palette
// ---------------------------------------------------------------------------

/** Every colour the editor chrome needs, with nothing left undefined. */
export type ChromePalette = {
  dark: boolean;
  editorBg: string;
  editorFg: string;
  titleBarBg: string;
  titleBarFg: string;
  tabsBg: string;
  tabActiveBg: string;
  tabActiveFg: string;
  tabInactiveFg: string;
  tabBorder: string;
  tabTopAccent: string | null;
  sideBarBg: string;
  sideBarFg: string;
  activityBarBg: string;
  activityBarFg: string;
  statusBg: string;
  statusFg: string;
  lineNumberFg: string;
  lineNumberActiveFg: string;
  indentGuide: string;
  border: string;
  selection: string;
  scrollbar: string;
  accent: string;
};

/** Mix two hex colours. `t` of 0 returns `a`, 1 returns `b`. */
export function mix(a: string, b: string, t: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  if (!ca || !cb) return a;
  const out = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function rgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function luminance(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0.5;
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Drop a theme's alpha suffix: SVG `fill` wants six digits, not eight. */
export function opaque(color: string | undefined, over: string): string | undefined {
  if (!color) return undefined;
  const m = color.trim().match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i);
  if (!m) return color;
  // Flatten the alpha against whatever it sits on, so the result is a colour
  // the renderer can use anywhere without carrying opacity around.
  return mix(over, `#${m[1]}`, parseInt(m[2], 16) / 255);
}

/**
 * Read the chrome palette out of a resolved theme, deriving anything missing.
 *
 * Themes vary wildly in how much UI they define: Vitesse sets 186 keys, some
 * community themes set a dozen. Every fallback here is computed from the
 * theme's own background and foreground, so a sparse theme still produces
 * chrome that belongs to it rather than chrome borrowed from another theme.
 */
export function chromePalette(theme: ThemeRegistrationResolved | CustomTheme): ChromePalette {
  const isCustom = "comment" in theme;
  const colors: Record<string, string> = isCustom
    ? chromeColorsFor(theme as CustomTheme)
    : ((theme as ThemeRegistrationResolved).colors ?? {});

  const editorBg = opaque(colors["editor.background"], "#000000") ?? (isCustom ? (theme as CustomTheme).bg : (theme as ThemeRegistrationResolved).bg) ?? "#1e1e1e";
  const editorFg = opaque(colors["editor.foreground"], editorBg) ?? (isCustom ? (theme as CustomTheme).fg : (theme as ThemeRegistrationResolved).fg) ?? "#d4d4d4";
  const dark = luminance(editorBg) < 0.4;

  // Chrome sits a step away from the editor surface: darker on a dark theme,
  // darker-but-slight on a light one, which is what every editor does.
  const step = dark ? "#000000" : "#111111";
  const lift = dark ? "#ffffff" : "#000000";
  const off = (t: number) => mix(editorBg, step, t);

  const pick = (key: string, fallback: string) => opaque(colors[key], editorBg) ?? fallback;

  return {
    dark,
    editorBg,
    editorFg,
    titleBarBg: pick("titleBar.activeBackground", off(dark ? 0.22 : 0.05)),
    titleBarFg: pick("titleBar.activeForeground", mix(editorFg, editorBg, 0.4)),
    tabsBg: pick("editorGroupHeader.tabsBackground", off(dark ? 0.3 : 0.06)),
    tabActiveBg: pick("tab.activeBackground", editorBg),
    tabActiveFg: pick("tab.activeForeground", editorFg),
    tabInactiveFg: pick("tab.inactiveForeground", mix(editorFg, editorBg, 0.5)),
    tabBorder: pick("tab.border", mix(editorBg, lift, 0.08)),
    tabTopAccent: opaque(colors["tab.activeBorderTop"], editorBg) ?? opaque(colors["tab.activeBorder"], editorBg) ?? null,
    sideBarBg: pick("sideBar.background", off(dark ? 0.3 : 0.045)),
    sideBarFg: pick("sideBar.foreground", mix(editorFg, editorBg, 0.28)),
    activityBarBg: pick("activityBar.background", off(dark ? 0.42 : 0.08)),
    activityBarFg: pick("activityBar.foreground", mix(editorFg, editorBg, 0.4)),
    statusBg: pick("statusBar.background", off(dark ? 0.34 : 0.07)),
    statusFg: pick("statusBar.foreground", mix(editorFg, editorBg, 0.32)),
    lineNumberFg: pick("editorLineNumber.foreground", mix(editorFg, editorBg, 0.62)),
    lineNumberActiveFg: pick("editorLineNumber.activeForeground", mix(editorFg, editorBg, 0.15)),
    indentGuide: opaque(colors["editorIndentGuide.background1"] ?? colors["editorIndentGuide.background"], editorBg) ?? mix(editorBg, lift, 0.09),
    border: opaque(colors["panel.border"] ?? colors["editorGroup.border"], editorBg) ?? mix(editorBg, lift, 0.1),
    selection: opaque(colors["editor.selectionBackground"], editorBg) ?? mix(editorBg, lift, 0.16),
    scrollbar: opaque(colors["scrollbarSlider.background"], editorBg) ?? mix(editorBg, lift, 0.14),
    accent: opaque(colors["focusBorder"], editorBg) ?? mix(editorFg, editorBg, 0.3),
  };
}

/** The handful of UI keys a custom theme needs before the palette derives the rest. */
function chromeColorsFor(c: CustomTheme): Record<string, string> {
  const step = c.dark ? "#000000" : "#111111";
  return {
    "editor.background": c.bg,
    "editor.foreground": c.fg,
    "editorLineNumber.foreground": mix(c.bg, c.fg, 0.38),
    "editorLineNumber.activeForeground": mix(c.bg, c.fg, 0.85),
    "tab.activeBorderTop": c.func,
    "focusBorder": c.func,
    "titleBar.activeBackground": mix(c.bg, step, c.dark ? 0.22 : 0.05),
    "editorGroupHeader.tabsBackground": mix(c.bg, step, c.dark ? 0.3 : 0.06),
    "sideBar.background": mix(c.bg, step, c.dark ? 0.3 : 0.045),
    "activityBar.background": mix(c.bg, step, c.dark ? 0.42 : 0.08),
    "statusBar.background": mix(c.bg, step, c.dark ? 0.34 : 0.07),
  };
}

/**
 * A canvas drawn from the theme itself.
 *
 * Picking a background that sits well under a given theme is a design decision
 * most people would rather not make, so this makes it: a soft mesh built out of
 * the theme's own accent colours, dark enough that the window still reads as
 * the lit object.
 */
/**
 * The same palette with its surfaces made translucent.
 *
 * Glass was first done by putting an `opacity` on the whole window group,
 * which faded the code along with everything else — a window you can see
 * through, holding text you can no longer read, which is the opposite of what
 * the effect is for. The transparency belongs to the surfaces: the editor
 * background, the bars, the panels. Foreground colours are left alone, so
 * every label and every token stays exactly as legible as it was.
 *
 * Doing it on the palette rather than at each call site means every part of
 * the chrome picks it up without being told, and nothing can be missed.
 */
export function glassify(p: ChromePalette, glass: number): ChromePalette {
  const a = 1 - Math.min(0.75, Math.max(0, glass));
  if (a >= 1) return p;

  const wash = (color: string): string => {
    const c = rgb(color);
    return c ? `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})` : color;
  };

  return {
    ...p,
    editorBg: wash(p.editorBg),
    titleBarBg: wash(p.titleBarBg),
    tabsBg: wash(p.tabsBg),
    tabActiveBg: wash(p.tabActiveBg),
    sideBarBg: wash(p.sideBarBg),
    activityBarBg: wash(p.activityBarBg),
    statusBg: wash(p.statusBg),
  };
}

export function backdropFromTheme(palette: ChromePalette, accents: string[]): string[] {
  const base = palette.dark ? mix(palette.editorBg, "#000000", 0.45) : mix(palette.editorBg, "#000000", 0.08);
  return [base, ...accents.slice(0, 3).map((a) => mix(a, base, palette.dark ? 0.55 : 0.6))];
}
