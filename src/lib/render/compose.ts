import { highlight } from "../highlight";
import { type Snippet, forDevice } from "../snippet";
import { type PaneLines, buildLines } from "./layout";
import type { RenderInput } from "./svg";

/**
 * Turn a snippet into everything the renderer needs.
 *
 * One place highlights every pane and assembles the render input, so the
 * preview, the exporter, the embed and the share card all start from the same
 * work rather than each doing their own slightly different version of it.
 */
export async function compose(input: Snippet): Promise<RenderInput> {
  // The device decides what chrome is even possible before anything is
  // measured, so every consumer of this input agrees about it.
  const snippet = forDevice(input);
  const results = await Promise.all(
    snippet.panes.map((pane) => highlight(pane.code || " ", pane.lang, snippet.theme)),
  );

  const paneLines: PaneLines[] = snippet.panes.map((pane, i) => ({
    pane,
    lines: buildLines(results[i].lines, pane, snippet),
  }));

  // Every pane shares one theme, so the first result's palette is the palette.
  return { snippet, paneLines, palette: results[0].palette };
}

/** The token colours the composition uses most, for theme-derived canvases. */
export async function accentsOf(snippet: Snippet): Promise<string[]> {
  const first = snippet.panes[0];
  if (!first) return [];
  const { accents } = await highlight(first.code || " ", first.lang, snippet.theme);
  return accents;
}

/** A stable key for memoising a render: the inputs that change the picture. */
export function previewKey(snippet: Snippet): string {
  return JSON.stringify(snippet);
}
