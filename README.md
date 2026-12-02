# Codeshots

Paste a code snippet. Codeshots runs it through the formatter that language's
own community uses, colours it with the engine inside VS Code, draws a real
editor around it, and exports a vector.

Everything runs in the browser. Pasted code never reaches a server, and a shared
link carries the whole composition inside itself rather than pointing at a row
in a database.

```
npm install
npm run dev        # http://localhost:3000
```

## What it does that other code-image tools do not

- **Formats before it draws.** 12 real formatters compiled to WebAssembly —
  Prettier, Ruff, gofmt, clang-format, StyLua, zig fmt, Taplo, dart format,
  sql-formatter and the rest. A language with no formatter that parses it is
  marked *highlight only* and left exactly as pasted, because reindenting by
  guesswork puts something wrong in front of an audience.
- **Looks like a capture.** A VS Code theme carries sidebar, tab strip, gutter
  and status bar colours, not only token colours, and all of it is read. The
  minimap is drawn from the real tokens.
- **Six editors, not one, and they differ where editors actually differ.**
  Checked against each one's own UI, not drawn from memory. VS Code has an
  activity rail and an EXPLORER panel; JetBrains has a navigation bar, a
  `Project` panel with action icons and a root that shows `name ~/path`; Xcode
  has no rail, a navigator icon row across the top of its panel, a filter
  field at its foot and a jump bar instead of tabs; Zed has no rail and a path
  line under plain text tabs; Sublime has no rail, a FOLDERS header, no file
  icons and a minimap it always keeps; Neovim has relative line numbers with
  the absolute one on the cursor line, tildes past the buffer, a Neo-tree
  panel and a powerline statusline with the mode in it.
- **Multi-pane.** Up to four editor groups split across or down, each with its
  own code, language, tabs and caption.
- **A laptop, a browser, or neither.** The laptop shell is ported from
  devices.css so the proportions are real. Handset shells were tried and
  dropped: a phone body is mostly screen, so a short snippet floats in empty
  pixels and never reads as a photograph of anything.
- **Vector export.** The picture is SVG from the start, so there is no
  screenshot step: it scales to any size, opens in Figma as editable type, and
  the preview and the download are the same file.
- **An embed that is still text.** Same picture, but selectable, searchable and
  announced properly by a screen reader.

## How it is put together

```
src/lib/
  languages.ts   242 Shiki grammars with our own metadata layered on
  detect.ts      scored rules that name a language from a pasted snippet
  format.ts      formatter dispatch: Prettier, plus wasm builds of the rest
  highlight.ts   one long-lived Shiki instance, grammars loaded on demand
  themes.ts      curated themes, chrome palette extraction, custom themes
  editors.ts     what chrome each editor actually has
  frames.ts      device geometry, ported from devices.css
  backgrounds.ts generated canvases: ribbons, horizons, meshes, grain
  icons.ts       file-type marks
  generated/     icons.ts, produced by `npm run icons` from Devicon
  render/
    layout.ts    where everything goes, as arithmetic
    svg.ts       the one renderer
    compose.ts   snippet -> render input
    export.ts    SVG -> PNG/JPEG/WebP, clipboard, download
  state.ts       the whole composition, deflated into a URL
```

The renderer is the thing to understand. Every mono face shipped here is true
monospace with an advance width measured off the font file, so glyph positions
are a multiplication rather than a browser measurement. That is what lets one
function produce the editor preview, the PNG, the embed and the share card from
the same numbers — there is no second code path to drift out of agreement with
the first, and no html-to-canvas step to lose a webfont or a shadow in.

### Scripts

| | |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run icons` | regenerate `src/lib/generated/icons.ts` from Devicon |
| `npx tsx scripts/smoke.mts` | engine test; writes sample SVGs to `tmp/` |
| `npx tsx scripts/shoot.mts` | rasterise those SVGs so they can be looked at |
| `npx tsx scripts/drive.mts` | drive the studio in a real browser and assert |
| `npx tsx scripts/look.mts <path> <name> <w> <h>` | screenshot a page |
| `npx tsx scripts/scrollshots.mts <path> <name>` | screenshot at scroll positions |

`scripts/drive.mts` is the one that matters: it types on the snippet, formats
it, pastes Python over it, clicks the gutter, checks every control has an
accessible name, checks Escape-then-Tab escapes the editor, and downloads a
PNG. Claims about an interface are worth nothing until something has used it.

## Credits and licensing

- **Shiki** (MIT) for grammars and themes — the engine inside VS Code.
- **Devicon** (MIT, © 2015 konpa) for the language and tool marks. The marks
  themselves remain their owners' and are used only to identify a file type,
  the way an editor does.
- **devices.css** (MIT, © 2017 Yan Zhu) for device geometry: bezel ratios,
  corner radii, the dynamic island, where the side buttons sit, how far a
  laptop base overhangs its lid. The shapes are redrawn as SVG.
- Fonts are OFL: JetBrains Mono, Geist Mono, Commit Mono, IBM Plex Mono, Fira
  Code, Source Code Pro, Azeret Mono, Space Mono, Instrument Sans and
  Instrument Serif.
- Backgrounds are generated, not bundled. Apple's wallpapers are copyrighted
  and cannot be redistributed, so the macOS-style set is drawn from scratch in
  the same spirit. Anyone who wants the real file can upload it; it is read in
  the tab and never leaves the browser.

Device shells carry no logos, model names or manufacturer's marks.

## Known gaps

- No handset or tablet shells. They were built and removed, for the reason
  above. Bringing them back means solving how a short snippet fills a 19.5:9
  screen, not redrawing the body.
- Prettier's Java and XML plugins are large; they load only when somebody
  formats those languages, but the first format is slow.
- A composition with an uploaded background cannot be shared by link, because
  the image would blow past what any client will carry in a URL.
