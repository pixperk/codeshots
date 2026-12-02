/**
 * How the window is presented on the canvas: devices, tilt and reflection.
 *
 * Screenshot tools earn most of their polish here rather than in the capture —
 * a plain rectangle on a gradient looks like a mock-up, and the same rectangle
 * filling a screen inside a laptop lid, with a reflection beneath it, looks
 * like a photograph.
 *
 * The thing that makes a device read as that device is proportion, not detail.
 * A phone is not a window with rounded corners; it is a 19.5:9 screen inside a
 * body whose corner radius is concentric with the screen's, with an even bezel
 * and buttons on the edges. So a device here declares the shape of its screen,
 * and the editor is sized to fill that screen rather than the screen being
 * grown to fit the editor. Get that backwards, as the first version did, and
 * you get a square phone.
 *
 * The proportions below are taken from devices.css (MIT, © 2017 Yan Zhu),
 * which has done the measuring already: bezel ratios, corner radii, the
 * dynamic island, where the side buttons sit, how far a laptop base overhangs
 * its lid. The shapes themselves are redrawn here as SVG so they scale with
 * the snippet, and they carry no logos, no model names and no manufacturer's
 * marks — the point is to read as "a laptop" or "a phone", which honest
 * proportions do and a borrowed trademark would not.
 */

export type DeviceId = "none" | "browser" | "laptop" | "phone" | "phone-wide";

export type Device = {
  id: DeviceId;
  label: string;
  note: string;
  /**
   * Screen width ÷ height. The editor is stretched to fill a screen of this
   * shape. `null` means the screen is whatever the editor needs.
   */
  screenRatio: number | null;
  /** Bezel around the screen, as a fraction of screen width. */
  bezel: { top: number; side: number; bottom: number };
  /** Outer body corner radius, as a fraction of screen width. */
  bodyRadius: number;
  /** Screen corner radius, as a fraction of screen width. */
  screenRadius: number;
  /** Whether the window's own title bar belongs here. A phone has no traffic lights. */
  windowChrome: boolean;
  /** Smallest sensible screen width, so a two-line snippet still looks like a device. */
  minScreenWidth: number;
  /**
   * What interrupts the top of the screen.
   *
   * The two phone shapes in circulation differ here more than anywhere else:
   * one has a wide rounded pill cut out of the display, the other a single
   * small circular hole. Drawing the same cut-out on both is what makes two
   * phones look like one phone in two sizes.
   */
  cutout?: "pill" | "hole";
  /** A home indicator across the bottom of the screen, as a touch device has. */
  homeBar?: boolean;
  /**
   * Room kept clear at the top and bottom of the screen, as a fraction of
   * screen width.
   *
   * A phone's cut-out is punched through the display, not placed above it, so
   * anything drawn at the top of the screen ends up underneath it — the first
   * version put the tab strip there and the pill sat on top of two of the
   * tabs. The home indicator at the other end has the same problem. This is
   * the phone's safe area, and the editor starts inside it.
   */
  safe?: { top: number; bottom: number };
};

export const DEVICES: Device[] = [
  {
    id: "none",
    label: "None",
    note: "The editor window on its own.",
    screenRatio: null,
    bezel: { top: 0, side: 0, bottom: 0 },
    bodyRadius: 0,
    screenRadius: 0,
    windowChrome: true,
    minScreenWidth: 0,
  },
  {
    id: "browser",
    label: "Browser",
    note: "An address bar above the window.",
    screenRatio: null,
    bezel: { top: 0, side: 0, bottom: 0 },
    bodyRadius: 0,
    screenRadius: 0,
    windowChrome: true,
    minScreenWidth: 0,
  },
  {
    id: "laptop",
    label: "Laptop",
    note: "A 16:10 screen in a lid, with the base below it.",
    // 16:10, as every MacBook panel has been.
    screenRatio: 16 / 10,
    // 9px top and sides, 23px chin, over a 600px screen: the thin bezels of
    // a current machine rather than the thick ones of a 2015 one.
    bezel: { top: 0.015, side: 0.015, bottom: 0.04 },
    bodyRadius: 0.0333,
    screenRadius: 0.0167,
    windowChrome: true,
    minScreenWidth: 560,
  },
  /*
   * Two phones, and they are different shapes rather than two sizes of one.
   *
   * Proportions from devices.css: the pill phone is a 428×868 body around a
   * 390×830 screen — an even 19px bezel and a very round 68px body corner —
   * while the hole phone is a 404×862 body around a 376×816 screen, with a
   * thin 12px side bezel, a deeper chin, squarer 28px corners and a 22px
   * camera hole. Everything below is those numbers divided by the screen
   * width, so the shapes scale with the snippet.
   *
   * Neither carries a logo, a model name or any manufacturer's mark. What
   * makes something read as a phone is the proportion.
   */
  {
    id: "phone",
    label: "Phone",
    note: "A tall screen with a pill cut out of the top. The editor goes mobile.",
    screenRatio: 390 / 830,
    bezel: { top: 0.0487, side: 0.0487, bottom: 0.0487 },
    bodyRadius: 0.1744,
    screenRadius: 0.1256,
    windowChrome: false,
    minScreenWidth: 330,
    cutout: "pill",
    homeBar: true,
    safe: { top: 0.145, bottom: 0.055 },
  },
  {
    id: "phone-wide",
    label: "Phone, flat edge",
    note: "Squarer corners, a slim bezel and a single camera hole.",
    screenRatio: 376 / 816,
    bezel: { top: 0.0532, side: 0.0319, bottom: 0.0691 },
    bodyRadius: 0.0745,
    screenRadius: 0.0718,
    windowChrome: false,
    minScreenWidth: 330,
    cutout: "hole",
    homeBar: true,
    safe: { top: 0.105, bottom: 0.05 },
  },
];

export const DEVICE_BY_ID = new Map(DEVICES.map((d) => [d.id, d]));

export function device(id: DeviceId): Device {
  return DEVICE_BY_ID.get(id) ?? DEVICE_BY_ID.get("none")!;
}

/**
 * The screen a device gives an editor of this natural size.
 *
 * The screen is never smaller than the editor needs, and always the device's
 * own shape, so the editor is let out sideways or downwards rather than
 * squeezed. Nothing is ever cropped.
 */
export function screenFor(d: Device, contentW: number, contentH: number): { w: number; h: number } {
  if (d.screenRatio === null) return { w: contentW, h: contentH };

  let w = Math.max(contentW, d.minScreenWidth);
  let h = Math.max(contentH, Math.round(w / d.screenRatio));

  // Grow whichever axis is short until the shape is right.
  if (w / h < d.screenRatio) w = Math.round(h * d.screenRatio);
  else h = Math.round(w / d.screenRatio);

  return { w, h };
}

/** Bezel thickness in px for a given screen width. */
export function bezelFor(d: Device, screenW: number) {
  return {
    top: Math.round(screenW * d.bezel.top),
    side: Math.round(screenW * d.bezel.side),
    bottom: Math.round(screenW * d.bezel.bottom),
  };
}

/**
 * Laptop base geometry, from devices.css's MacBook Pro.
 *
 * `height` is the full bar; `overlap` is how far it tucks behind the lid, so
 * only `height - overlap` of it shows below. That tuck is what reads as a
 * hinge.
 */
export const LAPTOP_BASE = {
  height: 0.04,
  overlap: 0.0167,
  overhangRatio: 0.0987,
  notchWidth: 0.2,
  notchHeight: 0.0167,
  radius: 0.02,
};

/** The notch that hangs into the top of a modern laptop screen. */
export const LAPTOP_NOTCH = { width: 0.1067, height: 0.02, radius: 0.0067 };

/** How tall the laptop base is below the lid, in px. */
export function laptopBaseHeight(screenW: number): number {
  return Math.round(screenW * (LAPTOP_BASE.height - LAPTOP_BASE.overlap));
}

/**
 * How far the base overhangs the lid on each side.
 *
 * A laptop seen from the front is wider at the base than at the lid, and
 * leaving that out is the single thing that makes a drawn laptop read as a
 * rectangle with a bar under it.
 */
export function laptopBaseOverhang(lidW: number): number {
  return Math.round(lidW * LAPTOP_BASE.overhangRatio);
}


// ---------------------------------------------------------------------------
// Lean
// ---------------------------------------------------------------------------

/**
 * A lean, as an affine transform.
 *
 * True perspective needs a projective transform, which SVG does not have and
 * which would distort every glyph if faked by slicing. These are skews and
 * scales instead: honest 2D, and at the small angles anyone actually wants they
 * read as a tilt. Larger angles are deliberately not offered, because that is
 * where the cheat would start to show.
 */
export type Tilt = {
  id: string;
  /** The full name, for a tooltip or a sentence. */
  label: string;
  /**
   * The name as the segmented control shows it.
   *
   * This used to be derived by stripping "Lean " and "On a " off the label,
   * which left the control reading "Flat | left | right | Lie back | desk" —
   * three of the five lower case, because the words that happened to be
   * removed were the capitalised ones. Short names are worth writing out.
   */
  short: string;
  /** a, b, c, d of the 2x2 part of the matrix; translation is computed. */
  matrix: [number, number, number, number];
};

export const TILTS: Tilt[] = [
  { id: "flat", label: "Flat", short: "Flat", matrix: [1, 0, 0, 1] },
  { id: "left", label: "Lean left", short: "Left", matrix: [1, 0.055, -0.045, 0.995] },
  { id: "right", label: "Lean right", short: "Right", matrix: [1, -0.055, 0.045, 0.995] },
  { id: "back", label: "Lie back", short: "Back", matrix: [0.985, 0, 0, 0.94] },
  { id: "desk", label: "On a desk", short: "Desk", matrix: [1, 0.028, -0.1, 0.945] },
];

export const TILT_BY_ID = new Map(TILTS.map((t) => [t.id, t]));

/**
 * The transform string for a tilt, applied about the centre of a box so the
 * window leans in place rather than sliding off the canvas.
 */
export function tiltTransform(tilt: Tilt, w: number, h: number, rotate: number): string {
  const [a, b, c, d] = tilt.matrix;
  const cx = w / 2;
  const cy = h / 2;
  const parts: string[] = [`translate(${r(cx)} ${r(cy)})`];
  if (rotate !== 0) parts.push(`rotate(${r(rotate)})`);
  if (a !== 1 || b !== 0 || c !== 0 || d !== 1) {
    parts.push(`matrix(${r(a)} ${r(b)} ${r(c)} ${r(d)} 0 0)`);
  }
  parts.push(`translate(${r(-cx)} ${r(-cy)})`);
  return parts.join(" ");
}

/**
 * How much room a transformed box needs.
 *
 * The canvas has to grow to hold a rotated window, or the corners get cut off —
 * so the four corners are run through the same matrix the renderer will use,
 * and the result is the bounding box of what comes out.
 */
export function transformedBounds(
  w: number,
  h: number,
  tilt: Tilt,
  rotate: number,
): { width: number; height: number } {
  const [a, b, c, d] = tilt.matrix;
  const rad = (rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Rotation first, then the skew, matching the order in `tiltTransform`.
  const m = [cos * a + -sin * b, sin * a + cos * b, cos * c + -sin * d, sin * c + cos * d];

  const corners: Array<[number, number]> = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];

  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of corners) {
    const tx = m[0] * x + m[2] * y;
    const ty = m[1] * x + m[3] * y;
    maxX = Math.max(maxX, Math.abs(tx));
    maxY = Math.max(maxY, Math.abs(ty));
  }
  return { width: Math.ceil(maxX * 2), height: Math.ceil(maxY * 2) };
}

function r(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// ---------------------------------------------------------------------------
// Shell colours
// ---------------------------------------------------------------------------

/**
 * Shell colours, ported from devices.css (MIT, © 2017 Yan Zhu).
 *
 * The thing I got wrong by eye, and the reference got right: a modern laptop
 * lid is not silver. It is a black panel with a two-pixel silver ring around
 * it, and the only broad area of metal you see from the front is the base.
 * Likewise a handset body is black with a coloured ring and a bright hairline
 * where that ring meets the glass. Paint either of them as a slab of metal and
 * it stops looking like hardware.
 */
export type ShellColors = {
  /** The metal: a laptop's base, a handset's frame ring. */
  chassis: string;
  /** A darker edge of the same metal, for borders. */
  chassisEdge: string;
  /** Darker still, for the shadow under a base. */
  chassisDark: string;
  /** The black panel the screen is set into. */
  panel: string;
  /** The bright hairline between frame and glass. */
  rim: string;
};

export const SHELLS: Record<string, ShellColors> = {
  // $device-silver #e2e3e4 and its 10%/25% darkenings, with the #0d0d0d panel.
  silver: { chassis: "#E2E3E4", chassisEdge: "#C6C8CA", chassisDark: "#A9ABAC", panel: "#0D0D0D", rim: "#FFFFFF" },
  // Brighter and cooler than silver: the near-white finish.
  white: { chassis: "#F4F5F6", chassisEdge: "#DCDEE1", chassisDark: "#BEC1C6", panel: "#0D0D0D", rim: "#FFFFFF" },
  // $device-spacegray #83878a.
  graphite: { chassis: "#83878A", chassisEdge: "#6F7376", chassisDark: "#53565A", panel: "#0D0D0D", rim: "#C9CDD2" },
  // A true black anodised body. The rim carries all the separation here,
  // because the chassis and the panel are nearly the same value.
  black: { chassis: "#2A2C30", chassisEdge: "#1A1C1F", chassisDark: "#0E0F11", panel: "#09090A", rim: "#7C828C" },
  // Deep blue-black, the darkest finish that still reads as coloured metal.
  midnight: { chassis: "#2E3440", chassisEdge: "#232834", chassisDark: "#161A22", panel: "#06070A", rim: "#8E9AB0" },
};

/** Ordered for the picker, lightest to darkest. */
export const SHELL_ORDER = ["white", "silver", "graphite", "midnight", "black"] as const;

export const SHELL_LABELS: Record<string, string> = {
  white: "White",
  silver: "Silver",
  graphite: "Space grey",
  midnight: "Midnight",
  black: "Black",
};

export type ShellId = keyof typeof SHELLS;
