#!/usr/bin/env node
/**
 * Generate `src/lib/generated/icons.ts` from Devicon.
 *
 * Devicon (MIT, © 2015 konpa) is the set every developer already recognises:
 * the real TypeScript square, the real Go gopher blue, the real Rust gear.
 * Drawing approximations of those by hand would be worse at every size, and
 * guessing at brand colours would be worse still.
 *
 * Only the icons this product actually lists are pulled in, each flattened to
 * its path data and shipped inside the bundle, so a tab icon costs no request
 * at runtime and an exported SVG carries its icons with it.
 *
 * Run with `npm run icons`. The output is committed, so a build never depends
 * on the network.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = "https://raw.githubusercontent.com/devicons/devicon/master";

/**
 * Codeshots language id -> Devicon icon name.
 *
 * A few deliberately borrow: JSX and TSX take React's mark because that is
 * what the file is, and a `.diff` takes Git's.
 */
const LANGUAGES = {
  typescript: "typescript",
  tsx: "react",
  javascript: "javascript",
  jsx: "react",
  python: "python",
  go: "go",
  rust: "rust",
  java: "java",
  csharp: "csharp",
  cpp: "cplusplus",
  c: "c",
  php: "php",
  ruby: "ruby",
  swift: "swift",
  kotlin: "kotlin",
  dart: "dart",
  scala: "scala",
  elixir: "elixir",
  erlang: "erlang",
  haskell: "haskell",
  clojure: "clojure",
  lua: "lua",
  perl: "perl",
  r: "r",
  html: "html5",
  css: "css3",
  scss: "sass",
  less: "less",
  vue: "vuejs",
  svelte: "svelte",
  astro: "astro",
  json: "json",
  yaml: "yaml",
  xml: "xml",
  markdown: "markdown",
  mdx: "markdown",
  shellscript: "bash",
  shellsession: "bash",
  powershell: "powershell",
  sql: "mysql",
  plsql: "oracle",
  graphql: "graphql",
  prisma: "prisma",
  docker: "docker",
  terraform: "terraform",
  nix: "nixos",
  solidity: "solidity",
  nginx: "nginx",
  "objective-c": "objectivec",
  matlab: "matlab",
  diff: "git",
  zig: "zig",
  julia: "julia",
  groovy: "groovy",
  fsharp: "fsharp",
  ocaml: "ocaml",
  crystal: "crystal",
  nim: "nim",
  latex: "latex",
  ini: "gnu",
  toml: "rust",
  proto: "protobuf",
};

/** Editor marks, for the window chrome. */
const EDITORS = {
  vscode: "vscode",
  jetbrains: "intellij",
  xcode: "xcode",
  sublime: "sublime",
  neovim: "neovim",
  zed: null,
  cursor: null,
};

const PREFER = ["plain", "original"];

async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function text(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.text();
}

/** Pull every path out of an icon, keeping each one's own fill. */
function extract(svg) {
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 128 128";
  const rootFill = svg.match(/<svg[^>]*\sfill="([^"]+)"/)?.[1] ?? null;

  const paths = [];
  const re = /<path\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(svg)) !== null) {
    const attrs = m[1];
    const d = attrs.match(/\bd="([^"]+)"/)?.[1];
    if (!d) continue;
    const fill = attrs.match(/\bfill="([^"]+)"/)?.[1] ?? rootFill;
    const opacity = attrs.match(/\bopacity="([^"]+)"/)?.[1];
    paths.push({ d, fill: fill && fill !== "none" ? fill : null, opacity: opacity ? Number(opacity) : undefined });
  }
  return { viewBox, paths };
}

const catalogue = await json(`${RAW}/devicon.json`);
const byName = new Map(catalogue.map((e) => [e.name, e]));

const out = {};
const missing = [];

async function pull(key, iconName) {
  if (!iconName) {
    missing.push(`${key} (no Devicon equivalent)`);
    return;
  }
  const entry = byName.get(iconName);
  if (!entry) {
    missing.push(`${key} -> ${iconName} (not in devicon.json)`);
    return;
  }

  const variants = entry.versions?.svg ?? [];
  const variant = PREFER.find((v) => variants.includes(v)) ?? variants[0];
  if (!variant) {
    missing.push(`${key} -> ${iconName} (no svg variants)`);
    return;
  }

  const svg = await text(`${RAW}/icons/${iconName}/${iconName}-${variant}.svg`);
  if (!svg) {
    missing.push(`${key} -> ${iconName}-${variant} (fetch failed)`);
    return;
  }

  const { viewBox, paths } = extract(svg);
  if (paths.length === 0) {
    missing.push(`${key} -> ${iconName} (no paths)`);
    return;
  }

  // Devicon writes `#000` for marks that are meant to take the surrounding
  // colour; those read as a hole on a dark tab, so they are given the
  // catalogue's colour instead.
  let colour = entry.color && entry.color !== "#000" ? entry.color : null;
  if (!colour) {
    const firstFill = paths.find((p) => p.fill && p.fill !== "#000" && p.fill.toLowerCase() !== "#000000");
    colour = firstFill?.fill ?? "#8B8F96";
  }

  out[key] = { viewBox, paths, color: colour, source: `${iconName}-${variant}` };
  process.stdout.write(".");
}

for (const [key, icon] of Object.entries(LANGUAGES)) await pull(key, icon);
for (const [key, icon] of Object.entries(EDITORS)) await pull(`editor:${key}`, icon);

console.log("");

const body = `/**
 * Language and tool marks, generated from Devicon.
 *
 * Do not edit by hand: run \`npm run icons\`.
 *
 * Devicon is MIT licensed, © 2015 konpa — https://github.com/devicons/devicon
 * The marks themselves remain the property of their respective owners and are
 * used here only to identify the file type, the way an editor does.
 */

export type IconPath = { d: string; fill: string | null; opacity?: number };
export type Icon = { viewBox: string; paths: IconPath[]; color: string };

export const ICONS: Record<string, Icon> = ${JSON.stringify(
  Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { viewBox: v.viewBox, paths: v.paths, color: v.color }])),
  null,
  2,
)};
`;

await mkdir(resolve(root, "src/lib/generated"), { recursive: true });
await writeFile(resolve(root, "src/lib/generated/icons.ts"), body);

const bytes = Buffer.byteLength(body);
console.log(`icons: ${Object.keys(out).length} written to src/lib/generated/icons.ts (${(bytes / 1024).toFixed(0)} KB)`);
if (missing.length) {
  console.log(`\nno icon for ${missing.length}, these fall back to a lettered tile:`);
  for (const m of missing) console.log("  " + m);
}
