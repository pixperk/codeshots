import { bundledLanguagesInfo } from "shiki";

/**
 * Which real formatter, if any, can reprint a language.
 *
 * Only formatters that actually parse the language are listed. Codeshots does
 * not re-indent by counting braces: a formatter that mangles code is worse than
 * no formatter, because the person posts the result without reading it.
 */
export type FormatterId =
  | "prettier-babel"
  | "prettier-typescript"
  | "prettier-css"
  | "prettier-scss"
  | "prettier-less"
  | "prettier-html"
  | "prettier-vue"
  | "prettier-angular"
  | "prettier-json"
  | "prettier-json5"
  | "prettier-yaml"
  | "prettier-markdown"
  | "prettier-mdx"
  | "prettier-graphql"
  | "prettier-handlebars"
  | "prettier-php"
  | "prettier-xml"
  | "prettier-java"
  | "sql"
  | "ruff"
  | "gofmt"
  | "clang"
  | "lua"
  | "zig"
  | "taplo"
  | "dart"
  | "rustfmt";

export type LanguageMeta = {
  /** Shiki grammar id. */
  id: string;
  label: string;
  /** File extensions, first one is used for the default window title. */
  ext: string[];
  formatter?: FormatterId;
  /** clang-format needs to be told which dialect it is looking at. */
  clangLang?: string;
  /** Lower sorts first in the picker. */
  rank: number;
};

/**
 * Languages with hand-written metadata: a sensible filename, and a formatter
 * where a real one exists. Everything else in Shiki's bundle is still available
 * for highlighting through `allLanguages()`.
 */
export const FEATURED: LanguageMeta[] = [
  { id: "typescript", label: "TypeScript", ext: ["ts"], formatter: "prettier-typescript", rank: 1 },
  { id: "tsx", label: "TSX", ext: ["tsx"], formatter: "prettier-typescript", rank: 2 },
  { id: "javascript", label: "JavaScript", ext: ["js"], formatter: "prettier-babel", rank: 3 },
  { id: "jsx", label: "JSX", ext: ["jsx"], formatter: "prettier-babel", rank: 4 },
  { id: "python", label: "Python", ext: ["py"], formatter: "ruff", rank: 5 },
  { id: "go", label: "Go", ext: ["go"], formatter: "gofmt", rank: 6 },
  { id: "rust", label: "Rust", ext: ["rs"], formatter: "rustfmt", rank: 7 },
  { id: "json", label: "JSON", ext: ["json"], formatter: "prettier-json", rank: 8 },
  { id: "html", label: "HTML", ext: ["html"], formatter: "prettier-html", rank: 9 },
  { id: "css", label: "CSS", ext: ["css"], formatter: "prettier-css", rank: 10 },
  { id: "shellscript", label: "Shell", ext: ["sh"], rank: 11 },
  { id: "sql", label: "SQL", ext: ["sql"], formatter: "sql", rank: 12 },
  { id: "java", label: "Java", ext: ["java"], formatter: "prettier-java", rank: 13 },
  { id: "csharp", label: "C#", ext: ["cs"], formatter: "clang", clangLang: "CSharp", rank: 14 },
  { id: "cpp", label: "C++", ext: ["cpp"], formatter: "clang", clangLang: "Cpp", rank: 15 },
  { id: "c", label: "C", ext: ["c"], formatter: "clang", clangLang: "Cpp", rank: 16 },
  { id: "php", label: "PHP", ext: ["php"], formatter: "prettier-php", rank: 17 },
  { id: "ruby", label: "Ruby", ext: ["rb"], rank: 18 },
  { id: "swift", label: "Swift", ext: ["swift"], rank: 19 },
  { id: "kotlin", label: "Kotlin", ext: ["kt"], rank: 20 },
  { id: "yaml", label: "YAML", ext: ["yml", "yaml"], formatter: "prettier-yaml", rank: 21 },
  { id: "markdown", label: "Markdown", ext: ["md"], formatter: "prettier-markdown", rank: 22 },
  { id: "vue", label: "Vue", ext: ["vue"], formatter: "prettier-vue", rank: 23 },
  { id: "svelte", label: "Svelte", ext: ["svelte"], rank: 24 },
  { id: "astro", label: "Astro", ext: ["astro"], rank: 25 },
  { id: "scss", label: "SCSS", ext: ["scss"], formatter: "prettier-scss", rank: 26 },
  { id: "less", label: "Less", ext: ["less"], formatter: "prettier-less", rank: 27 },
  { id: "graphql", label: "GraphQL", ext: ["graphql"], formatter: "prettier-graphql", rank: 28 },
  { id: "dart", label: "Dart", ext: ["dart"], formatter: "dart", rank: 29 },
  { id: "lua", label: "Lua", ext: ["lua"], formatter: "lua", rank: 30 },
  { id: "zig", label: "Zig", ext: ["zig"], formatter: "zig", rank: 31 },
  { id: "toml", label: "TOML", ext: ["toml"], formatter: "taplo", rank: 32 },
  { id: "xml", label: "XML", ext: ["xml"], formatter: "prettier-xml", rank: 33 },
  { id: "elixir", label: "Elixir", ext: ["ex"], rank: 34 },
  { id: "erlang", label: "Erlang", ext: ["erl"], rank: 35 },
  { id: "haskell", label: "Haskell", ext: ["hs"], rank: 36 },
  { id: "scala", label: "Scala", ext: ["scala"], rank: 37 },
  { id: "clojure", label: "Clojure", ext: ["clj"], rank: 38 },
  { id: "objective-c", label: "Objective-C", ext: ["m"], formatter: "clang", clangLang: "ObjC", rank: 39 },
  { id: "proto", label: "Protobuf", ext: ["proto"], formatter: "clang", clangLang: "Proto", rank: 40 },
  { id: "diff", label: "Diff", ext: ["diff"], rank: 41 },
  { id: "docker", label: "Dockerfile", ext: ["Dockerfile"], rank: 42 },
  { id: "hcl", label: "HCL", ext: ["hcl"], rank: 43 },
  { id: "terraform", label: "Terraform", ext: ["tf"], rank: 44 },
  { id: "nix", label: "Nix", ext: ["nix"], rank: 45 },
  { id: "solidity", label: "Solidity", ext: ["sol"], rank: 46 },
  { id: "r", label: "R", ext: ["r"], rank: 47 },
  { id: "matlab", label: "MATLAB", ext: ["m"], rank: 48 },
  { id: "perl", label: "Perl", ext: ["pl"], rank: 49 },
  { id: "powershell", label: "PowerShell", ext: ["ps1"], rank: 50 },
  { id: "prisma", label: "Prisma", ext: ["prisma"], rank: 51 },
  { id: "mermaid", label: "Mermaid", ext: ["mmd"], rank: 52 },
  { id: "nginx", label: "nginx", ext: ["conf"], rank: 53 },
  { id: "ini", label: "INI", ext: ["ini"], rank: 54 },
  { id: "jsonc", label: "JSONC", ext: ["jsonc"], formatter: "prettier-json", rank: 55 },
  { id: "json5", label: "JSON5", ext: ["json5"], formatter: "prettier-json5", rank: 56 },
  { id: "plsql", label: "PL/SQL", ext: ["pls"], formatter: "sql", rank: 57 },
  { id: "handlebars", label: "Handlebars", ext: ["hbs"], formatter: "prettier-handlebars", rank: 58 },
  { id: "mdx", label: "MDX", ext: ["mdx"], formatter: "prettier-mdx", rank: 59 },
  { id: "text", label: "Plain text", ext: ["txt"], rank: 60 },
];

const FEATURED_BY_ID = new Map(FEATURED.map((l) => [l.id, l]));

export type Language = LanguageMeta & { featured: boolean; aliases: string[] };

let cachedAll: Language[] | null = null;

/** Every grammar Shiki ships, with our metadata layered on where we have it. */
export function allLanguages(): Language[] {
  if (cachedAll) return cachedAll;

  const out: Language[] = [];
  for (const info of bundledLanguagesInfo) {
    const meta = FEATURED_BY_ID.get(info.id);
    out.push({
      id: info.id,
      label: meta?.label ?? info.name,
      ext: meta?.ext ?? [info.id],
      formatter: meta?.formatter,
      clangLang: meta?.clangLang,
      rank: meta?.rank ?? 1000,
      featured: Boolean(meta),
      aliases: info.aliases ?? [],
    });
  }
  // Grammars we list that Shiki resolves through an alias rather than an id.
  for (const meta of FEATURED) {
    if (!out.some((l) => l.id === meta.id)) {
      out.push({ ...meta, featured: true, aliases: [] });
    }
  }
  out.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
  cachedAll = out;
  return out;
}

export function findLanguage(idOrAlias: string): Language | undefined {
  const needle = idOrAlias.toLowerCase();
  return allLanguages().find(
    (l) => l.id === needle || l.aliases.includes(needle) || l.label.toLowerCase() === needle,
  );
}

export function languageLabel(id: string): string {
  return findLanguage(id)?.label ?? id;
}

/** Default window title for a language, e.g. `main.ts`. */
export function defaultFilename(id: string): string {
  const lang = findLanguage(id);
  if (!lang) return "snippet.txt";
  const ext = lang.ext[0];
  if (ext === "Dockerfile") return "Dockerfile";
  const stem: Record<string, string> = {
    html: "index",
    css: "styles",
    scss: "styles",
    json: "package",
    yaml: "config",
    yml: "config",
    toml: "config",
    md: "README",
    sql: "query",
    go: "main",
    py: "main",
    rs: "lib",
  };
  /*
   * `main`, not `snippet`.
   *
   * This name is what a detected language gets, and it is read as a claim
   * about the file. "snippet.swift" says the thing in the window is a
   * fragment; "main.swift" is simply the name every Swift package's entry
   * point has. The second claims less and happens to be true more often.
   */
  return `${stem[ext] ?? "main"}.${ext}`;
}

/** The primary file extension for a language, without the dot. */
export function extensionFor(id: string): string {
  const lang = findLanguage(id);
  if (!lang) return "txt";
  return lang.ext[0];
}

/**
 * Whether a language's own tooling indents with tabs.
 *
 * Only used to label the status bar honestly. `gofmt` is not configurable and
 * writes tabs, so a Go file reading "Spaces: 2" states something the file's
 * own formatter would immediately contradict. The list is deliberately short:
 * a language goes in it only where the community has one formatter and that
 * formatter has made the choice for everybody.
 */
const TAB_INDENTED = new Set(["go", "make", "makefile"]);

export function indentsWithTabs(id: string): boolean {
  return TAB_INDENTED.has(id.toLowerCase());
}

/**
 * How a particular piece of code is actually indented.
 *
 * The code in front of us beats any rule about the language: a Go file pasted
 * with spaces is a Go file indented with spaces, and saying otherwise would be
 * describing a file nobody has. The language is only the fallback for code
 * with no indented line to look at.
 */
export function indentStyleOf(code: string, lang: string): "tab" | "space" {
  const lines = code.split("\n");
  let tabs = 0;
  let spaces = 0;
  for (const line of lines) {
    if (line.startsWith("\t")) tabs += 1;
    else if (line.startsWith("  ")) spaces += 1;
  }
  if (tabs > spaces) return "tab";
  if (spaces > tabs) return "space";
  return indentsWithTabs(lang) ? "tab" : "space";
}

/**
 * The shells a terminal pane can be, and how each one greets you.
 *
 * A terminal pane used to be one undifferentiated thing with a generic `>_`
 * on it, which is wrong in the way a VS Code window with no tabs is wrong:
 * the prompt is the single most recognisable mark a shell has, and they are
 * all different. A zsh session opens with `%`, bash with `$`, fish and the
 * starship prompt with `❯`, PowerShell with `PS>`. Getting it wrong is the
 * detail that tells a reader nobody checked.
 *
 * The grammar matters too. `shellsession` highlights a transcript — prompt
 * lines picked out from their output — which is what a terminal pane holds;
 * fish and PowerShell have grammars of their own.
 */
/** What a pane is, when nothing has said otherwise. Matches DEFAULT_SNIPPET. */
export const DEFAULT_LANG = "typescript";

export type Shell = {
  id: string;
  label: string;
  /** What the pane is called, and what the prompt glyph is derived from. */
  title: string;
  /** Shiki grammar for the session. */
  lang: string;
  /** The prompt character, drawn in the panel header. */
  prompt: string;
  note: string;
};

export const TERMINAL_SHELLS: Shell[] = [
  { id: "zsh", label: "zsh", title: "zsh", lang: "shellsession", prompt: "%", note: "The default on macOS since Catalina." },
  { id: "bash", label: "bash", title: "bash", lang: "shellsession", prompt: "$", note: "The default nearly everywhere else." },
  { id: "fish", label: "fish", title: "fish", lang: "fish", prompt: "❯", note: "A chevron prompt, as starship also draws." },
  { id: "powershell", label: "PowerShell", title: "pwsh", lang: "powershell", prompt: "PS>", note: "Windows, and cross-platform pwsh." },
];

/**
 * The prompt a terminal pane should show, worked out from its name.
 *
 * Derived rather than stored: the pane already carries the shell's name as its
 * title, and a second field saying the same thing is a second field to get out
 * of step. An unrecognised name falls back to `$`, which is the one every
 * reader will accept for a shell they cannot identify.
 */
export function promptFor(title: string): string {
  const name = title.trim().toLowerCase();
  return TERMINAL_SHELLS.find((s) => name.includes(s.id) || name.includes(s.title))?.prompt ?? "$";
}
