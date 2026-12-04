/**
 * How often language detection is right, on the kind of code people paste.
 *
 * Detection is a scored rule set, which means changing one rule can quietly
 * cost accuracy on a language nobody was thinking about. This is the fixture
 * set that makes that visible: short, ordinary snippets — the only kind this
 * product ever sees — with the answer written down.
 *
 * It reports both halves of the job separately, because they fail differently:
 *
 *   - **right** is whether the top guess is the language.
 *   - **usable** is whether it also clears the confidence gate the editor uses
 *     before it will act. A correct answer below the gate is thrown away, and
 *     that is exactly how pasting JavaScript into a Go pane left it on Go.
 *
 * Run: `npm run detectbench`.
 */
import { detectLanguage } from "../src/lib/detect";

/** The bar `onPaste` applies before it will change the language under you. */
const GATE = 0.25;

const CASES: Array<[string, string, string]> = [
  // --- the two that matter most, in every shape people write them ---------
  ["javascript", "esm function", `export async function retry(work, { tries = 3 } = {}) {\n  for (let i = 0; i < tries; i++) {\n    try {\n      return await work();\n    } catch (err) {}\n  }\n}`],
  ["javascript", "arrow + log", `const sum = (xs) => xs.reduce((a, b) => a + b, 0);\nconsole.log(sum([1, 2, 3]));`],
  ["javascript", "react hook", `export function useDebounced(value, ms = 300) {\n  const [v, setV] = useState(value);\n  useEffect(() => {}, [value]);\n  return v;\n}`],
  ["javascript", "imports", `import { readFile } from "node:fs/promises";\n\nconst raw = await readFile("./a.json", "utf8");\nconsole.log(JSON.parse(raw));`],
  ["javascript", "commonjs", `const express = require("express");\nmodule.exports = express();`],
  ["typescript", "interface", `interface User {\n  id: string;\n  name: string;\n}\n\nexport const get = async (id: string): Promise<User> => fetch(id).then((r) => r.json());`],
  ["typescript", "generics", `export function first<T>(xs: T[]): T | undefined {\n  return xs[0];\n}`],
  ["typescript", "typed retry", `export async function retry<T>(\n  work: () => Promise<T>,\n  { tries = 3 }: { tries?: number } = {},\n): Promise<T> {\n  let last: unknown;\n  throw last;\n}`],
  ["typescript", "type alias", `type Result<T> = { ok: true; value: T } | { ok: false; error: string };\n\nexport const unwrap = <T,>(r: Result<T>): T => {\n  if (!r.ok) throw new Error(r.error);\n  return r.value;\n};`],

  /*
   * Markup, which JavaScript used to win outright.
   *
   * `export function Badge(…)` matches JavaScript's own strong rule, and it
   * matched it harder than anything TSX had — so the most ordinary React
   * component there is came back as JavaScript, and pasting one over a Swift
   * pane left you with a .js file full of tags.
   */
  ["tsx", "typed component", `export function Badge({ label }: { label: string }) {\n  const [on, setOn] = useState(false);\n  return <button onClick={() => setOn(!on)}>{label}</button>;\n}`],
  ["tsx", "arrow component", `const Row = ({ user }: { user: User }) => (\n  <li className="row">\n    <span>{user.name}</span>\n  </li>\n);`],
  ["jsx", "untyped component", `export function Badge({ label }) {\n  const [on, setOn] = useState(false);\n  return <button onClick={() => setOn(!on)}>{label}</button>;\n}`],
  // Swift and Kotlin look alike enough to be worth pinning: both declare
  // types with a colon, both use braces, and a detector that confuses them
  // leaves the status bar lying about the file.
  ["swift", "swiftui view", `struct ContentView: View {\n    @State private var count = 0\n    var body: some View {\n        Button("Tap") { count += 1 }\n            .buttonStyle(.borderedProminent)\n    }\n}`],
  /*
   * The Swift most people write, which is not SwiftUI.
   *
   * A view was the only Swift in here, and it is the easiest Swift there is:
   * `@State`, `some View` and a trailing closure score 1.00 on their own. The
   * two below came back at 0.15 and as TypeScript respectively, which is the
   * detector being right and being thrown away, and then simply wrong.
   */
  ["swift", "struct and method", `struct Item: Codable {\n    let price: Double\n}\n\nfunc total(_ items: [Item]) -> Double {\n    items.reduce(0) { $0 + $1.price }\n}`],
  ["swift", "class with state", `class Store {\n    private var items: [Item] = []\n\n    func add(_ item: Item) {\n        items.append(item)\n    }\n}`],
  ["kotlin", "data class", `data class User(val id: Long, val name: String)\n\nfun main() {\n    val users = listOf(User(1, "Ada"))\n    users.filter { it.id > 0 }.forEach { println(it.name) }\n}`],

  // --- everything else, so a JavaScript fix cannot quietly cost them ------
  // Half the Lua anybody pastes is Neovim configuration, which shares no
  // keywords with the Lua in a textbook.
  ["lua", "lazy.nvim spec", `return {\n  "nvim-telescope/telescope.nvim",\n  dependencies = { "nvim-lua/plenary.nvim" },\n  keys = {\n    { "<leader>ff", "<cmd>Telescope find_files<cr>", desc = "Find files" },\n  },\n}`],
  ["lua", "neovim module", `local M = {}\n\nfunction M.setup(opts)\n  vim.keymap.set("n", "<leader>w", vim.cmd.write)\nend\n\nreturn M`],
  ["lua", "classic", `local function sum(t)\n  local n = 0\n  for _, v in ipairs(t) do\n    n = n + v\n  end\n  return n\nend`],
  ["python", "typed def", `def backoff(attempt: int, base: float = 0.2) -> float:\n    ceiling = base * 2 ** attempt\n    return random.uniform(0, min(ceiling, 30.0))`],
  ["python", "imports", `import os\nimport sys\n\ndef main():\n    print(os.getcwd())`],
  ["go", "main", `package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("hello")\n}`],
  ["go", "method", `func (s *Server) Health(w http.ResponseWriter, r *http.Request) {\n\tif err := s.db.Ping(); err != nil {\n\t\thttp.Error(w, "down", 503)\n\t\treturn\n\t}\n}`],
  ["rust", "main", `fn main() {\n    let xs = vec![1, 2, 3];\n    let total: i32 = xs.iter().sum();\n    println!("{}", total);\n}`],
  ["rust", "result", `pub fn parse(input: &str) -> Result<Config, Error> {\n    let raw: Raw = toml::from_str(input)?;\n    Ok(Config { port: raw.port.unwrap_or(8080) })\n}`],
  ["java", "class", `public class App {\n    public static void main(String[] args) {\n        System.out.println("hi");\n    }\n}`],
  ["ruby", "def", `def greet(name)\n  puts "hi #{name}"\nend`],
  ["sql", "select", `SELECT u.plan, count(*) AS n\n  FROM users u\n  JOIN orders o ON o.user_id = u.id\n GROUP BY u.plan;`],
  ["shellscript", "script", `#!/usr/bin/env bash\nset -euo pipefail\n\nfor f in *.log; do\n  grep -c ERROR "$f" | tee -a counts.txt\ndone`],
  ["shellscript", "env exports", `export PATH=/usr/local/bin:$PATH\nexport NODE_ENV=production\ncd /srv/app && npm ci`],
  ["css", "rule", `.card {\n  display: flex;\n  border-radius: 12px;\n  color: var(--ink);\n}`],
  ["html", "doc", `<!doctype html>\n<html>\n  <body>\n    <h1>Hello</h1>\n  </body>\n</html>`],
  ["json", "object", `{\n  "name": "codeshots",\n  "version": "1.0.0",\n  "private": true\n}`],
  ["yaml", "workflow", `name: CI\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    runs-on: ubuntu-latest`],
  ["docker", "file", `FROM node:24-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci\nCMD ["node", "server.js"]`],
];

let right = 0;
let usable = 0;
const misses: string[] = [];

for (const [want, label, code] of CASES) {
  const d = detectLanguage(code);
  const ok = d.lang === want;
  const acts = ok && d.confidence >= GATE;
  if (ok) right += 1;
  if (acts) usable += 1;
  const mark = acts ? "ok  " : ok ? "weak" : "WRONG";
  console.log(
    `${mark} ${want.padEnd(12)} ${label.padEnd(13)} -> ${d.lang.padEnd(12)} ${d.confidence.toFixed(2)}`,
  );
  if (!acts) misses.push(`${want}/${label}: ${d.lang} @ ${d.confidence.toFixed(2)}`);
}

console.log(`\nright:  ${right}/${CASES.length}`);
console.log(`usable: ${usable}/${CASES.length}   (correct and above the ${GATE} gate)`);
if (misses.length) console.log(`\nnot acted on:\n  ${misses.join("\n  ")}`);

// The gate exists so noise is left alone; prove it still is.
const NOISE = [
  "The quick brown fox jumps over the lazy dog and keeps going.",
  "Dear team,\n\nPlease review the attached document before Friday.",
  "alpha\nbravo\ncharlie",
  "Error: connection refused at 10.0.0.1:5432 after 3 attempts",
];
const firing = NOISE.filter((t) => {
  const d = detectLanguage(t);
  return d.lang !== "text" && d.confidence >= GATE;
});
console.log(`\nnoise that would change the language: ${firing.length}/${NOISE.length}`);
for (const t of firing) console.log(`  ${detectLanguage(t).lang} <- ${t.slice(0, 50)}`);

process.exit(usable === CASES.length && firing.length === 0 ? 0 : 1);
