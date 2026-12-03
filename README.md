<div align="center">

# Codeshots

**Paste a snippet. Get a picture of it that looks like your editor.**
**Paste a screenshot instead and it dresses that up too.**

Codeshots runs the formatter that language's own community uses, colours the
code with the engine inside VS Code, draws a real editor around it, and exports
a vector.

[**Open the studio**](https://codeshots.app/studio) &nbsp;·&nbsp;
[codeshots.app](https://codeshots.app)

</div>

<br>

![A TypeScript retry function in a VS Code window, on a generated canvas](docs/hero.png)

<br>

Everything happens in your browser. Pasted code never reaches a server, and a
shared link carries the whole composition inside itself rather than pointing at
a row in somebody's database.

```bash
npm install
npm run dev     # http://localhost:3000
```

<br>

## What makes it different

### It formats before it draws

Thirteen real formatters, compiled to WebAssembly and run in the tab: Prettier,
Ruff, gofmt, clang-format, StyLua, zig fmt, Taplo, dart format, rustfmt,
sql-formatter and the rest. Not a reindenting heuristic. The actual tool.

A language with no formatter that can parse it is marked *highlight only* and
left exactly as you pasted it, because reformatting by guesswork puts something
wrong in front of an audience.

### It reads the whole theme, not just the token colours

A VS Code theme carries sidebar, tab strip, gutter and status bar colours too.
All 65 of them are read in full, and the minimap is drawn from your real tokens
rather than faked with grey bars.

![Neovim with relative line numbers, tildes past the buffer and a powerline statusline](docs/editors.png)

### Six editors, and they differ where editors actually differ

Each one was checked against its own interface rather than drawn from memory.
VS Code has an activity rail and an EXPLORER panel. JetBrains has a navigation
bar and a `Project` panel showing `name ~/path`. Xcode has no rail, a navigator
icon row and a jump bar instead of tabs. Zed has a path line under plain text
tabs. Sublime has a FOLDERS header, no file icons, and a minimap it never hides.
Neovim has relative line numbers with the absolute one on the cursor line,
tildes past the end of the buffer, and a powerline statusline with the mode in
it.

### Devices, drawn from real proportions

<table>
<tr>
<td width="45%"><img src="docs/phone.png" alt="SwiftUI code on a phone screen, reflected in a glossy floor"></td>
<td width="55%">

A laptop, three desktop displays and two handsets, with proportions taken from
devices.css and from the manufacturers' own published dimensions. The stands
are drawn as two planes so they read as objects rather than as stickers, and a
device standing on a floor meets its own reflection at its bottom edge.

None of them carries a logo, a model name or a maker's mark. What makes
something read as a phone is the proportion.

</td>
</tr>
</table>

![Go and SQL side by side on an ultrawide monitor](docs/monitor.png)

### Mark the line you are talking about

Click the gutter to focus a line, or mark one added, removed or warned. Focus
dims everything else, which is the difference between a picture of some code
and a picture of the point you are making.

<table>
<tr>
<td width="50%"><img src="docs/marks.png" alt="A snippet with one line focused and a diff marked around it"></td>
<td width="50%"><img src="docs/terminal.png" alt="A terminal pane showing a deploy"></td>
</tr>
</table>

Panes can be terminals too, with no gutter and no minimap, so a command and its
output do not pretend to be a source file.

### It works on screenshots too

![The Codeshots landing page, pasted in as a screenshot and dressed in a browser frame](docs/screenshot.png)

Paste or drop any image and it becomes the subject. Every canvas, padding,
corner radius, shadow, lean, reflection and device shell works on it, because
none of them ever asked what was inside the window.

Code chrome stands down when it does. A tab strip over somebody's dashboard, a
gutter down the side of a photograph, a status bar reading `Ln 1, Col 1` under
a picture of Figma: each of those is the tool claiming something about the
image that is not true. What a screenshot keeps is the window, the traffic
lights and the address bar, because a web page in a browser frame is the most
common thing anybody wants from this.

Edit image opens the picture on its own, away from the stage and the shell,
because a crop judged through a lean and a reflection is a crop judged through
three things that are not the image. Crop, trim the border, stretch, turn and
mirror are all dragged rather than typed, and every one of them rewrites the
raster: what you cut is gone from the file rather than hidden behind a viewBox.

The device is drawn over the picture while you work, translucent, with the
screen marked, and so is the pane beside it. That is the only way to answer the
question anybody actually has, which is how much of this fits.

![A screenshot on a desktop display, with a box, an arrow and a label on it](docs/marked.png)

Mark it up with boxes, arrows and labels. They are vector and stay vector, so
they are crisp at any size and still movable afterwards. The arrow bows, and
its head is angled to the curve rather than to the straight line between the
ends, which is the difference between an arrow and a triangle stuck on a line.

Redaction is the one thing that is not vector, deliberately. It re-encodes the
picture with those pixels destroyed, because a black rectangle drawn over an
image leaves the image underneath it in the file, and that is a covering rather
than a redaction. Solid fill rather than a blur, since a pixelated screenshot
of monospaced text has been brute-forced back more than once.

![A deploy script beside a picture of what it printed, in one editor window](docs/mixed.png)

A pane can hold a picture instead of code, which is how a screenshot sits
beside the code it is about. The picture is sized to the code it stands next
to, not the other way round: a 1400 point screenshot next to a 600 point pane
made a 2800 point window, and everything then scaled down to fit it.

The image is read in your tab and never uploaded, which has one honest
consequence: a composition holding a screenshot cannot be shared by link, since
the whole picture would have to fit in the URL. The tool says so when you copy
one rather than quietly dropping it.

So it goes out as a file instead. **Save project** writes the whole
composition, pictures included, and **Open project** reads it back. The draft
your browser keeps holds them too, so closing the tab no longer loses the
screenshot you pasted into it.

### Vector out, text in

The picture is SVG from the first pixel, so there is no screenshot step. It
stays sharp at any size, opens in Figma as editable type, and the preview you
are looking at is the file you download. The embed is the same picture, still
selectable, still searchable, still read correctly by a screen reader.

<br>

## How it is put together

```
src/lib/
  languages.ts     242 Shiki grammars with our own metadata layered on
  detect.ts        scored rules that name a language from a pasted snippet
  format.ts        formatter dispatch: Prettier, plus wasm builds of the rest
  highlight.ts     one long-lived Shiki instance, grammars loaded on demand
  themes.ts        65 themes, chrome palette extraction, custom themes
  editors.ts       what chrome each editor actually has
  frames.ts        device geometry, ported from devices.css
  backgrounds.ts   42 generated canvases: ribbons, horizons, meshes, grain
  shot.ts          a pasted or dropped image, read in the tab
  crop.ts          crop, trim, stretch, turn and mirror, baked into the raster
  annotate.ts      marks, drawn once and rendered by both the studio and export
  drafts.ts        the draft, and a composition written to a file
  stars.ts         the repository's star count, read once at build
  canonical-host.ts  one hostname, as a pure function the Worker calls
  render/
    layout.ts      where everything goes, as arithmetic
    svg.ts         the one renderer
    compose.ts     snippet to render input
    export.ts      SVG to PNG, JPEG, WebP, clipboard, download, share sheet
  state.ts         the whole composition, deflated into a URL
worker.ts          /px, and one hostname. Everything else is a static asset.
```

The renderer is the thing to understand. Every mono face shipped here is true
monospace with an advance width measured off the font file, so a glyph's
position is a multiplication rather than a browser measurement. That is what
lets one function produce the studio preview, the PNG, the embed and the share
card from the same numbers. There is no second code path to drift out of
agreement with the first, and no html-to-canvas step to lose a webfont or a
shadow in.

### Scripts

| | |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | static export to `out/` |
| `npm run typecheck` | the app and the Worker, as separate projects |
| `npm run icons` | regenerate `src/lib/generated/icons.ts` from Devicon |
| `npm run readmeshots` | regenerate the pictures in this file, from `out/` |
| `npm run visitors` | new against returning, read from Analytics Engine |

### Checks

Every one of these runs in CI, and every one of them exists because something
shipped broken.

| | |
|---|---|
| `npm run sweep` | 263 permutations, each measured to sit inside its frame |
| `npm run smoke` | the renderer, headless, writing sample SVGs |
| `npm run audit` | 34 assertions over the built studio |
| `npm run drive` | types, formats, pastes, clicks the gutter, saves a file |
| `npm run editorcheck` | typing behaves like an editor, character by character |
| `npm run shotcheck` | a pasted image goes through the pipeline, and edits bake |
| `npm run listbox` | pickers stay on screen, including at 390px |
| `npm run cross` | Chromium, Firefox and WebKit agree |
| `npm run detectbench` | 33 snippets, is the language right and confident enough |
| `npm run sitemapcheck` | every sitemap URL resolves, no robots rule lies |
| `npm run workercheck` | www goes to the apex, nothing else moves |

`drive` and `editorcheck` are the two that matter most. Claims about an
interface are worth nothing until something has used it.

<br>

## Contributing

Issues and pull requests are welcome.

**Before you open a pull request**

```bash
npm run typecheck
npm run build
npm run sweep && npm run detectbench
npm run sitemapcheck && npm run workercheck
```

Then serve the build on port 4500 and run the browser suites against it:

```bash
npx tsx scripts/serve-out.mts &   # PORT=4500
npm run audit && npm run drive && npm run editorcheck
npm run listbox && npm run cross
```

CI runs all of this on every push and will not deploy if any of it fails.

**What helps most**

- A language whose detection is wrong. Add it to `scripts/detectbench.mts`
  with the answer you expect. A failing fixture is a complete bug report.
- An editor drawn wrong. Screenshots of the real thing beside ours are worth
  more than a description.
- A formatter for a language that has none here yet, if it compiles to
  WebAssembly and runs in a tab.
- Anything about screenshots. That half is new and has seen far less use than
  the code half.

**What to know before changing the renderer**

Positions are arithmetic, not measurement. If you add a glyph, give it an
advance width rather than asking the browser how wide it is, or the PNG and the
preview will quietly disagree. `npm run sweep` is what catches that.

**Comments** explain why, not what. If a line looks odd and the reason is not
obvious, the reason belongs next to it. Several of the comments in this
codebase are the only record of a bug that took a long time to find.

<br>

## Credits

- **Shiki** (MIT) for grammars and themes, the engine inside VS Code.
- **Devicon** (MIT, 2015 konpa) for the language and tool marks. The marks
  remain their owners' and identify a file type, the way an editor does.
- **Simple Icons** (CC0) for the X and GitHub marks in the footer.
- **devices.css** (MIT, 2017 Yan Zhu) for device geometry: bezel ratios, corner
  radii, the dynamic island, where the side buttons sit, how far a laptop base
  overhangs its lid. The shapes are redrawn as SVG.
- Fonts are OFL: JetBrains Mono, Geist Mono, Commit Mono, IBM Plex Mono, Fira
  Code, Source Code Pro, Azeret Mono, Space Mono, Instrument Sans and
  Instrument Serif.
- Backgrounds are generated, never bundled. Apple's wallpapers are copyrighted
  and cannot be redistributed, so the macOS-style set is drawn from scratch in
  the same spirit. Anyone who wants the real file can upload it, and it is read
  in the tab and never leaves the browser.

<br>

## Known gaps

- Prettier's Java and XML plugins are large. They load only when somebody
  formats those languages, so the first format of one is slow.
- A composition with an uploaded background cannot be shared by link, because
  the image would blow past what any client will carry in a URL.
- Lean is an affine transform, not a true perspective one, because SVG has no
  projective transform. It reads correctly at the angles offered, which is why
  the steeper ones are not offered.
- Marks cannot be resized once drawn, only moved and removed. Redrawing one is
  quick; a handle on each corner is not built yet.

<br>

## Licence

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for redistributed material.

<br>

<div align="center">

Made by [@pixperk](https://x.com/pixperk) &nbsp;·&nbsp;
[pixperk.tech](https://pixperk.tech) &nbsp;·&nbsp;
[Buy me a coffee](https://www.buymeacoffee.com/pixperk)

<sub>Every picture in this file was made by Codeshots, including the ones with
Codeshots in them. `npm run readmeshots`.</sub>

</div>
