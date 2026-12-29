import { type Pane, newPane } from "./snippet";

/**
 * Pouring one long snippet into several columns.
 *
 * A file is tall and a screen is wide, and nothing in between reconciles them:
 * four hundred lines drawn as one column is a picture about fifteen times
 * taller than it is wide, which is technically an export and practically
 * unpostable. Every platform shrinks it to fit a timeline, and at that size
 * the code is a grey texture.
 *
 * Columns are what print has always done with the same problem. The code runs
 * down the first column, continues at the top of the second, and the line
 * numbers carry on across the break — which is the detail that decides whether
 * this reads as one listing or as several unrelated snippets side by side.
 */

/** Panes are capped at four, so columns are too. */
const MAX_COLUMNS = 4;

/**
 * How many columns would bring a picture back to a sensible shape.
 *
 * Splitting into `n` divides the height by `n` and multiplies the width by it,
 * so the aspect ratio improves by `n` squared and the arithmetic is a square
 * root rather than a division. Three columns fix a ratio of nine, which is
 * what four hundred lines of code comes to.
 *
 * `want` is the shape being aimed at, a little wider than square, because that
 * is the shape of the things these pictures get posted into.
 */
export function suggestedColumns(width: number, height: number, want = 1.6): number {
  if (width <= 0 || height <= 0) return 1;
  const ratio = height / width;
  if (ratio <= want * 2) return 1;
  return Math.max(2, Math.min(MAX_COLUMNS, Math.round(Math.sqrt(ratio / want))));
}

/**
 * One pane's code, dealt into `count` panes.
 *
 * The split is by line and in order, so column two starts where column one
 * stopped. Everything else about the pane is carried over: its language, its
 * tab name, its wrap column, the editor it is drawn as.
 *
 * Two things are deliberately not carried over. Ghost tabs would be repeated
 * on every column, which reads as four files open rather than one file in four
 * pieces. And line marks are dropped: they are keyed by position within a
 * pane, so a mark on line 300 would land on line 300 of a column that only has
 * a hundred, and a mark that silently moves is worse than one that goes.
 */
export function intoColumns(pane: Pane, count: number): Pane[] {
  const columns = Math.max(2, Math.min(MAX_COLUMNS, Math.round(count)));
  const lines = pane.code.split("\n");
  if (lines.length < columns) return [pane];

  /*
   * The taller columns come first.
   *
   * Thirteen lines in four columns is 4, 3, 3, 3 rather than 3, 3, 3, 4: a
   * ragged *last* column is what a reader expects, because that is what
   * running out of text looks like. A ragged first one looks like a mistake.
   */
  const per = Math.ceil(lines.length / columns);
  const out: Pane[] = [];
  let taken = 0;

  for (let i = 0; i < columns && taken < lines.length; i++) {
    const slice = lines.slice(taken, taken + per);
    out.push(
      newPane({
        kind: pane.kind,
        lang: pane.lang,
        wrapAt: pane.wrapAt,
        /*
         * Every column carries the file's name.
         *
         * Leaving the continuations blank was the first attempt, on the
         * reasoning that repeating `retry.ts` three times claims three files.
         * It draws three tabs with nothing written on them, which claims
         * something worse. They are the same file, the line numbers say so,
         * and a tab with its name on it is the honest label.
         */
        title: pane.title,
        ghostTabs: [],
        marks: {},
        code: slice.join("\n"),
        // Where this column's first line sits in the original file, offset by
        // whatever the first column already started at.
        startLine: pane.startLine + taken,
      }),
    );
    taken += slice.length;
  }

  return out;
}
