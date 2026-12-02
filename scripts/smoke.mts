/**
 * Engine smoke test: detection, highlighting, layout, SVG, URL codec.
 *
 * Run with `npx tsx scripts/smoke.mts`. Writes sample SVGs to `tmp/` so the
 * renderer can be looked at rather than only asserted about.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { detectLanguage } from "../src/lib/detect";
import { compose } from "../src/lib/render/compose";
import { renderSvg } from "../src/lib/render/svg";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "../src/lib/snippet";
import { decodeSnippet, encodeSnippet } from "../src/lib/state";

const CASES: Array<[string, string]> = [
  ["typescript", `export interface User { id: string; name: string }\nconst x = 1 as const;`],
  ["javascript", `const fs = require('fs');\nmodule.exports = { run };\nfunction run() { console.log('hi') }`],
  ["tsx", `export default function Card({ title }: { title: string }) {\n  return <div className="card">{title}</div>;\n}`],
  ["python", `def greet(name: str) -> str:\n    return f"hello {name}"\n\nif __name__ == "__main__":\n    print(greet("x"))`],
  ["go", `package main\n\nimport "fmt"\n\nfunc main() {\n\tif err != nil {\n\t\tfmt.Println(err)\n\t}\n}`],
  ["rust", `pub fn main() {\n    let mut v = vec![1];\n    println!("{:?}", v);\n}`],
  ["sql", `SELECT u.id, count(*) FROM users u JOIN orders o ON o.user_id = u.id GROUP BY u.id;`],
  ["json", `{"name":"x","version":"1.0.0","deps":{"a":"^1"}}`],
  ["yaml", `version: 3\nservices:\n  web:\n    image: nginx\n    ports:\n      - 80:80`],
  ["css", `.card { display: flex; padding: 1rem; color: #333; }\n@media (max-width: 40rem) { .card { display: block } }`],
  ["html", `<!DOCTYPE html>\n<html><body><div class="x">hi</div></body></html>`],
  ["shellscript", `#!/usr/bin/env bash\nset -euo pipefail\ndocker ps | grep web | awk '{print $1}'`],
  ["ruby", `class User\n  attr_accessor :name\n  def greet\n    puts "hi"\n  end\nend`],
  ["java", `public class Main {\n  public static void main(String[] args) {\n    System.out.println("hi");\n  }\n}`],
  ["elixir", `defmodule App do\n  def run(x) do\n    x |> Enum.map(&(&1 * 2))\n  end\nend`],
  ["swift", `import SwiftUI\n\nstruct ContentView: View {\n  var body: some View { Text("hi") }\n}`],
  ["dockerfile-ish", `FROM node:20-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci\nCMD ["node", "server.js"]`],
  ["terraform", `resource "aws_s3_bucket" "b" {\n  bucket = var.name\n}`],
  ["diff", `diff --git a/x b/x\n@@ -1,3 +1,3 @@\n-old\n+new`],
  ["solidity", `pragma solidity ^0.8.0;\ncontract Token {\n  mapping(address => uint256) balances;\n}`],
  ["markdown", `# Title\n\nSome **bold** text and a [link](https://x.com).\n\n- one\n- two`],
  ["csharp", `using System;\nnamespace App {\n  class P { static void Main() { Console.WriteLine("hi"); } }\n}`],
];

let pass = 0;
let fail = 0;

console.log("\n— detection —\n");
for (const [expected, code] of CASES) {
  const got = detectLanguage(code);
  const ok =
    got.lang === expected ||
    (expected === "dockerfile-ish" && got.lang === "docker") ||
    (expected === "tsx" && ["tsx", "jsx", "typescript"].includes(got.lang));
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${expected.padEnd(16)} -> ${got.lang.padEnd(14)} conf ${String(got.confidence).padEnd(5)}`);
}
console.log(`\n${pass} ok, ${fail} failed\n`);

console.log("— render —\n");
mkdirSync("tmp", { recursive: true });

async function render(name: string, snippet: Snippet) {
  const input = await compose(snippet);
  const { svg, width, height, metrics } = await renderSvg(input);
  writeFileSync(`tmp/${name}.svg`, svg);
  console.log(
    `ok   ${name.padEnd(24)} ${String(width).padStart(5)}x${String(height).padEnd(5)} ` +
      `panes ${metrics.groups.length} lines ${String(metrics.lineCount).padStart(3)} svg ${(svg.length / 1024).toFixed(1)}kb`,
  );
}

const SAMPLE = DEFAULT_SNIPPET.panes[0];

await render("a-default", DEFAULT_SNIPPET);

await render("b-full-editor", {
  ...DEFAULT_SNIPPET,
  sidebar: true,
  activityBar: true,
  statusBar: true,
  breadcrumbs: true,
  minimap: true,
  theme: "github-dark-default",
  background: "horizon-deep",
  fontSize: 13,
  shadow: 3,
  padding: 64,
});

await render("c-split-diff", {
  ...DEFAULT_SNIPPET,
  split: "row",
  theme: "tokyo-night",
  background: "ribbon-dusk",
  fontSize: 13,
  statusBar: true,
  panes: [
    newPane({
      lang: "typescript",
      title: "before.ts",
      caption: "Before",
      code: `function total(items) {\n  let t = 0\n  for (var i=0;i<items.length;i++){\n    t = t + items[i].price\n  }\n  return t\n}`,
      marks: { 3: "remove", 4: "remove" },
      ghostTabs: [],
    }),
    newPane({
      lang: "typescript",
      title: "after.ts",
      caption: "After",
      code: `function total(items: Item[]) {\n  return items.reduce(\n    (t, item) => t + item.price,\n    0,\n  );\n}`,
      marks: { 2: "add", 3: "add", 4: "add" },
      ghostTabs: [],
    }),
  ],
});

await render("d-laptop", {
  ...DEFAULT_SNIPPET,
  device: "laptop",
  tilt: "flat",
  reflection: 0.22,
  sidebar: true,
  activityBar: true,
  statusBar: true,
  minimap: true,
  theme: "catppuccin-mocha",
  background: "bloom-violet",
  fontSize: 12,
  padding: 76,
  shadow: 3,
});

await render("e-browser", {
  ...DEFAULT_SNIPPET,
  device: "browser",
  reflection: 0.22,
  theme: "vitesse-light",
  background: "ribbon-day",
  url: "codeshots.app/studio",
  fontSize: 14,
  padding: 60,
  shadow: 3,
});

await render("f-social", {
  ...DEFAULT_SNIPPET,
  tabs: false,
  lineNumbers: false,
  indentGuides: false,
  theme: "vesper",
  background: "ribbon-forest",
  fontSize: 18,
  lineHeight: 1.64,
  padding: 64,
  shape: "1.91:1",
  signature: "@handle",
  radius: 14,
});

await render("g-terminal-stack", {
  ...DEFAULT_SNIPPET,
  split: "column",
  theme: "nord",
  background: "horizon-dawn",
  fontSize: 13,
  statusBar: true,
  panes: [
    newPane({ lang: "go", title: "main.go", code: `package main\n\nfunc main() {\n\tif err := run(); err != nil {\n\t\tlog.Fatal(err)\n\t}\n}`, ghostTabs: [] }),
    newPane({
      kind: "terminal",
      lang: "shellsession",
      title: "zsh",
      code: `$ go build ./... && ./server\nlistening on :8080\n$ curl -s localhost:8080/health\n{"ok":true}`,
      ghostTabs: [],
    }),
  ],
});

await render("i-cjk-rotate", {
  ...DEFAULT_SNIPPET,
  rotate: -6,
  tilt: "left",
  tabSize: 4,
  theme: "everforest-dark",
  background: "ribbon-forest",
  panes: [newPane({ lang: "go", title: "hello.go", code: `package main\n\nfunc main() {\n\tfmt.Println("你好, 世界")\n\tif err != nil {\n\t\treturn err\n\t}\n}`, ghostTabs: [] })],
});

console.log("\n— laptop finishes —\n");
for (const shell of ["white", "silver", "graphite", "midnight", "black"] as const) {
  await render(`lap-${shell}`, {
    ...DEFAULT_SNIPPET,
    device: "laptop",
    shell,
    tilt: "flat",
    reflection: 0.2,
    tabs: true,
    statusBar: true,
    theme: "vitesse-dark",
    background: "graphite",
    fontSize: 11,
    padding: 40,
    shadow: 3,
  });
}

console.log("\n— editor styles —\n");
for (const ed of ["vscode", "jetbrains", "xcode", "zed", "sublime", "neovim"] as const) {
  await render(`ed-${ed}`, {
    ...DEFAULT_SNIPPET,
    editor: ed,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    theme: ed === "xcode" ? "github-light-default" : ed === "jetbrains" ? "dracula" : ed === "neovim" ? "tokyo-night" : "vitesse-dark",
    background: "graphite",
    fontSize: 12,
    padding: 32,
  });
}

console.log("\n— url codec —\n");
for (const [name, s] of [
  ["default", DEFAULT_SNIPPET],
  [
    "marked split",
    {
      ...DEFAULT_SNIPPET,
      split: "row" as const,
      theme: "nord",
      sidebar: true,
      statusBar: true,
      device: "laptop" as const,
      tilt: "desk",
      panes: [{ ...SAMPLE, marks: { 3: "add" as const, 9: "focus" as const } }, newPane({ code: "const x = 1;", title: "b.ts", ghostTabs: [] })],
    },
  ],
] as const) {
  const enc = encodeSnippet(s as Snippet);
  const back = decodeSnippet(enc);
  // Pane ids are regenerated on decode, so compare everything else.
  const strip = (x: Snippet) => JSON.stringify({ ...x, panes: x.panes.map(({ id, ...rest }) => rest) });
  const same = back ? strip(back.snippet) === strip(s as Snippet) : false;
  if (same) pass++;
  else fail++;
  console.log(`${same ? "ok  " : "FAIL"} ${name.padEnd(14)} ${enc.length} url chars`);
  if (!same && back) {
    console.log("  want:", strip(s as Snippet).slice(0, 300));
    console.log("  got: ", strip(back.snippet).slice(0, 300));
  }
}

console.log(`\nSVGs in tmp/. ${fail === 0 ? "all clean." : `${fail} failure(s).`}\n`);
process.exit(fail === 0 ? 0 : 1);
