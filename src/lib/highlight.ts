import type { HighlighterGeneric, ThemeRegistrationResolved, ThemedToken } from "shiki";
import { bundledLanguages, bundledThemes, createHighlighter } from "shiki";
import {
  type ChromePalette,
  type CustomTheme,
  buildCustomTheme,
  chromePalette,
  isCustomTheme,
} from "./themes";

/**
 * One long-lived Shiki highlighter, with grammars and themes pulled in on
 * demand.
 *
 * Shiki is the engine behind VS Code's own highlighting, so a snippet comes out
 * coloured exactly as the person writing it sees it in their editor. The cost
 * is that grammars are big; the fix is that each one is a separate async chunk,
 * so a visitor downloads the TypeScript grammar and nothing else until they ask
 * for something else.
 */

type Highlighter = HighlighterGeneric<never, never>;

let instance: Promise<Highlighter> | null = null;
const loadedLangs = new Set<string>();
const loadedThemes = new Set<string>();

/** Custom themes registered this session, keyed by their `custom:` id. */
const customThemes = new Map<string, CustomTheme>();

const FALLBACK_LANG = "text";
const FALLBACK_THEME = "vitesse-dark";

function isKnownLang(id: string): boolean {
  return id === "text" || id === "plaintext" || id in bundledLanguages;
}

/**
 * The regex engine Shiki will use, chosen for the browser we are actually in.
 *
 * Shiki matches grammars with Oniguruma compiled to WebAssembly, which is
 * right everywhere it is available and fatal where it is not. Safari's
 * Lockdown Mode removes `WebAssembly` from the page entirely — and because
 * every picture this product draws begins with a highlight, losing the engine
 * does not degrade the studio, it blanks it: no canvas, no error, nothing.
 *
 * Shiki ships a second engine built on JavaScript's own RegExp, and it is a
 * genuine fallback rather than a stub. `forgiving` tells it to skip the
 * handful of Oniguruma patterns it cannot express instead of throwing, so a
 * grammar that leans on one of them loses a little colour rather than the
 * whole page.
 *
 * It is imported only when it is needed, so the overwhelming majority of
 * visitors never download it.
 */
async function regexEngine() {
  if (typeof WebAssembly !== "undefined") return undefined;
  const { createJavaScriptRegexEngine } = await import("shiki/engine/javascript");
  return createJavaScriptRegexEngine({ forgiving: true });
}

async function highlighter(): Promise<Highlighter> {
  instance ??= (async () => {
    const engine = await regexEngine();
    return createHighlighter({
      themes: [],
      langs: [],
      // Passing `engine: undefined` is not the same as leaving it out: Shiki
      // reads the key, so the default WebAssembly engine has to be reached by
      // omission.
      ...(engine ? { engine } : {}),
    }) as Promise<Highlighter>;
  })();
  return instance;
}

/**
 * Make a user-built theme available to the highlighter.
 *
 * Re-registering under the same id replaces the old one, which is what lets the
 * theme editor update the preview on every keystroke.
 */
export async function registerCustomTheme(custom: CustomTheme): Promise<string> {
  const h = await highlighter();
  const id = `custom:${custom.name}`;
  customThemes.set(id, custom);
  await h.loadTheme(buildCustomTheme(custom) as never);
  loadedThemes.add(id);
  return id;
}

export function knownCustomTheme(id: string): CustomTheme | undefined {
  return customThemes.get(id);
}

export type HighlightResult = {
  lines: ThemedToken[][];
  /** The grammar actually used, which may differ from the one asked for. */
  lang: string;
  palette: ChromePalette;
  /** The most-used token colours, for building a canvas out of the theme. */
  accents: string[];
};

async function ensureTheme(h: Highlighter, theme: string): Promise<string> {
  if (isCustomTheme(theme)) {
    const custom = customThemes.get(theme);
    if (custom) {
      if (!loadedThemes.has(theme)) {
        await h.loadTheme(buildCustomTheme(custom) as never);
        loadedThemes.add(theme);
      }
      return theme;
    }
    return FALLBACK_THEME;
  }

  const resolved = theme in bundledThemes ? theme : FALLBACK_THEME;
  if (!loadedThemes.has(resolved)) {
    await h.loadTheme(resolved as never);
    loadedThemes.add(resolved);
  }
  return resolved;
}

/**
 * Tokenise `code`, loading whatever grammar and theme it needs first.
 *
 * Unknown ids degrade instead of throwing: an unrecognised language falls back
 * to plain text, because somebody pasting an odd dialect should still get their
 * image, just without colour.
 */
export async function highlight(code: string, lang: string, theme: string): Promise<HighlightResult> {
  const h = await highlighter();

  const resolvedLang = isKnownLang(lang) ? lang : FALLBACK_LANG;
  const resolvedTheme = await ensureTheme(h, theme);

  if (resolvedLang !== "text" && resolvedLang !== "plaintext" && !loadedLangs.has(resolvedLang)) {
    await h.loadLanguage(resolvedLang as never);
    loadedLangs.add(resolvedLang);
  }

  const result = h.codeToTokens(code, {
    lang: resolvedLang as never,
    theme: resolvedTheme as never,
    includeExplanation: false,
  });

  const registration = h.getTheme(resolvedTheme as never) as ThemeRegistrationResolved;

  return {
    lines: result.tokens,
    lang: resolvedLang,
    palette: chromePalette(registration),
    accents: topColours(result.tokens),
  };
}

/** Resolve only the palette, for UI that needs theme colours but no code. */
export async function themePalette(theme: string): Promise<ChromePalette> {
  const h = await highlighter();
  const resolved = await ensureTheme(h, theme);
  return chromePalette(h.getTheme(resolved as never) as ThemeRegistrationResolved);
}

/** The token colours a snippet actually uses most, strongest first. */
function topColours(lines: ThemedToken[][]): string[] {
  const counts = new Map<string, number>();
  for (const line of lines) {
    for (const t of line) {
      if (!t.color || !t.content.trim()) continue;
      const c = t.color.slice(0, 7).toLowerCase();
      counts.set(c, (counts.get(c) ?? 0) + t.content.trim().length);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
    .slice(0, 6);
}

/** Warm the engine while somebody is still reading the page. */
export function prewarm(lang: string, theme: string): void {
  void highlight("", lang, theme).catch(() => {});
}
