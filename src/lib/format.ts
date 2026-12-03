import type { FormatterId } from "./languages";
import { findLanguage } from "./languages";

/**
 * Reprinting a snippet with the language's real formatter.
 *
 * This is the part other code-image tools leave out, and it is the one that
 * matters most: people paste what they have — a minified payload, a line pulled
 * out of a log, something indented with a mix of tabs and spaces — and a picture
 * of mess is still mess. So Codeshots runs the formatter the language's own
 * community uses: Prettier for the web stack, Ruff for Python, gofmt for Go,
 * clang-format for the C family, each the actual upstream tool compiled to
 * WebAssembly.
 *
 * Nothing is reindented by guesswork. A language either has a formatter that
 * parses it, or it is marked "highlight only" in the editor and left exactly as
 * pasted. Silently rewriting code a formatter did not understand would put
 * something wrong in front of the person's audience.
 *
 * Everything runs in the browser. Pasted code never leaves the tab.
 */

export type FormatOptions = {
  /** Spaces per indent level. */
  indent: number;
  /** Column the formatter should try to wrap at. */
  printWidth: number;
  useTabs: boolean;
  semicolons: boolean;
  singleQuote: boolean;
};

export const DEFAULT_FORMAT_OPTIONS: FormatOptions = {
  indent: 2,
  printWidth: 68,
  useTabs: false,
  semicolons: true,
  singleQuote: false,
};

export type FormatOutcome =
  | { ok: true; code: string; tool: string; changed: boolean }
  | { ok: false; reason: "unsupported"; tool?: undefined }
  | { ok: false; reason: "no-wasm"; tool: string }
  | { ok: false; reason: "failed"; message: string; tool: string };

/** Human name of the tool behind a formatter id, shown in the editor. */
export const TOOL_NAMES: Record<FormatterId, string> = {
  "prettier-babel": "Prettier",
  "prettier-typescript": "Prettier",
  "prettier-css": "Prettier",
  "prettier-scss": "Prettier",
  "prettier-less": "Prettier",
  "prettier-html": "Prettier",
  "prettier-vue": "Prettier",
  "prettier-angular": "Prettier",
  "prettier-json": "Prettier",
  "prettier-json5": "Prettier",
  "prettier-yaml": "Prettier",
  "prettier-markdown": "Prettier",
  "prettier-mdx": "Prettier",
  "prettier-graphql": "Prettier",
  "prettier-handlebars": "Prettier",
  "prettier-php": "Prettier (PHP)",
  "prettier-xml": "Prettier (XML)",
  "prettier-java": "Prettier (Java)",
  sql: "sql-formatter",
  ruff: "Ruff",
  gofmt: "gofmt",
  clang: "clang-format",
  lua: "StyLua",
  zig: "zig fmt",
  taplo: "Taplo",
  dart: "dart format",
  rustfmt: "rustfmt",
};

/** The formatters that are an upstream binary compiled to WebAssembly. */
const WASM_FORMATTERS = new Set<FormatterId>(["ruff", "gofmt", "clang", "lua", "zig", "taplo", "dart", "rustfmt"]);

export function formatterFor(langId: string): FormatterId | undefined {
  return findLanguage(langId)?.formatter;
}

export function toolNameFor(langId: string): string | undefined {
  const f = formatterFor(langId);
  return f ? TOOL_NAMES[f] : undefined;
}

// ---------------------------------------------------------------------------
// Prettier
// ---------------------------------------------------------------------------

type PrettierPlugin = unknown;

const PRETTIER_PARSERS: Record<string, { parser: string; plugins: () => Promise<PrettierPlugin[]> }> = {
  "prettier-babel": {
    parser: "babel",
    plugins: async () => [
      (await import("prettier/plugins/babel")).default,
      (await import("prettier/plugins/estree")).default,
    ],
  },
  "prettier-typescript": {
    parser: "typescript",
    plugins: async () => [
      (await import("prettier/plugins/typescript")).default,
      (await import("prettier/plugins/estree")).default,
    ],
  },
  "prettier-css": { parser: "css", plugins: async () => [(await import("prettier/plugins/postcss")).default] },
  "prettier-scss": { parser: "scss", plugins: async () => [(await import("prettier/plugins/postcss")).default] },
  "prettier-less": { parser: "less", plugins: async () => [(await import("prettier/plugins/postcss")).default] },
  "prettier-html": {
    parser: "html",
    plugins: async () => [
      (await import("prettier/plugins/html")).default,
      (await import("prettier/plugins/postcss")).default,
      (await import("prettier/plugins/babel")).default,
      (await import("prettier/plugins/estree")).default,
    ],
  },
  "prettier-vue": {
    parser: "vue",
    plugins: async () => [
      (await import("prettier/plugins/html")).default,
      (await import("prettier/plugins/postcss")).default,
      (await import("prettier/plugins/typescript")).default,
      (await import("prettier/plugins/babel")).default,
      (await import("prettier/plugins/estree")).default,
    ],
  },
  "prettier-angular": {
    parser: "angular",
    plugins: async () => [
      (await import("prettier/plugins/html")).default,
      (await import("prettier/plugins/postcss")).default,
      (await import("prettier/plugins/babel")).default,
      (await import("prettier/plugins/estree")).default,
    ],
  },
  "prettier-json": { parser: "json", plugins: async () => [(await import("prettier/plugins/babel")).default, (await import("prettier/plugins/estree")).default] },
  "prettier-json5": { parser: "json5", plugins: async () => [(await import("prettier/plugins/babel")).default, (await import("prettier/plugins/estree")).default] },
  "prettier-yaml": { parser: "yaml", plugins: async () => [(await import("prettier/plugins/yaml")).default] },
  "prettier-markdown": { parser: "markdown", plugins: async () => [(await import("prettier/plugins/markdown")).default] },
  "prettier-mdx": { parser: "mdx", plugins: async () => [(await import("prettier/plugins/markdown")).default] },
  "prettier-graphql": { parser: "graphql", plugins: async () => [(await import("prettier/plugins/graphql")).default] },
  "prettier-handlebars": { parser: "glimmer", plugins: async () => [(await import("prettier/plugins/glimmer")).default] },
  "prettier-php": { parser: "php", plugins: async () => [(await import("@prettier/plugin-php/standalone")).default] },
  "prettier-xml": { parser: "xml", plugins: async () => [(await import("@prettier/plugin-xml")).default] },
};

async function runPrettier(id: FormatterId, code: string, opts: FormatOptions): Promise<string> {
  const spec = PRETTIER_PARSERS[id];
  const [{ format }, plugins] = await Promise.all([import("prettier/standalone"), spec.plugins()]);

  return format(code, {
    parser: spec.parser,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    plugins: plugins as any[],
    tabWidth: opts.indent,
    useTabs: opts.useTabs,
    printWidth: opts.printWidth,
    semi: opts.semicolons,
    singleQuote: opts.singleQuote,
    // A snippet is shown out of context, so keep what the person pasted intact
    // rather than adding a parser's idea of a missing trailing newline.
    endOfLine: "lf",
  });
}

// ---------------------------------------------------------------------------
// WebAssembly formatters
// ---------------------------------------------------------------------------

/**
 * Each wasm module is initialised once, from a copy served out of `/wasm`.
 * The explicit URL keeps this independent of how the bundler chose to treat
 * `.wasm` imports, which differs between dev and build.
 */
const wasmReady = new Map<string, Promise<unknown>>();

function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!wasmReady.has(key)) wasmReady.set(key, load());
  return wasmReady.get(key) as Promise<T>;
}

type Fmt1 = (input: string) => string;

async function ruff(): Promise<(code: string, opts: FormatOptions) => string> {
  const mod = await once("ruff", async () => {
    const m = await import("@wasm-fmt/ruff_fmt/web");
    await m.default("/wasm/ruff_fmt.wasm");
    return m;
  });
  return (code, opts) =>
    mod.format(code, "snippet.py", {
      indent_style: opts.useTabs ? "tab" : "space",
      indent_width: opts.indent,
      line_width: opts.printWidth,
      quote_style: opts.singleQuote ? "single" : "double",
    });
}

/**
 * rustfmt, the real one, compiled to wasm.
 *
 * The odd one out in two ways, both worth knowing about.
 *
 * It is the only formatter here that is asynchronous at the point of use. The
 * `@wasm-fmt` family instantiate once and then format synchronously; this one
 * runs rustfmt under a WASI shim and hands back a promise every time.
 *
 * And it is the only artifact served compressed. The wasm is about six
 * megabytes, which is far too much to send as-is, so the package ships it
 * brotli-compressed at 1.3MB and decompresses it in the browser. That is still
 * the largest thing this product can download, which is why — like every other
 * formatter here — it is fetched the first time somebody formats Rust and
 * never before.
 */
type RustFmt = {
  /** The browser build's `init`, which takes the artifact's URL. */
  init: (options?: { url?: string }) => Promise<void>;
  format: (source: string, options?: Record<string, unknown>) => Promise<string>;
};

async function rustfmt(): Promise<(code: string, opts: FormatOptions) => Promise<string>> {
  const fmt = await once("rustfmt", async () => {
    /*
     * Cast, because the package has two builds and TypeScript is looking at
     * the wrong one. Its `exports` map carries a `browser` condition, so a
     * bundler building for the browser takes `index.browser.js` — whose `init`
     * accepts the artifact URL — while `tsc` resolves the default condition,
     * where `init` takes nothing. The shape below is the browser build's, and
     * the browser build is what actually runs here.
     */
    const m = (await import("@scalar/rust-fmt")) as unknown as RustFmt;
    await m.init({ url: "/wasm/rust_fmt.wasm.br" });
    return m;
  });
  return (code, opts) =>
    fmt.format(code, {
      tabSpaces: opts.indent,
      hardTabs: opts.useTabs,
      maxWidth: opts.printWidth,
      // 2015 is rustfmt's own default and nobody writes 2015 Rust any more:
      // without this, `async`, `await` and `dyn` are parse errors.
      edition: "2021",
      styleEdition: "2021",
    });
}

async function gofmt(): Promise<Fmt1> {
  const mod = await once("gofmt", async () => {
    const m = await import("@wasm-fmt/gofmt/web");
    await m.default("/wasm/gofmt.wasm");
    return m;
  });
  return (code) => mod.format(code);
}

async function clang(): Promise<(code: string, file: string, opts: FormatOptions) => string> {
  const mod = await once("clang", async () => {
    const m = await import("@wasm-fmt/clang-format/web");
    await m.default("/wasm/clang-format.wasm");
    return m;
  });
  return (code, file, opts) =>
    mod.format(
      code,
      file,
      `{BasedOnStyle: LLVM, IndentWidth: ${opts.indent}, ColumnLimit: ${opts.printWidth}, UseTab: ${
        opts.useTabs ? "Always" : "Never"
      }}`,
    );
}

async function lua(): Promise<(code: string, opts: FormatOptions) => string> {
  const mod = await once("lua", async () => {
    const m = await import("@wasm-fmt/lua_fmt/web");
    await m.default("/wasm/lua_fmt.wasm");
    return m;
  });
  return (code, opts) =>
    mod.format(code, {
      indent_type: opts.useTabs ? "Tabs" : "Spaces",
      indent_width: opts.indent,
      column_width: opts.printWidth,
    });
}

async function zig(): Promise<Fmt1> {
  const mod = await once("zig", async () => {
    const m = await import("@wasm-fmt/zig_fmt/web");
    await m.default("/wasm/zig_fmt.wasm");
    return m;
  });
  return (code) => mod.format(code, "snippet.zig");
}

async function taplo(): Promise<(code: string, opts: FormatOptions) => string> {
  const mod = await once("taplo", async () => {
    const m = await import("@wasm-fmt/taplo_fmt/web");
    await m.default("/wasm/taplo_fmt.wasm");
    return m;
  });
  return (code, opts) => mod.format(code, { indent_string: opts.useTabs ? "\t" : " ".repeat(opts.indent) });
}

async function dart(): Promise<Fmt1> {
  const mod = await once("dart", async () => {
    const m = await import("@wasm-fmt/dart_fmt/web");
    await m.default("/wasm/dart_fmt.wasm");
    return m;
  });
  return (code) => mod.format(code, "snippet.dart");
}

async function sql(code: string, langId: string, opts: FormatOptions): Promise<string> {
  const { format } = await import("sql-formatter");
  const dialect = langId === "plsql" ? "plsql" : "sql";
  return format(code, {
    language: dialect,
    tabWidth: opts.indent,
    useTabs: opts.useTabs,
    keywordCase: "upper",
    expressionWidth: opts.printWidth,
  });
}

const CLANG_FILES: Record<string, string> = {
  c: "snippet.c",
  cpp: "snippet.cc",
  csharp: "snippet.cs",
  java: "snippet.java",
  "objective-c": "snippet.m",
  proto: "snippet.proto",
};

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * Format `code` as `langId`, or say plainly why it could not be done.
 *
 * Never throws and never returns partially formatted output: on any failure the
 * caller keeps the original text, because a broken reprint shown as a finished
 * image is the worst outcome available.
 */
export async function formatCode(
  code: string,
  langId: string,
  options: Partial<FormatOptions> = {},
): Promise<FormatOutcome> {
  const id = formatterFor(langId);
  if (!id) return { ok: false, reason: "unsupported" };

  /*
   * Most of these formatters are the real upstream tool compiled to
   * WebAssembly, so a browser without WebAssembly cannot run them at all.
   * Safari in Lockdown Mode is exactly that browser.
   *
   * Saying so is the whole point of this check. Without it the failure fell
   * through to the generic path and told somebody their Go was not valid
   * TypeScript, which is both wrong and unactionable. Prettier and
   * sql-formatter are plain JavaScript and keep working, so most people in
   * Lockdown Mode never meet this at all.
   */
  if (WASM_FORMATTERS.has(id) && typeof WebAssembly === "undefined") {
    return { ok: false, reason: "no-wasm", tool: TOOL_NAMES[id] };
  }

  const opts: FormatOptions = { ...DEFAULT_FORMAT_OPTIONS, ...options };
  const tool = TOOL_NAMES[id];

  try {
    let out: string;

    if (id in PRETTIER_PARSERS) {
      out = await runPrettier(id, code, opts);
    } else {
      switch (id) {
        case "ruff":
          out = (await ruff())(code, opts);
          break;
        case "gofmt":
          out = (await gofmt())(code);
          break;
        case "clang":
          out = (await clang())(code, CLANG_FILES[langId] ?? "snippet.cc", opts);
          break;
        case "lua":
          out = (await lua())(code, opts);
          break;
        case "zig":
          out = (await zig())(code);
          break;
        case "taplo":
          out = (await taplo())(code, opts);
          break;
        case "dart":
          out = (await dart())(code);
          break;
        case "rustfmt":
          out = await (await rustfmt())(code, opts);
          break;
        case "sql":
          out = await sql(code, langId, opts);
          break;
        default:
          return { ok: false, reason: "unsupported" };
      }
    }

    const trimmed = out.replace(/\n+$/, "");
    return { ok: true, code: trimmed, tool, changed: trimmed !== code.replace(/\n+$/, "") };
  } catch (err) {
    return { ok: false, reason: "failed", tool, message: errorMessage(err) };
  }
}

/**
 * Formatter errors arrive as wasm panics, parser traces and multi-line Prettier
 * code frames. Keep the first useful line: it is almost always the real cause,
 * and the rest will not fit next to a button.
 */
function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const first = raw.split("\n").find((l) => l.trim().length > 0) ?? "could not parse this";
  return first.replace(/^(Error|SyntaxError):\s*/, "").slice(0, 160);
}
