/**
 * The mono faces Codeshots sets code in.
 *
 * `advance` is the measured horizontal advance of every glyph, as a fraction of
 * the font size — read off the real font files with fontkit, not guessed. Because
 * these are all true monospace, one number describes the whole face, and that is
 * what lets the SVG renderer place text by arithmetic instead of by measuring in
 * a browser. The same numbers therefore produce the same layout on the server,
 * in the editor and inside an exported file.
 */
export type MonoFont = {
  id: string;
  label: string;
  /** CSS family name, as declared by the @font-face rules in globals.css. */
  family: string;
  /** Glyph advance ÷ font size. */
  advance: number;
  /** Ascent ÷ font size, used to place the text baseline. */
  ascent: number;
  /** Weights shipped as woff2, used to build the embedded faces for export. */
  weights: number[];
  /** Whether an italic file exists; comments are set in italic when it does. */
  italic: boolean;
  /** Programming ligatures (fi -> one glyph). Disabled in export when false. */
  ligatures: boolean;
  note: string;
};

export const MONO_FONTS: MonoFont[] = [
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    family: "JetBrains Mono",
    advance: 0.6,
    ascent: 1.02,
    weights: [400, 700],
    italic: true,
    ligatures: true,
    note: "Tall x-height. Holds up when a thread image gets downscaled.",
  },
  {
    id: "geist-mono",
    label: "Geist Mono",
    family: "Geist Mono",
    advance: 0.6,
    ascent: 1.005,
    weights: [400, 700],
    italic: true,
    ligatures: false,
    note: "Flat terminals, no fuss. Reads as modern without shouting.",
  },
  {
    id: "commit-mono",
    label: "Commit Mono",
    family: "Commit Mono",
    advance: 0.6,
    ascent: 0.9,
    weights: [400, 700],
    italic: true,
    ligatures: true,
    note: "Neutral and quiet. Letterforms stay out of the way of the colour.",
  },
  {
    id: "ibm-plex-mono",
    label: "IBM Plex Mono",
    family: "IBM Plex Mono",
    advance: 0.6,
    ascent: 1.025,
    weights: [400, 700],
    italic: true,
    ligatures: false,
    note: "Slab-ish, a little warmth. Good for long listings.",
  },
  {
    id: "fira-code",
    label: "Fira Code",
    family: "Fira Code",
    advance: 0.6,
    ascent: 0.99,
    weights: [400, 700],
    italic: false,
    ligatures: true,
    note: "The ligature classic. => and !== become single glyphs.",
  },
  {
    id: "source-code-pro",
    label: "Source Code Pro",
    family: "Source Code Pro",
    advance: 0.6,
    ascent: 0.984,
    weights: [400, 700],
    italic: true,
    ligatures: false,
    note: "Adobe's workhorse. Unremarkable in the way a tool should be.",
  },
  {
    id: "azeret-mono",
    label: "Azeret Mono",
    family: "Azeret Mono",
    advance: 0.65,
    ascent: 0.937,
    weights: [400, 700],
    italic: true,
    ligatures: false,
    note: "Wide and square. Takes up room, so give it fewer lines.",
  },
  {
    id: "space-mono",
    label: "Space Mono",
    family: "Space Mono",
    advance: 0.612,
    ascent: 1.12,
    weights: [400, 700],
    italic: true,
    ligatures: false,
    note: "Quirky, high personality. Best on 6 lines or fewer.",
  },
];

export const DEFAULT_FONT_ID = "jetbrains-mono";

const BY_ID = new Map(MONO_FONTS.map((f) => [f.id, f]));

export function monoFont(id: string): MonoFont {
  return BY_ID.get(id) ?? BY_ID.get(DEFAULT_FONT_ID)!;
}

/** Public URL of a shipped woff2 file. */
export function fontFileUrl(id: string, weight: number, italic: boolean): string {
  return `/fonts/${id}-${weight}-${italic ? "italic" : "normal"}.woff2`;
}
