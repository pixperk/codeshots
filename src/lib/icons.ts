import { ICONS, type Icon } from "./generated/icons";

/**
 * File-type marks for editor tabs, the explorer and the status bar.
 *
 * Real editors put a coloured icon on every tab, and its absence is one of the
 * things that makes a code image read as a mock-up rather than a capture. So
 * these are the real marks, from Devicon (MIT, © 2015 konpa): the actual
 * TypeScript square, the actual Go blue, the actual Rust gear. Hand-drawn
 * approximations would be worse at every size, and invented brand colours
 * worse still.
 *
 * Anything Devicon does not cover falls back to a lettered tile in a neutral
 * colour, which is honest about being a placeholder rather than pretending to
 * be a logo.
 */

export type FileMark =
  | { kind: "icon"; icon: Icon }
  | { kind: "letters"; fill: string; text: string; ink: string };

const LIGHT = "#FFFFFF";
const DARK = "#17181C";

const MARKS: Record<string, [fill: string, text: string, ink?: string]> = {
  typescript: ["#3178C6", "TS"],
  tsx: ["#3178C6", "TS"],
  javascript: ["#F0DB4F", "JS", DARK],
  jsx: ["#F0DB4F", "JS", DARK],
  python: ["#3776AB", "PY"],
  go: ["#00ADD8", "GO", DARK],
  rust: ["#CE4A20", "RS"],
  java: ["#E35A2B", "JV"],
  csharp: ["#67217A", "C#"],
  cpp: ["#00599C", "C+"],
  c: ["#5A6B86", "C"],
  php: ["#6A7EB8", "PH"],
  ruby: ["#CC342D", "RB"],
  swift: ["#F05138", "SW"],
  kotlin: ["#7F52FF", "KT"],
  dart: ["#0175C2", "DT"],
  scala: ["#DC322F", "SC"],
  elixir: ["#6E4A7E", "EX"],
  erlang: ["#A2003E", "ER"],
  haskell: ["#5E5086", "HS"],
  clojure: ["#5881D8", "CL"],
  lua: ["#2C2D72", "LU"],
  zig: ["#F7A41D", "ZG", DARK],
  perl: ["#39457E", "PL"],
  r: ["#276DC3", "R"],
  html: ["#E34F26", "HT"],
  css: ["#1572B6", "CS"],
  scss: ["#CD6799", "SC"],
  less: ["#2B4C80", "LE"],
  vue: ["#41B883", "VU", DARK],
  svelte: ["#FF3E00", "SV"],
  astro: ["#FF5D01", "AS"],
  json: ["#C8A93B", "{}", DARK],
  jsonc: ["#C8A93B", "{}", DARK],
  json5: ["#C8A93B", "{}", DARK],
  yaml: ["#C0392B", "YM"],
  toml: ["#9C5C34", "TM"],
  xml: ["#7A8EA3", "<>"],
  markdown: ["#4A8FBF", "MD"],
  mdx: ["#F9AC00", "MX", DARK],
  shellscript: ["#4EAA25", "SH", DARK],
  powershell: ["#2A5699", "PS"],
  sql: ["#D4842B", "SQ", DARK],
  plsql: ["#D4842B", "SQ", DARK],
  graphql: ["#E10098", "GQ"],
  prisma: ["#2D3748", "PR"],
  proto: ["#4A90D9", "PB"],
  docker: ["#2496ED", "DK"],
  terraform: ["#7B42BC", "TF"],
  hcl: ["#7B42BC", "TF"],
  nix: ["#5277C3", "NX"],
  solidity: ["#454A75", "SO"],
  diff: ["#6A737D", "DF"],
  mermaid: ["#FF3670", "MM"],
  nginx: ["#099639", "NG"],
  ini: ["#8B8B8B", "IN"],
  "objective-c": ["#438EFF", "M"],
  shellsession: ["#3F3F46", "$"],
  text: ["#7A7F88", "TX"],
};

export function fileMark(lang: string): FileMark {
  const icon = ICONS[lang];
  if (icon) return { kind: "icon", icon };

  const found = MARKS[lang];
  if (found) {
    return { kind: "letters", fill: found[0], text: found[1], ink: found[2] ?? LIGHT };
  }
  // Anything unlisted gets a neutral tile with its own initial, which still
  // distinguishes one tab from another.
  return { kind: "letters", fill: "#6B7280", text: lang.slice(0, 2).toUpperCase(), ink: LIGHT };
}

/**
 * A picture, for a pane holding one.
 *
 * Drawn here rather than taken from Devicon, which marks languages and tools
 * and has nothing for "this is an image" — and a pane showing a screenshot was
 * getting the grey tile with its language's initials on it, so a dashboard
 * screenshot was labelled TX for plain text. Every editor marks an image file
 * with a picture, and this is that: a tile, two hills and a sun.
 */
export const IMAGE_MARK: FileMark = {
  kind: "icon",
  icon: {
    viewBox: "0 0 24 24",
    color: "#4C8DB8",
    paths: [
      { d: "M3.2 6A2.8 2.8 0 0 1 6 3.2h12A2.8 2.8 0 0 1 20.8 6v12A2.8 2.8 0 0 1 18 20.8H6A2.8 2.8 0 0 1 3.2 18z", fill: "#4C8DB8" },
      // The hills meet the tile's lower edge, so the glyph reads as a picture
      // rather than as two triangles floating in a square.
      { d: "M3.2 17.6 9 10.4l4.2 5.2 2.3-2.6 5.3 6.1v-1.1A2.8 2.8 0 0 1 18 20.8H6a2.8 2.8 0 0 1-2.8-2.8z", fill: "#FFFFFF", opacity: 0.92 },
      { d: "M16.4 9.1a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0", fill: "#FFFFFF", opacity: 0.85 },
    ],
  },
};

/** The editor's own mark, for window chrome that wants one. */
export function editorMark(id: string): Icon | undefined {
  return ICONS[`editor:${id}`];
}

/** A tab label for a file with no name yet, based on its language. */
export function iconFor(filename: string, lang: string): FileMark {
  const ext = filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "";
  const byExt: Record<string, string> = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "jsx",
    py: "python",
    go: "go",
    rs: "rust",
    java: "java",
    cs: "csharp",
    cpp: "cpp",
    cc: "cpp",
    h: "c",
    c: "c",
    php: "php",
    rb: "ruby",
    swift: "swift",
    kt: "kotlin",
    dart: "dart",
    scala: "scala",
    ex: "elixir",
    exs: "elixir",
    hs: "haskell",
    clj: "clojure",
    lua: "lua",
    zig: "zig",
    pl: "perl",
    html: "html",
    css: "css",
    scss: "scss",
    less: "less",
    vue: "vue",
    svelte: "svelte",
    astro: "astro",
    json: "json",
    yml: "yaml",
    yaml: "yaml",
    toml: "toml",
    xml: "xml",
    md: "markdown",
    mdx: "mdx",
    sh: "shellscript",
    bash: "shellscript",
    zsh: "shellscript",
    ps1: "powershell",
    sql: "sql",
    graphql: "graphql",
    gql: "graphql",
    prisma: "prisma",
    proto: "proto",
    tf: "terraform",
    nix: "nix",
    sol: "solidity",
    diff: "diff",
    patch: "diff",
  };
  return fileMark(byExt[ext] ?? lang);
}

/**
 * The activity-bar glyphs, as SVG path data on a 24-unit grid.
 *
 * Stroked rather than filled, at the weight VS Code's own icon set uses, so
 * they read at the 18px the bar gives them.
 */
export const ACTIVITY_ICONS: string[] = [
  // Explorer: stacked pages.
  "M4.5 3.5h7l3.5 3.5v13h-10.5z M11.5 3.5v4h4",
  // Search: a magnifier.
  "M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M15 15l4.5 4.5",
  // Source control: a branch.
  "M7 5.5v9 M7 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M7 16.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M17 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M17 9.5v2c0 2-2 3-4 3h-3",
  // Run and debug: a play button with a bug body.
  "M5.5 5.5l10 6-10 6z",
  // Extensions: four tiles.
  "M4.5 4.5h7v7h-7z M14 4.5h5.5v5.5H14z M14 14h5.5v5.5H14z M4.5 14h5.5v5.5H4.5z",
];

/** Status-bar glyphs, on the same grid. */
export const STATUS_ICONS = {
  branch: "M7 5.5v9 M7 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M7 16.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M17 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M17 9.5v2c0 2-2 3-4 3h-3",
  error: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 7.5v6 M12 16.2v.3",
  warn: "M12 4l8.5 15.5h-17z M12 10v4.5 M12 17v.3",
  sync: "M19 7.5a8 8 0 0 0-14-2 M5 16.5a8 8 0 0 0 14 2 M19 3v4.5h-4.5 M5 21v-4.5h4.5",
  bell: "M12 3.5a5 5 0 0 0-5 5v4l-1.5 3h13l-1.5-3v-4a5 5 0 0 0-5-5z M10 18.5a2 2 0 0 0 4 0",
};

/** A single folder/file row's chevron, for the explorer tree. */
export const CHEVRON = "M9 6l6 6-6 6";
export const FOLDER_GLYPH = "M3.5 6.5h6l2 2.5h9v10h-17z";
