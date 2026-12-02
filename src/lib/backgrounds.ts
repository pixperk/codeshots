/**
 * The canvas a snippet sits on.
 *
 * Every background is defined once, as a stack of SVG layers, and that one
 * definition serves both the live preview and the exported file. The preview
 * does not approximate the export with CSS — it inlines the very same SVG — so
 * what somebody tweaks is literally what they download.
 *
 * All of it is generated: ribbons, waves, gradient meshes, grain, grids. There
 * is not a single bundled photograph. That keeps every background ours to give
 * away, keeps the payload at a few hundred bytes, and means an export is sharp
 * at any size — a 6x PNG of a wallpaper here has no pixels to run out of.
 *
 * On the macOS-style set: Apple's own wallpapers are copyrighted and cannot be
 * redistributed, so these are drawn from scratch in the same spirit — swept
 * ribbons, layered horizons, soft blooms. Anyone who wants the real file can
 * upload it; see the `image` layer, which stays in their browser.
 */

export type Layer =
  | { kind: "solid"; color: string }
  | { kind: "linear"; angle: number; stops: Array<[number, string, number?]> }
  | { kind: "radial"; cx: number; cy: number; rx: number; ry?: number; stops: Array<[number, string, number?]> }
  | { kind: "ribbons"; bands: Band[]; blur: number }
  | { kind: "waves"; layers: Wave[] }
  | { kind: "grain"; opacity: number; scale: number; octaves?: number }
  | { kind: "grid"; size: number; color: string; width?: number; dots?: boolean }
  | { kind: "vignette"; opacity: number; color?: string }
  | { kind: "image"; fit: "cover" | "contain"; opacity?: number; blur?: number };

/**
 * One swept ribbon. Coordinates are percentages of the canvas, so a ribbon
 * keeps its sweep whatever shape the canvas ends up.
 */
export type Band = {
  /** Start, two control points, end. */
  path: [number, number, number, number, number, number, number, number];
  /** Stroke width as a percentage of the larger edge. */
  width: number;
  from: string;
  to: string;
  opacity: number;
};

export type Wave = {
  /** Height of the crest, as a fraction of the canvas height, from the bottom. */
  top: number;
  amplitude: number;
  phase: number;
  from: string;
  to: string;
  opacity?: number;
};

export type Background = {
  id: string;
  label: string;
  group: "Wallpaper" | "Mesh" | "Gradient" | "Plain" | "Textured" | "Ruled" | "Yours" | "None";
  /** Whether a dark or light code theme sits better on it. */
  prefers?: "dark" | "light";
  layers: Layer[];
};

const G = (angle: number, ...stops: Array<[number, string]>): Layer => ({ kind: "linear", angle, stops });

const blob = (cx: number, cy: number, rx: number, color: string, alpha = 0.85): Layer => ({
  kind: "radial",
  cx,
  cy,
  rx,
  stops: [
    [0, color, alpha],
    [0.55, color, alpha * 0.45],
    [1, color, 0],
  ],
});

const GRAIN = (opacity = 0.055, scale = 0.85): Layer => ({ kind: "grain", opacity, scale });

/** A ribbon sweeping across the canvas, described by where it enters and exits. */
const band = (
  path: Band["path"],
  width: number,
  from: string,
  to: string,
  opacity = 0.9,
): Band => ({ path, width, from, to, opacity });

export const BACKGROUNDS: Background[] = [
  { id: "none", label: "Transparent", group: "None", layers: [] },

  // --- Wallpaper ---------------------------------------------------------
  // Swept ribbons over a deep base: the look macOS has used since Sonoma.
  {
    id: "ribbon-night",
    label: "Ribbon, night",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      G(165, [0, "#0D1428"], [1, "#05070F"]),
      {
        kind: "ribbons",
        blur: 3.2,
        bands: [
          band([-15, 78, 25, 30, 70, 96, 118, 40], 22, "#2563EB", "#0891B2", 0.9),
          band([-12, 96, 30, 54, 72, 112, 116, 62], 15, "#4F46E5", "#2563EB", 0.78),
          band([-10, 58, 28, 14, 74, 74, 115, 18], 8, "#22D3EE", "#60A5FA", 0.7),
          band([-10, 112, 35, 80, 80, 128, 115, 90], 12, "#3730A3", "#075985", 0.85),
        ],
      },
      { kind: "vignette", opacity: 0.38 },
      GRAIN(0.05),
    ],
  },
  {
    id: "ribbon-dusk",
    label: "Ribbon, dusk",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      G(160, [0, "#2A1026"], [0.6, "#160A1C"], [1, "#09050C"]),
      {
        kind: "ribbons",
        blur: 3.2,
        bands: [
          band([-15, 82, 22, 34, 72, 100, 118, 44], 21, "#DB2777", "#9A3412", 0.85),
          band([-12, 100, 30, 58, 74, 116, 116, 66], 14, "#BE185D", "#6D28D9", 0.75),
          band([-10, 62, 30, 20, 76, 78, 115, 24], 7, "#FB923C", "#EC4899", 0.62),
        ],
      },
      { kind: "vignette", opacity: 0.4 },
      GRAIN(0.05),
    ],
  },
  {
    id: "ribbon-forest",
    label: "Ribbon, forest",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      G(160, [0, "#07201B"], [1, "#030B0A"]),
      {
        kind: "ribbons",
        blur: 3.2,
        bands: [
          band([-15, 80, 24, 32, 70, 98, 118, 42], 21, "#059669", "#047857", 0.92),
          band([-12, 98, 30, 56, 72, 114, 116, 64], 14, "#0D9488", "#065F46", 0.8),
          band([-10, 60, 30, 18, 76, 76, 115, 22], 7, "#6EE7B7", "#34D399", 0.6),
        ],
      },
      { kind: "vignette", opacity: 0.36 },
      GRAIN(0.05),
    ],
  },
  {
    id: "ribbon-day",
    label: "Ribbon, day",
    group: "Wallpaper",
    prefers: "light",
    layers: [
      G(165, [0, "#F1F5FC"], [1, "#C7D6EA"]),
      {
        kind: "ribbons",
        blur: 3.6,
        bands: [
          band([-15, 80, 24, 32, 70, 98, 118, 42], 22, "#93C5FD", "#7DD3FC", 0.95),
          band([-12, 98, 30, 56, 72, 114, 116, 64], 15, "#C4B5FD", "#A5B4FC", 0.8),
          band([-10, 60, 30, 18, 76, 76, 115, 22], 8, "#FFFFFF", "#E0F2FE", 0.95),
        ],
      },
      GRAIN(0.045),
    ],
  },
  // Layered horizons: the Big Sur silhouette idea, redrawn.
  {
    id: "horizon-dawn",
    label: "Horizon, dawn",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      G(180, [0, "#2B1B46"], [0.52, "#7B3A5A"], [0.74, "#C96A4E"], [1, "#E89B5C"]),
      blob(50, 76, 30, "#FFD9A0", 0.5),
      {
        kind: "waves",
        layers: [
          { top: 0.4, amplitude: 0.05, phase: 0.1, from: "#5B2E55", to: "#3E1F45", opacity: 0.95 },
          { top: 0.27, amplitude: 0.04, phase: 1.9, from: "#38183A", to: "#241029", opacity: 0.97 },
          { top: 0.15, amplitude: 0.03, phase: 3.4, from: "#1C0A20", to: "#120716" },
        ],
      },
      { kind: "vignette", opacity: 0.26 },
      GRAIN(0.055),
    ],
  },
  {
    id: "horizon-deep",
    label: "Horizon, deep",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      G(180, [0, "#061A2E"], [0.6, "#0B3350"], [1, "#12596E"]),
      blob(72, 22, 16, "#9FE8FF", 0.45),
      {
        kind: "waves",
        layers: [
          { top: 0.36, amplitude: 0.045, phase: 0.6, from: "#0A3148", to: "#07212F", opacity: 0.95 },
          { top: 0.23, amplitude: 0.035, phase: 2.4, from: "#06202E", to: "#04141D", opacity: 0.97 },
          { top: 0.12, amplitude: 0.025, phase: 4.1, from: "#03121A", to: "#020A0F" },
        ],
      },
      { kind: "vignette", opacity: 0.3 },
      GRAIN(0.055),
    ],
  },
  {
    id: "horizon-morning",
    label: "Horizon, morning",
    group: "Wallpaper",
    prefers: "light",
    layers: [
      G(180, [0, "#BFE0F5"], [0.55, "#E4EFF7"], [1, "#F7EFE4"]),
      blob(26, 26, 18, "#FFF4D8", 0.75),
      {
        kind: "waves",
        layers: [
          { top: 0.3, amplitude: 0.04, phase: 0.9, from: "#CBDDEA", to: "#B5CCDE", opacity: 0.8 },
          { top: 0.18, amplitude: 0.03, phase: 2.8, from: "#AEC6D8", to: "#9BB6CA", opacity: 0.85 },
        ],
      },
      GRAIN(0.045),
    ],
  },
  // Blooms: a single light source behind the window, the Ventura idea.
  {
    id: "bloom-violet",
    label: "Bloom, violet",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#07060D" },
      blob(50, 108, 68, "#4C1D95", 0.85),
      blob(50, 118, 44, "#7E22CE", 0.7),
      blob(50, 126, 24, "#C026D3", 0.5),
      { kind: "vignette", opacity: 0.4 },
      GRAIN(0.06),
    ],
  },
  {
    id: "bloom-amber",
    label: "Bloom, amber",
    group: "Wallpaper",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#0C0703" },
      blob(50, 110, 70, "#7C2D12", 0.88),
      blob(50, 120, 44, "#C2410C", 0.66),
      blob(50, 128, 22, "#F59E0B", 0.45),
      { kind: "vignette", opacity: 0.42 },
      GRAIN(0.06),
    ],
  },

  // --- Mesh --------------------------------------------------------------
  {
    id: "aurora",
    label: "Aurora",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#0B1016" },
      blob(18, 14, 62, "#1F6F6A", 0.85),
      blob(86, 24, 54, "#2A4E86", 0.7),
      blob(62, 96, 70, "#123C4A", 0.8),
      blob(4, 88, 48, "#20494A", 0.55),
      { kind: "vignette", opacity: 0.26 },
      GRAIN(0.06),
    ],
  },
  {
    id: "monterey",
    label: "Monterey",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#0D1117" },
      blob(0, 100, 78, "#1A4E6E", 0.85),
      blob(100, 0, 70, "#243B63", 0.75),
      blob(44, 54, 50, "#115E67", 0.4),
      { kind: "vignette", opacity: 0.22 },
      GRAIN(0.055),
    ],
  },
  {
    id: "sierra",
    label: "Sierra",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#191015" },
      blob(12, 10, 58, "#8A3B2E", 0.75),
      blob(90, 16, 50, "#B06A2C", 0.55),
      blob(70, 98, 72, "#4A1E2A", 0.85),
      { kind: "vignette", opacity: 0.3 },
      GRAIN(0.06),
    ],
  },
  {
    id: "harbour",
    label: "Harbour",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#0A0F1A" },
      blob(8, 92, 66, "#1B3C7A", 0.8),
      blob(94, 8, 58, "#2E5E8C", 0.6),
      blob(50, 50, 80, "#13243D", 0.7),
      { kind: "vignette", opacity: 0.24 },
      GRAIN(0.055),
    ],
  },
  {
    id: "orchard",
    label: "Orchard",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#0E1410" },
      blob(16, 20, 60, "#2F6B3C", 0.72),
      blob(88, 78, 62, "#1D4A52", 0.68),
      blob(60, 6, 44, "#5C7A2A", 0.45),
      { kind: "vignette", opacity: 0.24 },
      GRAIN(0.055),
    ],
  },
  {
    id: "nocturne",
    label: "Nocturne",
    group: "Mesh",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#121117" },
      blob(20, 8, 52, "#3A3350", 0.7),
      blob(84, 90, 60, "#2A2436", 0.85),
      blob(96, 20, 40, "#4A3A4E", 0.5),
      { kind: "vignette", opacity: 0.28 },
      GRAIN(0.06),
    ],
  },
  {
    id: "quartz",
    label: "Quartz",
    group: "Mesh",
    prefers: "light",
    layers: [
      { kind: "solid", color: "#F2F1EE" },
      blob(14, 18, 58, "#C9D6DC", 0.9),
      blob(88, 26, 52, "#E3D5CC", 0.85),
      blob(58, 98, 66, "#D7DCD2", 0.8),
      GRAIN(0.05),
    ],
  },
  {
    id: "citrine",
    label: "Citrine",
    group: "Mesh",
    prefers: "light",
    layers: [
      { kind: "solid", color: "#FBF7EE" },
      blob(10, 14, 54, "#F0DFB8", 0.9),
      blob(92, 30, 56, "#E6D3C4", 0.8),
      blob(50, 100, 62, "#DCE0CC", 0.75),
      GRAIN(0.05),
    ],
  },

  // --- Gradient ----------------------------------------------------------
  {
    id: "graphite",
    label: "Graphite",
    group: "Gradient",
    prefers: "dark",
    layers: [G(160, [0, "#2C2F36"], [1, "#14151A"]), { kind: "vignette", opacity: 0.22 }, GRAIN()],
  },
  {
    id: "dusk",
    label: "Dusk",
    group: "Gradient",
    prefers: "dark",
    layers: [G(155, [0, "#3C3350"], [0.55, "#241F33"], [1, "#15121E"]), { kind: "vignette", opacity: 0.2 }, GRAIN()],
  },
  {
    id: "tide",
    label: "Tide",
    group: "Gradient",
    prefers: "dark",
    layers: [G(150, [0, "#1C4A52"], [0.6, "#133038"], [1, "#0C1B20"]), { kind: "vignette", opacity: 0.18 }, GRAIN()],
  },
  {
    id: "ember",
    label: "Ember",
    group: "Gradient",
    prefers: "dark",
    layers: [G(145, [0, "#5A2A1E"], [0.55, "#331A16"], [1, "#1A0F0D"]), { kind: "vignette", opacity: 0.2 }, GRAIN()],
  },
  {
    id: "moss",
    label: "Moss",
    group: "Gradient",
    prefers: "dark",
    layers: [G(160, [0, "#2C4034"], [1, "#141B16"]), { kind: "vignette", opacity: 0.2 }, GRAIN()],
  },
  {
    id: "linen",
    label: "Linen",
    group: "Gradient",
    prefers: "light",
    layers: [G(155, [0, "#FBFAF7"], [1, "#E4E0D6"]), GRAIN(0.05)],
  },
  {
    id: "overcast",
    label: "Overcast",
    group: "Gradient",
    prefers: "light",
    layers: [G(160, [0, "#EDF0F2"], [1, "#CDD5DA"]), GRAIN(0.05)],
  },
  {
    id: "blush",
    label: "Blush",
    group: "Gradient",
    prefers: "light",
    layers: [G(150, [0, "#F7E9E3"], [1, "#DFC6BE"]), GRAIN(0.05)],
  },

  // --- Plain -------------------------------------------------------------
  { id: "paper", label: "Paper", group: "Plain", prefers: "light", layers: [{ kind: "solid", color: "#F5F4F1" }, GRAIN(0.04)] },
  { id: "ink", label: "Ink", group: "Plain", prefers: "dark", layers: [{ kind: "solid", color: "#17181C" }, GRAIN(0.05)] },
  { id: "bone", label: "Bone", group: "Plain", prefers: "light", layers: [{ kind: "solid", color: "#E6E3DC" }, GRAIN(0.045)] },
  { id: "slate", label: "Slate", group: "Plain", prefers: "dark", layers: [{ kind: "solid", color: "#2A2D33" }, GRAIN(0.05)] },
  { id: "pine", label: "Pine", group: "Plain", prefers: "dark", layers: [{ kind: "solid", color: "#16302B" }, GRAIN(0.05)] },
  { id: "oxide", label: "Oxide", group: "Plain", prefers: "dark", layers: [{ kind: "solid", color: "#3A2420" }, GRAIN(0.05)] },

  // --- Textured ----------------------------------------------------------
  {
    id: "film",
    label: "Film",
    group: "Textured",
    prefers: "dark",
    layers: [G(160, [0, "#23252B"], [1, "#101215"]), { kind: "vignette", opacity: 0.42 }, { kind: "grain", opacity: 0.17, scale: 1.4, octaves: 3 }],
  },
  {
    id: "newsprint",
    label: "Newsprint",
    group: "Textured",
    prefers: "light",
    layers: [{ kind: "solid", color: "#EDEAE1" }, { kind: "grain", opacity: 0.15, scale: 1.5, octaves: 3 }, { kind: "vignette", opacity: 0.1, color: "#6B5F4A" }],
  },
  {
    id: "concrete",
    label: "Concrete",
    group: "Textured",
    prefers: "light",
    layers: [G(150, [0, "#DFDDD7"], [1, "#C7C5BE"]), { kind: "grain", opacity: 0.2, scale: 2.2, octaves: 4 }, { kind: "vignette", opacity: 0.14 }],
  },

  // --- Ruled -------------------------------------------------------------
  {
    id: "graph-dark",
    label: "Graph, dark",
    group: "Ruled",
    prefers: "dark",
    layers: [{ kind: "solid", color: "#15171B" }, { kind: "grid", size: 28, color: "#FFFFFF", width: 1 }, { kind: "vignette", opacity: 0.3 }, GRAIN(0.045)],
  },
  {
    id: "graph-light",
    label: "Graph, light",
    group: "Ruled",
    prefers: "light",
    layers: [{ kind: "solid", color: "#F4F3EF" }, { kind: "grid", size: 28, color: "#17181C", width: 1 }, GRAIN(0.04)],
  },
  {
    id: "dots-dark",
    label: "Dots, dark",
    group: "Ruled",
    prefers: "dark",
    layers: [{ kind: "solid", color: "#141418" }, { kind: "grid", size: 22, color: "#FFFFFF", dots: true }, { kind: "vignette", opacity: 0.28 }, GRAIN(0.045)],
  },
  {
    id: "dots-light",
    label: "Dots, light",
    group: "Ruled",
    prefers: "light",
    layers: [{ kind: "solid", color: "#F5F4F1" }, { kind: "grid", size: 22, color: "#17181C", dots: true }, GRAIN(0.04)],
  },

  // --- Yours -------------------------------------------------------------
  // Filled from `snippet.backgroundImage`, which is a data URL held in the tab.
  {
    id: "upload",
    label: "Your image",
    group: "Yours",
    layers: [{ kind: "solid", color: "#0B0C0F" }, { kind: "image", fit: "cover" }, { kind: "vignette", opacity: 0.2 }],
  },
  {
    id: "upload-dim",
    label: "Yours, dimmed",
    group: "Yours",
    prefers: "dark",
    layers: [
      { kind: "solid", color: "#06070A" },
      { kind: "image", fit: "cover", opacity: 0.62 },
      { kind: "vignette", opacity: 0.4 },
      GRAIN(0.05),
    ],
  },
  {
    id: "upload-blur",
    label: "Yours, soft",
    group: "Yours",
    layers: [
      { kind: "solid", color: "#0B0C0F" },
      { kind: "image", fit: "cover", blur: 26, opacity: 0.9 },
      { kind: "vignette", opacity: 0.28 },
      GRAIN(0.045),
    ],
  },
];

export const DEFAULT_BACKGROUND = "ribbon-night";

const BY_ID = new Map(BACKGROUNDS.map((b) => [b.id, b]));

export function background(id: string): Background {
  return BY_ID.get(id) ?? BY_ID.get(DEFAULT_BACKGROUND)!;
}

export function needsImage(id: string): boolean {
  return background(id).layers.some((l) => l.kind === "image");
}

export const BACKGROUND_GROUPS = ["Wallpaper", "Mesh", "Gradient", "Plain", "Textured", "Ruled", "Yours", "None"] as const;

// ---------------------------------------------------------------------------
// SVG emission
// ---------------------------------------------------------------------------

function stopsMarkup(stops: Array<[number, string, number?]>): string {
  return stops
    .map(([offset, color, alpha]) => {
      const op = alpha === undefined ? "" : ` stop-opacity="${round(alpha)}"`;
      return `<stop offset="${round(offset)}" stop-color="${color}"${op}/>`;
    })
    .join("");
}

function round(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

/** Angle in degrees, 0 = bottom to top, measured clockwise. */
function angleToVector(angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  const x = Math.cos(rad);
  const y = Math.sin(rad);
  return {
    x1: round(0.5 - x / 2),
    y1: round(0.5 - y / 2),
    x2: round(0.5 + x / 2),
    y2: round(0.5 + y / 2),
  };
}

export type BackgroundSvg = { defs: string; body: string };

export type BackgroundContext = {
  /** Data URL for the `image` layer, if the chosen background wants one. */
  image?: string;
};

/**
 * Build the `<defs>` and the painted rectangles for a background at a given
 * size. `uid` namespaces the generated ids so several backgrounds can live in
 * one document, which the picker relies on when it renders forty at once.
 */
export function backgroundSvg(
  bg: Background,
  w: number,
  h: number,
  uid: string,
  ctx: BackgroundContext = {},
): BackgroundSvg {
  const defs: string[] = [];
  const body: string[] = [];
  const base = Math.max(w, h);
  let n = 0;

  for (const layer of bg.layers) {
    const id = `${uid}-${n++}`;

    switch (layer.kind) {
      case "solid":
        body.push(`<rect width="${w}" height="${h}" fill="${layer.color}"/>`);
        break;

      case "linear": {
        const v = angleToVector(layer.angle);
        defs.push(
          `<linearGradient id="${id}" x1="${v.x1}" y1="${v.y1}" x2="${v.x2}" y2="${v.y2}">${stopsMarkup(layer.stops)}</linearGradient>`,
        );
        body.push(`<rect width="${w}" height="${h}" fill="url(#${id})"/>`);
        break;
      }

      case "radial": {
        // Radii are a percentage of the larger edge, so a blob keeps its shape
        // whatever the aspect ratio of the canvas it lands on.
        const rx = (layer.rx / 100) * base;
        const ry = ((layer.ry ?? layer.rx) / 100) * base;
        const cx = (layer.cx / 100) * w;
        const cy = (layer.cy / 100) * h;
        defs.push(
          `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${round(cx)}" cy="${round(cy)}" r="${round(rx)}"${
            ry !== rx
              ? ` gradientTransform="translate(${round(cx)} ${round(cy)}) scale(1 ${round(ry / rx)}) translate(${round(-cx)} ${round(-cy)})"`
              : ""
          }>${stopsMarkup(layer.stops)}</radialGradient>`,
        );
        body.push(`<rect width="${w}" height="${h}" fill="url(#${id})"/>`);
        break;
      }

      case "ribbons": {
        // Each ribbon is one curve, stroked thick and blurred. Stroking a
        // bezier is what gives the sweep its even taper, and the blur is what
        // keeps the edges from looking like a drawn line.
        defs.push(
          `<filter id="${id}f" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="${round(
            (layer.blur / 100) * base,
          )}"/></filter>`,
        );
        const paths: string[] = [];
        layer.bands.forEach((b, i) => {
          const gid = `${id}g${i}`;
          const [x0, y0, x1, y1, x2, y2, x3, y3] = b.path;
          defs.push(
            `<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stop-color="${b.from}"/><stop offset="1" stop-color="${b.to}"/></linearGradient>`,
          );
          paths.push(
            `<path d="M ${round((x0 / 100) * w)} ${round((y0 / 100) * h)} C ${round((x1 / 100) * w)} ${round(
              (y1 / 100) * h,
            )}, ${round((x2 / 100) * w)} ${round((y2 / 100) * h)}, ${round((x3 / 100) * w)} ${round(
              (y3 / 100) * h,
            )}" fill="none" stroke="url(#${gid})" stroke-width="${round(
              (b.width / 100) * base,
            )}" stroke-linecap="round" stroke-opacity="${round(b.opacity)}"/>`,
          );
        });
        body.push(`<g filter="url(#${id}f)">${paths.join("")}</g>`);
        break;
      }

      case "waves": {
        layer.layers.forEach((wv, i) => {
          const gid = `${id}w${i}`;
          defs.push(
            `<linearGradient id="${gid}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${wv.from}"/><stop offset="1" stop-color="${wv.to}"/></linearGradient>`,
          );
          body.push(
            `<path d="${wavePath(w, h, wv)}" fill="url(#${gid})"${
              wv.opacity !== undefined ? ` fill-opacity="${round(wv.opacity)}"` : ""
            }/>`,
          );
        });
        break;
      }

      case "grain": {
        const octaves = layer.octaves ?? 2;
        defs.push(
          `<filter id="${id}" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" color-interpolation-filters="linearRGB">` +
            `<feTurbulence type="fractalNoise" baseFrequency="${round(layer.scale)}" numOctaves="${octaves}" seed="7" stitchTiles="stitch" result="n"/>` +
            `<feColorMatrix type="saturate" values="0" in="n" result="g"/>` +
            `<feComponentTransfer in="g"><feFuncA type="linear" slope="${round(layer.opacity)}" intercept="0"/></feComponentTransfer>` +
            `</filter>`,
        );
        body.push(`<rect width="${w}" height="${h}" filter="url(#${id})"/>`);
        break;
      }

      case "grid": {
        const size = layer.size;
        const inner = layer.dots
          ? `<circle cx="${size / 2}" cy="${size / 2}" r="${round(Math.max(0.8, size / 18))}" fill="${layer.color}" fill-opacity="0.18"/>`
          : `<path d="M ${size} 0 L 0 0 0 ${size}" fill="none" stroke="${layer.color}" stroke-width="${layer.width ?? 1}" stroke-opacity="0.07"/>`;
        defs.push(`<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${inner}</pattern>`);
        body.push(`<rect width="${w}" height="${h}" fill="url(#${id})"/>`);
        break;
      }

      case "vignette": {
        const color = layer.color ?? "#000000";
        defs.push(
          `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${round(w / 2)}" cy="${round(h / 2)}" r="${round(
            Math.max(w, h) * 0.72,
          )}"><stop offset="0.35" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="${round(layer.opacity)}"/></radialGradient>`,
        );
        body.push(`<rect width="${w}" height="${h}" fill="url(#${id})"/>`);
        break;
      }

      case "image": {
        if (!ctx.image) break;
        const filter = layer.blur
          ? `<filter id="${id}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${round(layer.blur)}"/></filter>`
          : "";
        if (filter) defs.push(filter);
        // A blurred image has to overhang, or the blur feathers the edges of
        // the canvas into transparency.
        const bleed = layer.blur ? layer.blur * 2.5 : 0;
        body.push(
          `<image href="${ctx.image}" x="${round(-bleed)}" y="${round(-bleed)}" width="${round(w + bleed * 2)}" height="${round(
            h + bleed * 2,
          )}" preserveAspectRatio="xMidYMid ${layer.fit === "cover" ? "slice" : "meet"}"${
            layer.opacity !== undefined ? ` opacity="${round(layer.opacity)}"` : ""
          }${layer.blur ? ` filter="url(#${id}f)"` : ""}/>`,
        );
        break;
      }
    }
  }

  return { defs: defs.join(""), body: body.join("") };
}

/** A filled shape whose top edge is one period of a soft wave. */
function wavePath(w: number, h: number, wave: Wave): string {
  const baseY = h * (1 - wave.top);
  const amp = h * wave.amplitude;
  const steps = 8;
  const pts: string[] = [`M 0 ${round(baseY + Math.sin(wave.phase) * amp)}`];
  for (let i = 1; i <= steps; i++) {
    const x = (w * i) / steps;
    const y = baseY + Math.sin(wave.phase + (i / steps) * Math.PI * 1.7) * amp;
    const px = (w * (i - 0.5)) / steps;
    const py = baseY + Math.sin(wave.phase + ((i - 0.5) / steps) * Math.PI * 1.7) * amp;
    pts.push(`Q ${round(px)} ${round(py)} ${round(x)} ${round(y)}`);
  }
  pts.push(`L ${round(w)} ${round(h)} L 0 ${round(h)} Z`);
  return pts.join(" ");
}

/** A standalone SVG document for one background. Used by the picker swatches. */
export function backgroundPreviewSvg(bg: Background, w = 96, h = 72, image?: string): string {
  const { defs, body } = backgroundSvg(bg, w, h, `p${bg.id}`, { image });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${
    defs ? `<defs>${defs}</defs>` : ""
  }${body}</svg>`;
}
