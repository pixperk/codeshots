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
  /*
   * A pane holding a picture is highlighted as a single space.
   *
   * Its code is not drawn, so colouring it would be work thrown away — but it
   * still has to go through the highlighter, because the palette every other
   * part of the picture is drawn from comes back with it, and a composition
   * that is nothing but screenshots still has a window, chrome and a canvas
   * that need colours.
   */
  const results = await Promise.all(
    snippet.panes.map((pane) => highlight(pane.shot ? " " : pane.code || " ", pane.lang, snippet.theme)),
  );

  const paneLines: PaneLines[] = snippet.panes.map((pane, i) => ({
    pane,
    lines: buildLines(withTrailingLines(results[i].lines, pane.code), pane, snippet),
  }));

  // Every pane shares one theme, so the first result's palette is the palette.
  return { snippet, paneLines, palette: results[0].palette };
}

/**
 * The lines Shiki returns, plus the empty ones at the end that it drops.
 *
 * `codeToTokens("a\n")` gives one line, not two: a tokeniser treats the final
 * newline as a terminator rather than as the start of another line. That is
 * the conventional reading and it made the editor feel broken.
 *
 * The code box is a textarea laid over the picture, and a textarea counts the
 * other way — `"a\n"` has two lines, and the caret can sit on the second. So
 * pressing Enter at the end of a file put the caret on a line the picture did
 * not have, which is to say *below* the drawn window, hanging half out of its
 * bottom edge until the next character arrived and the two agreed again.
 *
 * Padding to the textarea's own count is what makes a new line appear the
 * instant it is made, which is what every editor does and what the box has
 * always implied it would do.
 */
function withTrailingLines<T>(tokenLines: T[][], code: string): T[][] {
  const want = code.split("\n").length;
  if (tokenLines.length >= want) return tokenLines;
  return [...tokenLines, ...Array.from({ length: want - tokenLines.length }, () => [] as T[])];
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
