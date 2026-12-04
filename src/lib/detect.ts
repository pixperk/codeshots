/**
 * Language detection from a pasted snippet.
 *
 * Deliberately a scored rule set rather than a model: it runs in under a
 * millisecond with no download, it is debuggable when it gets something wrong,
 * and on short snippets — which is all this product ever sees — hand-written
 * signals beat a classifier trained on whole files.
 *
 * Each rule contributes a weight. Rules that can only be true for one language
 * (`fn main()`, `<?php`, `defmodule`) are weighted far above rules that merely
 * lean (`function`, `return`). Detection reports a confidence so the editor can
 * say "assumed" instead of silently picking wrong.
 */

type Rule = { re: RegExp; w: number };

type Candidate = {
  lang: string;
  /** Decisive markers: one match is near-proof. */
  strong?: Rule[];
  /** Supporting signals. */
  weak?: Rule[];
  /** Matches that rule the language out entirely. */
  veto?: RegExp[];
};

const s = (re: RegExp, w = 10): Rule => ({ re, w });
const k = (re: RegExp, w = 3): Rule => ({ re, w });

const CANDIDATES: Candidate[] = [
  {
    lang: "json",
    strong: [s(/^\s*[[{][\s\S]*[\]}]\s*$/, 6)],
    weak: [k(/"[^"]+"\s*:/, 4), k(/:\s*(true|false|null)\b/, 3)],
    veto: [/^\s*(function|const|let|var|import|def|class)\s/m, /=>/, /\/\//],
  },
  {
    lang: "tsx",
    strong: [
      s(/:\s*(React\.)?(FC|FunctionComponent)\b/),
      s(/^\s*(export\s+)?(default\s+)?function\s+[A-Z]\w*\s*\([^)]*\)\s*(:\s*[\w.<>[\]|\s]+)?\s*\{[\s\S]*<\w/m, 8),
      /*
       * A tag and a type annotation in the same file. That combination is
       * TSX and nothing else, so it is worth more than any single shape.
       *
       * Both of the rules above describe one *construct* — a component
       * declared a particular way — and a file can be unmistakably TSX
       * without containing either: an arrow component, a hook returning
       * markup, a fragment. Meanwhile `export function Badge(…)` matches
       * JavaScript's own strong rule at 9 against TSX's 8, so the most
       * ordinary TSX file there is came back as JavaScript. Two lookaheads
       * ask the question that actually settles it, in any order and anywhere
       * in the file.
       */
      s(
        /^(?=[\s\S]*<\/?[A-Za-z][\w.]*[\s/>])(?=[\s\S]*:\s*(?:string|number|boolean|React\.|JSX\.|\w+\[\]|\{\s*\w+\s*:|[A-Z]\w*\s*[,)>\]|;]))/,
        14,
      ),
    ],
    weak: [k(/<\/[A-Za-z][\w.]*>/, 5), k(/\binterface\s+\w+/, 4), k(/:\s*(string|number|boolean)\b/, 4), k(/\buseState<\w/, 6)],
  },
  {
    lang: "jsx",
    // A closing tag with no type annotation anywhere (the veto below) is
    // plain JSX. Without this, JavaScript's `export function` outscored it
    // for the same reason it outscored TSX.
    strong: [s(/^\s*import\s+React\b/m, 8), s(/<\/[A-Za-z][\w.]*>/, 11)],
    weak: [k(/<\/[A-Za-z][\w.]*>/, 5), k(/className=/, 4), k(/\bconst\s+\[\w+,\s*set[A-Z]/, 5)],
    /*
     * Anything that can only be a type annotation hands the file to TSX.
     *
     * The last two matter for arrow components, which annotate their one
     * destructured prop — `({ user }: { user: User }) =>` — and so carry no
     * `string`, no `number` and no `interface` anywhere.
     */
    veto: [
      /:\s*(string|number|boolean)\s*[=;,)]/,
      /\binterface\s+\w+\s*\{/,
      /:\s*\{\s*\w+\s*:\s*\w/,
      /\)\s*:\s*[A-Z]\w*/,
    ],
  },
  {
    lang: "typescript",
    /*
     * Raising JavaScript's floor raises the bar TypeScript has to clear, since
     * every TypeScript file is also valid-looking JavaScript. These are the
     * marks that only appear once types are involved: a declared generic, an
     * annotated return, a typed parameter list.
     */
    strong: [
      s(/^\s*(export\s+)?(type|interface)\s+\w+/m),
      s(/\bas\s+(const|unknown|any)\b/),
      s(/^\s*enum\s+\w+/m),
      s(/\bfunction\s+\w*<[A-Z]\w*[,>]/, 10),
      s(/\)\s*:\s*(Promise<|[A-Z]\w*(<|\[|\s*\||\s*\{)|string|number|boolean|void)/, 9),
      s(/\(\s*\w+\s*:\s*(string|number|boolean|unknown|any|[A-Z]\w*)/, 8),
    ],
    weak: [
      k(/:\s*(string|number|boolean|void|unknown|never|any)\b/, 5),
      k(/<[A-Z]\w*(,\s*[A-Z]\w*)*>/, 3),
      k(/\?\s*:/, 3),
      k(/^\s*(public|private|readonly)\s/m, 4),
      k(/:\s*[A-Z]\w*(\[\])?\s*[=;,)]/, 4),
      k(/\blet\s+\w+\s*:\s*\w/, 5),
    ],
  },
  {
    lang: "javascript",
    /*
     * Modern JavaScript had no strong signal at all: the only two were
     * `require(` and `module.exports`, both CommonJS, which most code written
     * in the last several years does not contain. So an ordinary ESM module
     * scored on `const` and `=>` alone and came out at 0.05 — correct, and far
     * too weak for the editor to act on. Pasting JavaScript into a Go pane
     * left it saying Go.
     *
     * These are the shapes a module actually opens with.
     */
    strong: [
      s(/\brequire\(['"]/),
      s(/\bmodule\.exports\b/),
      s(/^\s*export\s+(default\s+)?(async\s+)?function\b/m, 9),
      s(/^\s*export\s+(default\s+)?(const|let|class)\b/m, 8),
      s(/^\s*import\s+[\w*{][^;\n]*\sfrom\s+['"]/m, 9),
      s(/^\s*export\s*\{[^}]*\}\s*(from\s+['"])?/m, 7),
    ],
    weak: [
      k(/^\s*(const|let|var)\s+\w+\s*=/m, 4),
      k(/=>/, 3),
      k(/\bfunction\s*\w*\s*\(/, 3),
      k(/\basync\s+function\b/, 3),
      k(/console\.log\(/, 4),
      k(/\bawait\s+/, 2),
      k(/===|!==/, 4),
      k(/\bconst\s*\[\w+,\s*set[A-Z]/, 5),
      k(/\b(useState|useEffect|useMemo|useCallback)\s*\(/, 6),
      k(/\.(then|catch|map|filter|reduce|forEach)\s*\(/, 3),
      k(/\bnew Promise\s*\(/, 4),
    ],
    // The last two: markup in the file means it is JSX or TSX, whatever else
    // it looks like.
    veto: [/^\s*(def|fn|func|package|public\s+class)\s/m, /<\/[A-Za-z][\w.]*>/, /<[A-Z]\w*(\s[^>]*)?\/>/],
  },
  {
    lang: "python",
    strong: [s(/^\s*def\s+\w+\s*\([^)]*\)\s*(->\s*[\w.[\], |]+)?\s*:/m), s(/^\s*(from\s+[\w.]+\s+)?import\s+\w/m, 7), s(/\bif\s+__name__\s*==/)],
    weak: [k(/^\s*class\s+\w+(\(.*\))?\s*:/m, 6), k(/\bself\b/, 4), k(/\bprint\(/, 3), k(/^\s*@\w+/m, 2), k(/\belif\b/, 5), k(/\bNone\b/, 3), k(/f"[^"]*\{/, 4)],
  },
  {
    lang: "go",
    strong: [s(/^\s*package\s+\w+\s*$/m), s(/\bfunc\s+\w*\s*\(/, 8), s(/:=/, 7)],
    weak: [k(/\bfmt\./, 5), k(/\berr\s*!=\s*nil\b/, 8), k(/^\s*import\s+\(/m, 5), k(/\bchan\s+\w/, 4), k(/\bgo\s+func\b/, 5)],
  },
  {
    lang: "rust",
    strong: [s(/\bfn\s+\w+\s*(<[^>]*>)?\s*\(/), s(/\blet\s+mut\b/), s(/^\s*impl(<[^>]*>)?\s+/m), s(/->\s*Result</)],
    weak: [k(/\buse\s+[\w:]+(::\{)?/, 5), k(/\bpub\s+(fn|struct|enum|mod)\b/, 6), k(/::<?/, 3), k(/&(mut\s+)?self\b/, 5), k(/\bmatch\s+\w+\s*\{/, 4), k(/Option</, 4), k(/!\[/, 2), k(/\bprintln!/, 8)],
  },
  {
    lang: "java",
    strong: [s(/\bpublic\s+(static\s+)?(final\s+)?class\s+\w+/), s(/public\s+static\s+void\s+main\s*\(/), s(/System\.out\.print/)],
    weak: [k(/^\s*package\s+[\w.]+;/m, 6), k(/^\s*import\s+[\w.]+;/m, 5), k(/@Override\b/, 6), k(/\bnew\s+\w+<[^>]*>\(/, 3), k(/\bprivate\s+(final\s+)?\w+\s+\w+;/, 4)],
  },
  {
    lang: "csharp",
    strong: [s(/\bnamespace\s+[\w.]+/), s(/\busing\s+System(\.\w+)*;/), s(/Console\.WriteLine/)],
    weak: [k(/\bpublic\s+\w+\s+\w+\s*\{\s*get;/, 8), k(/\bvar\s+\w+\s*=/, 3), k(/\basync\s+Task</, 6), k(/\bstring\[\]\s/, 3)],
  },
  {
    lang: "cpp",
    strong: [s(/#include\s*<(iostream|vector|string|memory|algorithm)>/), s(/\bstd::/, 9), s(/\btemplate\s*</)],
    weak: [k(/\busing\s+namespace\s+std;/, 8), k(/\bnullptr\b/, 5), k(/\bcout\s*<</, 7), k(/::\w+\s*\(/, 2)],
  },
  {
    lang: "c",
    strong: [s(/#include\s*<(stdio|stdlib|string|unistd)\.h>/)],
    weak: [k(/\bprintf\s*\(/, 5), k(/\bmalloc\s*\(/, 5), k(/\bint\s+main\s*\(/, 5), k(/\bstruct\s+\w+\s*\{/, 3), k(/\bNULL\b/, 3)],
    veto: [/\bstd::/, /\bclass\s+\w+\s*[{:]/, /\bnullptr\b/],
  },
  {
    lang: "php",
    strong: [s(/<\?php/, 20), s(/\$this->/, 9), s(/\bfunction\s+\w+\s*\([^)]*\)\s*(:\s*\w+)?\s*\{/, 3)],
    weak: [k(/\$\w+\s*=/, 5), k(/\becho\s/, 4), k(/->\w+\(/, 2), k(/\bnamespace\s+[\w\\]+;/, 6), k(/\buse\s+[\w\\]+;/, 4)],
  },
  {
    lang: "ruby",
    strong: [s(/^\s*def\s+\w+[?!]?\s*(\([^)]*\))?\s*$/m), s(/\bend\s*$/m, 5), s(/\bputs\s/, 7), s(/\brequire\s+['"]/, 6)],
    weak: [k(/\bdo\s*\|\w/, 8), k(/:\w+\s*=>/, 5), k(/\battr_(accessor|reader|writer)\b/, 9), k(/@\w+\s*=/, 4), k(/\bnil\b/, 3), k(/#\{/, 4)],
  },
  {
    /*
     * Swift knew SwiftUI and almost nothing else.
     *
     * The rules below the import line were `func`, `let x: T` and a handful of
     * weak hints, which is enough for a `@State`-and-`some View` screen to
     * score 1.00 and nowhere near enough for the Swift most people write. An
     * ordinary struct with a method came back as Swift at 0.15 — correctly
     * identified and then thrown away, because the gate that stops the
     * detector guessing sits at 0.25. A class with a method lost to
     * TypeScript outright.
     *
     * It passed the bench the whole time, because the only Swift in the bench
     * was a SwiftUI view. The cases added alongside this are the ones that
     * were failing.
     *
     * What is new here is the Swift that is not in any other language: the
     * underscore that suppresses an external parameter label, conformance
     * written as `: Codable` on a type, `mutating func`, the property
     * wrappers, `if let` and `guard let` binding, and `private var`.
     */
    lang: "swift",
    strong: [
      s(/\bfunc\s+\w+\s*\(/, 6),
      s(/\blet\s+\w+\s*:\s*\w/, 4),
      s(/\bimport\s+(Foundation|SwiftUI|UIKit|Combine)\b/, 14),
      // `func total(_ items:` — nothing else labels parameters this way.
      s(/\bfunc\s+\w+\s*\(\s*_\s+\w+\s*:/, 14),
      s(/\b(struct|class|enum|extension)\s+\w+\s*:\s*(Codable|Decodable|Encodable|Equatable|Hashable|Identifiable|View|ObservableObject|Error|CaseIterable)\b/, 14),
      s(/\bmutating\s+func\b/, 16),
      s(/@(State|StateObject|Published|Binding|ObservedObject|EnvironmentObject|MainActor|escaping|discardableResult)\b/, 14),
    ],
    weak: [
      k(/\bvar\s+\w+\s*:\s*\w/, 4),
      k(/\bguard\s+let\b/, 9),
      k(/\bstruct\s+\w+\s*:\s*View\b/, 12),
      k(/\?\?/, 3),
      k(/\boverride\s+func\b/, 7),
      k(/\bif\s+let\s+\w+\s*=/, 8),
      // `: [Item]` and `[String: Int]`, the array and dictionary sugar.
      k(/:\s*\[\w+\]/, 6),
      k(/\[\s*\w+\s*:\s*\w+\s*\]/, 5),
      k(/\bprivate\s+(var|let)\b/, 8),
      k(/\bfinal\s+class\b/, 10),
      k(/\bextension\s+\w+\s*\{/, 7),
      k(/\bprotocol\s+\w+\s*(:\s*[\w\s,]+)?\{/, 7),
      k(/\bcase\s+\.\w+/, 6),
      k(/\btry\s+(await\s+)?\w/, 5),
      k(/\bself\.\w+\s*=/, 3),
    ],
  },
  {
    lang: "kotlin",
    strong: [s(/\bfun\s+\w+\s*\(/), s(/\bval\s+\w+\s*(:\s*\w+)?\s*=/, 7), s(/\bdata\s+class\b/, 12)],
    weak: [k(/\bvar\s+\w+\s*:\s*\w+\?/, 6), k(/\bcompanion\s+object\b/, 10), k(/\bsuspend\s+fun\b/, 10), k(/\bprintln\(/, 3)],
  },
  { lang: "elixir", strong: [s(/\bdefmodule\s+[\w.]+\s+do\b/, 20), s(/\bdef\s+\w+[?!]?\s*(\(.*\))?\s+do\b/, 10), s(/\|>/, 6)], weak: [k(/\bdefp\s/, 8), k(/:\w+\s*(,|\))/, 2), k(/\bend\b/, 2)] },
  { lang: "haskell", strong: [s(/^\s*\w+\s*::\s*.+->/m, 14), s(/^\s*module\s+[\w.]+\s+where/m, 18)], weak: [k(/\bdo\s*$/m, 3), k(/<\$>|<\*>|>>=/, 8), k(/\bwhere\b/, 4), k(/^\s*import\s+(qualified\s+)?Data\./m, 8)] },
  { lang: "scala", strong: [s(/\bobject\s+\w+\s+extends\s+App\b/, 16), s(/\bdef\s+\w+\s*(\[[^\]]*\])?\s*\(/, 5), s(/\bcase\s+class\b/, 14)], weak: [k(/\bval\s+\w+\s*(:\s*[\w[\]]+)?\s*=/, 4), k(/=>/, 2), k(/\btrait\s+\w+/, 7), k(/\bimplicit\b/, 8)] },
  { lang: "clojure", strong: [s(/\(defn\s+/, 20), s(/\(ns\s+[\w.]+/, 18), s(/#\(/, 8)], weak: [k(/\(let\s*\[/, 10), k(/\(def\s+/, 8), k(/:\w+\s/, 2)] },
  {
    lang: "lua",
    /*
     * Half the Lua anybody pastes is Neovim configuration, and a plugin spec
     * contains none of the keywords this used to look for. A lazy.nvim block
     * is a table literal — no `local`, no `then`, no `end` — so it scored on
     * nothing and came back as SCSS, which is what a page of braces and
     * quoted strings looks like to a rule set that has run out of ideas.
     *
     * These are the marks that cannot be anything else: the `vim` API, a
     * `<leader>` mapping, a `<cmd>…<cr>` right-hand side, and a plugin named
     * `author/thing.nvim`.
     */
    strong: [
      s(/\bvim\.(keymap|opt|api|fn|cmd|g|b|wo|bo|loop|lsp|diagnostic|schedule|notify)\b/, 24),
      s(/<leader>/, 18),
      s(/<cmd>[\s\S]{0,80}?<cr>/i, 20),
      s(/["'][\w.-]+\/[\w.-]*\.nvim["']/, 20),
      s(/\blocal\s+function\s+/, 16),
      s(/^\s*--\[\[/m, 14),
      s(/\blocal\s+\w+\s*=/, 8),
      s(/\brequire\(["'][\w.]+["']\)\s*$/m, 6),
    ],
    weak: [
      k(/\belseif\b/, 8),
      k(/\b(ipairs|pairs|setmetatable|tostring|tonumber)\s*\(/, 8),
      k(/\bdependencies\s*=\s*\{/, 8),
      k(/\bthen\b/, 6),
      k(/\b(desc|opts|config|keys|event|cmd)\s*=\s*[{"']/, 6),
      k(/^\s*\w+\s*=\s*\{/m, 4),
      k(/\bnil\b/, 3),
      k(/\.\.\s/, 3),
      k(/^\s*--[^[-]/m, 3),
      k(/\bend\b/, 2),
    ],
  },
  { lang: "zig", strong: [s(/\bconst\s+std\s*=\s*@import\("std"\)/, 25), s(/\bpub\s+fn\s+\w+\s*\(/, 12), s(/\btry\s+\w/, 6)], weak: [k(/\ballocator\b/, 5), k(/!void\b/, 10), k(/\bcomptime\b/, 12)] },
  { lang: "dart", strong: [s(/\bWidget\s+build\s*\(\s*BuildContext/, 25), s(/\bimport\s+'package:/, 18)], weak: [k(/\bfinal\s+\w+\s*=/, 4), k(/\b@override\b/, 6), k(/\bVoid[Cc]allback\b/, 6), k(/\basync\s*\{/, 2)] },
  { lang: "solidity", strong: [s(/\bpragma\s+solidity\b/, 25), s(/\bcontract\s+\w+(\s+is\s+[\w,\s]+)?\s*\{/, 20)], weak: [k(/\bmsg\.sender\b/, 12), k(/\bfunction\s+\w+\s*\([^)]*\)\s+(public|external|internal|private)/, 12), k(/\buint256\b/, 8), k(/\bmapping\s*\(/, 10)] },
  { lang: "sql", strong: [s(/\bSELECT\b[\s\S]*\bFROM\b/i, 16), s(/\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(TABLE|INDEX|VIEW)|ALTER\s+TABLE)\b/i, 16)], weak: [k(/\b(WHERE|GROUP\s+BY|ORDER\s+BY|HAVING|JOIN|LEFT\s+JOIN|INNER\s+JOIN|ON)\b/i, 4), k(/\bWITH\s+\w+\s+AS\s*\(/i, 8)] },
  { lang: "graphql", strong: [s(/^\s*(query|mutation|subscription)\s+\w+/m, 16), s(/^\s*type\s+\w+\s*(implements\s+\w+\s*)?\{/m, 10), s(/^\s*fragment\s+\w+\s+on\s+\w+/m, 18)], weak: [k(/\w+\s*:\s*\[?\w+!?\]?!?\s*$/m, 3), k(/^\s*schema\s*\{/m, 10)], veto: [/[;=]\s*$/m, /\bfunction\b/] },
  { lang: "yaml", strong: [s(/^---\s*$/m, 10), s(/^\s*-\s+\w+:\s/m, 8)], weak: [k(/^[\w-]+:\s*$/m, 5), k(/^[\w-]+:\s+\S+$/m, 4), k(/^\s{2,}[\w-]+:/m, 4)], veto: [/[{};]\s*$/m, /^\s*(function|const|def|class|import\s+\w+\s+from)\b/m, /=>/] },
  { lang: "toml", strong: [s(/^\s*\[[\w.-]+\]\s*$/m, 12), s(/^\s*\[\[[\w.-]+\]\]\s*$/m, 18)], weak: [k(/^[\w-]+\s*=\s*["\d[]/m, 6)], veto: [/^\s*(function|def|class)\b/m, /;\s*$/m] },
  { lang: "ini", weak: [k(/^\s*\[[\w .-]+\]\s*$/m, 6), k(/^[\w.-]+\s*=\s*\S+$/m, 4), k(/^\s*[;#]/m, 2)] },
  { lang: "css", strong: [s(/^[^{}]*\{[^{}]*:\s*[^;{}]+;/m, 10), s(/@(media|keyframes|supports|import|font-face|layer)\b/, 12)], weak: [k(/--[\w-]+\s*:/, 6), k(/\b\d+(px|rem|em|vh|vw|%)\b/, 4), k(/#[0-9a-f]{3,8}\b/i, 3), k(/\.[\w-]+\s*\{/, 5), k(/:\s*(flex|grid|block|none|absolute|relative)\s*;/, 6)], veto: [/^\s*(function|const|def|import\s+\w+\s+from)\b/m, /=>/] },
  { lang: "scss", strong: [s(/^\s*\$[\w-]+\s*:/m, 14), s(/@(mixin|include|extend|use|forward)\b/, 16)], weak: [k(/&(:|\.|__|--)/, 10), k(/\{[^}]*\{/, 4)] },
  { lang: "html", strong: [s(/<!DOCTYPE\s+html>/i, 25), s(/<html[\s>]/i, 20), s(/<(div|section|main|header|nav|body|head|span|p|a|ul|li|table)\b[^>]*>/i, 8)], weak: [k(/<\/\w+>/, 4), k(/\b(class|id|href|src)=["']/, 4)], veto: [/^\s*(const|let|function|def|import\s+\w+\s+from)\b/m] },
  { lang: "vue", strong: [s(/<template>/, 20), s(/<script\s+setup/, 25)], weak: [k(/\bv-(if|for|model|bind|on)\b/, 10), k(/@click=/, 6), k(/:\w+="/, 3)] },
  { lang: "svelte", strong: [s(/\$:\s*\w/, 20), s(/\$state\(/, 18), s(/\bon:click\b/, 20)], weak: [k(/\{#(if|each|await)\b/, 16), k(/\bexport\s+let\b/, 10)] },
  { lang: "markdown", strong: [s(/^#{1,6}\s+\S/m, 10), s(/^```/m, 10)], weak: [k(/^\s*[-*+]\s+\S/m, 3), k(/\[[^\]]+\]\([^)]+\)/, 6), k(/^>\s/m, 4), k(/\*\*[^*]+\*\*/, 4), k(/^\|.*\|\s*$/m, 5)] },
  {
    lang: "shellscript",
    strong: [
      s(/^#!.*\b(ba|z|k)?sh\b/m, 25),
      // `export` at the start of a line used to score here, which meant every
      // `export function`, `export const` and `export default` in the world's
      // most-pasted language was scoring for shell. A shell export assigns an
      // environment variable, so that is what this matches now.
      s(/^\s*export\s+[A-Za-z_][A-Za-z0-9_]*=/m, 8),
      s(/^\s*source\s+\S/m, 6),
    ], weak: [k(/\$\{?\w+\}?/, 3), k(/\b(echo|cd|mkdir|rm|cp|mv|grep|sed|awk|curl|docker|git|npm|npx|kubectl)\b/, 4), k(/\|\s*(grep|awk|sed|xargs|jq|head|tail|wc)\b/, 8), k(/\bfi\b/, 6), k(/^\s*if\s+\[\[?/m, 10), k(/&&\s*\\?$/m, 4), k(/^\s*\$\s/m, 6)] },
  { lang: "powershell", strong: [s(/\$\w+\s*=\s*(Get|Set|New|Remove)-\w+/, 20), s(/\b(Get|Set|New|Remove|Write)-\w+\b/, 12)], weak: [k(/\$PSScriptRoot/, 14), k(/-ErrorAction\b/, 12), k(/\|\s*Where-Object\b/, 14)] },
  { lang: "docker", strong: [s(/^\s*FROM\s+\S+/m, 20), s(/^\s*(RUN|CMD|ENTRYPOINT|COPY|ADD|WORKDIR|EXPOSE|ENV|ARG|VOLUME|LABEL)\s+/m, 10)] },
  { lang: "terraform", strong: [s(/^\s*resource\s+"[\w-]+"\s+"[\w-]+"\s*\{/m, 25), s(/^\s*(provider|variable|module|output|data|terraform)\s+("[\w-]+"\s*)*\{/m, 14)], weak: [k(/\bvar\.\w+/, 10), k(/\$\{\w+\./, 6)] },
  { lang: "nix", strong: [s(/\bwith\s+pkgs;/, 25), s(/^\s*\{\s*(pkgs|lib|config)[\s,}]/m, 18), s(/\bmkDerivation\b/, 20)], weak: [k(/\brec\s*\{/, 12), k(/\bin\s*$/m, 4), k(/\blet\b/, 2)] },
  { lang: "r", strong: [s(/<-\s*(function|c\(|\d|")/, 20), s(/\blibrary\(\w+\)/, 16)], weak: [k(/%>%/, 14), k(/\bdata\.frame\b/, 12), k(/\bTRUE\b|\bFALSE\b/, 4)] },
  { lang: "perl", strong: [s(/^\s*use\s+strict;/m, 25), s(/\bmy\s+[$@%]\w+/, 16), s(/^#!.*perl/m, 25)], weak: [k(/=~\s*[ms]?\//, 12), k(/\bsub\s+\w+\s*\{/, 8), k(/[$@%]\w+/, 2)] },
  { lang: "diff", strong: [s(/^(diff --git|index [0-9a-f]+\.\.|@@ -\d)/m, 25), s(/^[+-]{3}\s/m, 14)], weak: [k(/^\+(?!\+\+)/m, 3), k(/^-(?!--)/m, 3)] },
  { lang: "prisma", strong: [s(/^\s*model\s+\w+\s*\{/m, 22), s(/\bgenerator\s+client\s*\{/, 25), s(/@relation\(/, 20)], weak: [k(/@(id|unique|default)\b/, 10), k(/\bString\s+@/, 8)] },
  { lang: "proto", strong: [s(/^\s*syntax\s*=\s*"proto[23]"/m, 25), s(/^\s*message\s+\w+\s*\{/m, 16), s(/^\s*service\s+\w+\s*\{/m, 16)], weak: [k(/^\s*(repeated|optional|required)\s+\w+\s+\w+\s*=\s*\d+;/m, 14), k(/\brpc\s+\w+\s*\(/, 16)] },
  { lang: "mermaid", strong: [s(/^\s*(graph|flowchart)\s+(TD|LR|TB|RL|BT)\b/m, 25), s(/^\s*(sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|journey|pie)\b/m, 25)], weak: [k(/-->/, 8), k(/\|\w+\|/, 4)] },
  { lang: "nginx", strong: [s(/^\s*server\s*\{/m, 16), s(/^\s*location\s+[~^=/]/m, 20), s(/\bproxy_pass\b/, 22)], weak: [k(/\blisten\s+\d+/, 10), k(/\bserver_name\b/, 12)] },
];

export type Detection = {
  lang: string;
  /** 0 to 1. Below 0.4 the editor shows the guess as provisional. */
  confidence: number;
  /** Runners-up, best first, for the "not this?" affordance. */
  alternatives: string[];
};

/** Count non-overlapping matches, capped so one repeated token cannot dominate. */
function hits(re: RegExp, text: string): number {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const g = new RegExp(re.source, flags);
  let n = 0;
  while (g.exec(text) !== null) {
    n += 1;
    if (n >= 4) break;
    if (g.lastIndex === 0) break;
  }
  return n;
}

export function detectLanguage(raw: string): Detection {
  const code = raw.slice(0, 20_000);
  const trimmed = code.trim();

  if (trimmed.length < 3) return { lang: "text", confidence: 0, alternatives: [] };

  // A fenced block or a shebang tells us outright.
  const fence = trimmed.match(/^```([\w+#-]+)/);
  if (fence) {
    return { lang: fence[1].toLowerCase(), confidence: 1, alternatives: [] };
  }

  const scores: { lang: string; score: number }[] = [];

  for (const c of CANDIDATES) {
    if (c.veto?.some((re) => re.test(code))) continue;

    let score = 0;
    for (const rule of c.strong ?? []) {
      const n = hits(rule.re, code);
      if (n > 0) score += rule.w + (n - 1) * rule.w * 0.35;
    }
    for (const rule of c.weak ?? []) {
      const n = hits(rule.re, code);
      if (n > 0) score += rule.w + (n - 1) * rule.w * 0.3;
    }
    if (score > 0) scores.push({ lang: c.lang, score });
  }

  if (scores.length === 0) return { lang: "text", confidence: 0, alternatives: [] };

  scores.sort((a, b) => b.score - a.score);
  const [best, runnerUp] = scores;

  // Confidence blends absolute evidence with how far clear of second place it is.
  const evidence = Math.min(1, best.score / 30);
  const margin = runnerUp ? Math.min(1, (best.score - runnerUp.score) / Math.max(best.score, 1) + 0.25) : 1;
  const confidence = Math.round(evidence * margin * 100) / 100;

  return {
    lang: best.lang,
    confidence,
    alternatives: scores.slice(1, 4).map((x) => x.lang),
  };
}
