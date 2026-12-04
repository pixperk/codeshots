# Contributing to Codeshots

Issues and pull requests are welcome.

## Getting it running

```bash
npm install
npm run dev     # http://localhost:3000
```

Everything runs in the browser. There is no server, no database and no account
system to stand up: a shared link carries the whole composition inside itself,
and a pasted screenshot never leaves the tab it was pasted into. If you find
yourself adding a fetch to a backend, something has gone wrong.

## Before you open a pull request

```bash
npm run typecheck
npm run lint
npm run build
npm run sweep && npm run smoke && npm run detectbench
npm run sitemapcheck && npm run workercheck
```

Then serve the build on port 4500 and run the browser suites against it:

```bash
npx tsx scripts/serve-out.mts &   # PORT=4500
npm run audit && npm run drive && npm run editorcheck
npm run shotcheck && npm run listbox && npm run cross
npm run vitals
```

CI runs all of this on every push and will not deploy if any of it fails.

`drive`, `editorcheck` and `shotcheck` are the three that matter most. Claims
about an interface are worth nothing until something has used it.

## What helps most

- A language whose detection is wrong. Add it to `scripts/detectbench.mts` with
  the answer you expect. A failing fixture is a complete bug report.
- An editor drawn wrong. Screenshots of the real thing beside ours are worth
  more than a description.
- A formatter for a language that has none here yet, if it compiles to
  WebAssembly and runs in a tab.
- Anything about screenshots. That half is newer and has seen far less use than
  the code half.

## Before changing the renderer

**Positions are arithmetic, not measurement.** Every mono face shipped here is
true monospace with an advance width measured off the font file, so a glyph's
position is a multiplication rather than a browser measurement. That is what
lets one function produce the studio preview, the PNG, the embed and the share
card from the same numbers. If you add a glyph, give it an advance width rather
than asking the browser how wide it is, or the PNG and the preview will quietly
disagree. `npm run sweep` is what catches that.

**One geometry, however many things draw it.** A mark on a screenshot is drawn
by the studio and by the exporter, and both call the same function in
`src/lib/annotate.ts` rather than each working the shape out for themselves.
Two drawings of one thing drift, and the cost of drift is somebody placing an
arrow against a preview that lied to them.

**A destructive edit has to be destructive.** A crop expressed as a viewBox
leaves the whole original inside the exported SVG, and a black rectangle drawn
over a secret leaves the secret in the file. Both are in `src/lib/crop.ts` and
`src/lib/annotate.ts`, and both re-encode the raster. If you touch either, keep
the assertion in `scripts/shotcheck.mts` that proves the pixels are gone.

## Tests

Every check in the list above exists because something shipped broken. When you
fix a bug, add the assertion that would have caught it; when you add a feature,
add the one that proves it does what it claims. A test that passes before your
change is not testing your change.

## Comments

Comments explain **why**, not what. If a line looks odd and the reason is not
obvious, the reason belongs next to it. Several of the comments in this
codebase are the only record of a bug that took a long time to find, and
deleting one of those costs more than it saves.

## Licence

By contributing you agree that your contributions are licensed under the
[Apache License 2.0](LICENSE), the same as the rest of the project.
