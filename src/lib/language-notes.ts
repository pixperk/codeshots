/**
 * What is actually true about each language in this tool.
 *
 * Written rather than generated. The obvious way to fill twenty-four pages is
 * one paragraph with the name swapped in, and search engines have been able to
 * recognise that for years — more to the point, so can anybody who lands on
 * two of them. Every note here says something that is only true of its own
 * language: which formatter runs and how that formatter behaves, or, where
 * there is none, the specific reason.
 *
 * They are also checked. `npm run sitemapcheck` asserts every page has one and
 * that no two are the same.
 */
export const LANGUAGE_NOTES: Record<string, string> = {
  typescript:
    "Prettier runs over your TypeScript before anything is drawn, with its TypeScript parser rather than the Babel one, so type annotations, generics and decorators survive the round trip. It is the same Prettier your editor runs, compiled to WebAssembly and executed in this tab.",
  javascript:
    "Prettier reprints your JavaScript with the Babel parser, which is the one that accepts proposals and JSX as well as the current standard. Semicolons, quote style and line width all follow Prettier's defaults, so the result looks like code from any repository that uses it.",
  tsx: "Prettier's TypeScript parser handles TSX, which means the JSX is printed by the same rules your editor applies: attributes break one per line once they stop fitting, and the closing bracket lands where Prettier puts it rather than where the paste happened to leave it.",
  python:
    "Ruff formats your Python. It is a reimplementation of Black's style in Rust, so the output matches what Black would produce, and because it is compiled to WebAssembly it finishes before you have let go of the button. Quote style follows your choice of single or double.",
  go: "gofmt runs, and gofmt has no options. That is the point of it: tabs for indentation, struct fields aligned into columns, imports grouped. Every Go snippet formatted here comes out the way every Go snippet everywhere else comes out, which is why Go code is so recognisable on sight.",
  rust: "rustfmt runs over your Rust, the real binary compiled to WebAssembly rather than an approximation of its style. It is the one formatter here that is genuinely asynchronous, because it is large enough that loading it is worth doing only when somebody actually asks for it.",
  java: "Prettier's Java plugin reprints your Java. It is a big plugin, so it is fetched the first time you format Java and not before, which makes that first format slower than the rest. After that it is instant and it stays in memory for the session.",
  csharp:
    "clang-format handles C#, told which dialect it is looking at by the file name rather than by guessing. Brace placement, member spacing and line breaking follow its C# rules, which are close to the conventions most C# codebases already use.",
  ruby: "No formatter runs on Ruby here, and the reason is specific: every serious Ruby formatter needs a Ruby runtime to parse with, and there is no Ruby in a browser tab. So your Ruby is coloured and set exactly as you pasted it, with nothing rewritten and nothing silently reindented.",
  php: "Prettier's PHP plugin reprints your PHP, including the parts outside the tags. Like the Java plugin it is large, so it loads on first use rather than on page load, and the first format of a PHP snippet is the slow one.",
  swift:
    "No formatter runs on Swift here. swift-format is written in Swift and needs the Swift toolchain, which does not compile to something a browser can run, so the code is left exactly as pasted. Detection still knows Swift: not just SwiftUI, but structs, classes, `guard let` and the underscore that suppresses a parameter label.",
  kotlin:
    "No formatter runs on Kotlin here. ktfmt and ktlint both run on the JVM, and a JVM is not something a browser tab has, so Kotlin is coloured and set as pasted rather than rewritten. The grammar is the full Kotlin one from VS Code, so string templates and annotations are coloured properly.",
  cpp: "clang-format handles C++, the same binary the LLVM project ships, compiled to WebAssembly. Pointer alignment, template breaking and include ordering all follow its rules, and it is told the snippet is C++ by the file name so it does not have to infer the dialect.",
  c: "clang-format handles C. It is the real clang-format rather than a reimplementation, so what it does to your braces and your pointer stars is what it would do in your own repository with no configuration file present.",
  sql: "sql-formatter reprints your SQL with keywords in upper case and clauses on their own lines. It is dialect-aware enough for the common cases and deliberately not a parser, so an unfamiliar vendor extension is left alone rather than mangled.",
  html: "Prettier reprints your HTML, which mostly means deciding where to break attributes and how to indent nested elements without changing what the markup means. Whitespace-sensitive elements are left alone, because moving a space inside a `<pre>` changes the page.",
  css: "Prettier reprints your CSS: one declaration per line, consistent spacing around colons and braces, and your choice of quote style applied to urls and font names. Comments stay where you put them.",
  json: "Prettier reprints your JSON with consistent indentation and no trailing commas, because JSON does not have them. Key order is never touched, which matters more than it sounds for a file somebody is about to read as a diff.",
  yaml: "Prettier reprints your YAML, which is the format where formatting is the meaning: indentation decides the structure. It normalises spacing and quoting without changing a single value, so what you get back parses to exactly what you pasted.",
  shellscript:
    "No formatter runs on shell scripts here yet. shfmt exists as a WebAssembly build and is the obvious thing to add, so this one may change. For now your script is coloured by VS Code's own shell grammar and set exactly as pasted.",
  docker:
    "No formatter runs on Dockerfiles here. There is no widely agreed Dockerfile style to apply, and the few tools that exist disagree with each other, so the file is coloured and set as written rather than reshaped to one opinion.",
  elixir:
    "No formatter runs on Elixir here. `mix format` is excellent and it runs on the BEAM, which is not available in a browser tab, so your Elixir is coloured and set exactly as pasted. The pipe operator and module attributes are coloured by the real Elixir grammar.",
  terraform:
    "No formatter runs on Terraform here yet. `terraform fmt` is part of the Terraform binary, and a WebAssembly build of the HCL formatter is the thing that would make this work, so it may arrive. For now your configuration is coloured and left as written.",
  graphql:
    "Prettier reprints your GraphQL, which means consistent field indentation and argument breaking across both schemas and queries. It is the same printer that runs on `.graphql` files in your editor.",
};
