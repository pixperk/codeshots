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

export type DeviceId =
  | "none"
  | "browser"
  | "laptop"
  | "monitor"
  | "monitor-wide"
  | "monitor-office"
  | "phone"
  | "phone-wide";

/**
 * A monitor's stand, as fractions of screen width.
 *
 * Every number is a fraction of the *screen* rather than of the body, so a
 * stand keeps its proportions whatever the snippet does to the panel above it.
 */
export type MonitorStand = {
  /** The column where it meets the panel. */
  neckWidth: number;
  /**
   * The column where it meets the foot, if it widens on the way down.
   *
   * A pedestal's column is a constant width and flares only at the very
   * bottom; an office post is a slow taper over its whole length, wider at the
   * desk than at the panel. Leaving this out is the first case.
   */
  neckWidthBottom?: number;
  neckHeight: number;
  /** Where down the neck the flare into the foot begins, 0 at the top. */
  flareAt: number;
  /**
   * How wide the flare spreads where it reaches the foot. Defaults to the
   * foot's own width.
   *
   * On a round plate it must be narrower, and the reason is worth stating. The
   * flare's bottom is a horizontal line; the plate's top face is an ellipse.
   * Spread the flare to the plate's full width and that line becomes a chord
   * cut across the curve — a straight edge where the column meets a round
   * surface, which is the one thing that cannot happen in the object being
   * drawn. The column has to land *inside* the plate, with the plate showing
   * all round it, exactly as a real pedestal does.
   */
  flareWidth?: number;
  footWidth: number;
  footHeight: number;
  /**
   * How much of the foot is its top surface, 0 to 1.
   *
   * A base drawn as one rounded bar is a bar: there is no information in it
   * about which way it faces, so it reads as a 2D sticker under a 2D post.
   * Splitting it into a top face seen at a shallow angle and a front face seen
   * straight on gives the eye the two planes it needs, and the edge between
   * them is the only "3D" a flat drawing ever really has.
   *
   * A pedestal's base is a thin disc and shows almost no top; an office
   * monitor's is a slab you could rest a phone on and shows a lot of it.
   */
  footTop: number;
  /** How far the foot's back edge is inset, as a fraction of its own width. */
  footInset: number;
  /**
   * What shape the foot is.
   *
   * `disc` is a shallow round plate seen almost edge-on, which is what a
   * pedestal stands on — so it is drawn the way anything cylindrical is drawn,
   * as an ellipse with a strip of side below it. `slab` is a rectangular plate
   * with square ends, which is what a height-adjustable office post stands on.
   *
   * They were both slabs to begin with, and the pedestal looked like a monitor
   * balanced on a ruler: a round column landing on a shape with corners has
   * nowhere for the eye to resolve the join.
   */
  footShape: "disc" | "slab";
  footRadius: number;
  /** How far the neck tucks behind the panel, so the two do not share an edge. */
  overlap: number;
};

export type Device = {
  id: DeviceId;
  label: string;
  note: string;
  /**
   * The machine whose proportions this shape is taken from.
   *
   * Named because two phones that differ only in corner radius and cut-out are
   * indistinguishable in a dropdown that calls them "Phone" and "Phone, flat
   * edge" — which is what they were called, and nobody could tell which was
   * which without trying both. The names describe where the measurements come
   * from; nothing drawn carries a logo or a maker's mark.
   */
  model?: string;
  /** The detail under the model's name: the aspect, or the exact machine. */
  modelNote?: string;
  /** Devices sharing a family are offered as one choice plus a model picker. */
  family?: "phone" | "monitor";
  /** The stand drawn under a monitor. Defaults to MONITOR_STAND. */
  stand?: MonitorStand;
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
   * What is in the bezel, which is most of what tells two monitors apart.
   *
   * A camera above the screen says "this is a display sold to people who take
   * calls on it"; a power light in the chin says "this is the thing bolted to
   * a desk in an office". Drawing a camera on all three made them one monitor
   * at three sizes, which is the failure the models exist to avoid.
   */
  bezelMark?: "camera" | "power-led";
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

/**
 * The 27-inch pedestal: a narrow column flaring into a flat oval foot.
 *
 * The first attempt took devices.css's Pro Display XDR stand literally — a
 * 152x102 rectangle on a 624 screen — and drew it as a rectangle. It came out
 * as a bright slab a quarter of the picture across with the display balanced
 * on it, which is a plinth, not a stand. Two things were wrong. The fraction
 * is measured against a narrower reference body than this 16:9 panel, so the
 * same ratio reads much wider here; and a real stand is not a rectangle, it is
 * a column that flares into a foot, and the flare is most of what the eye uses
 * to tell the two apart.
 *
 * Apple publishes enough about the Studio Display to check the vertical
 * against something real: 24.5in wide, 14.3in tall on a VESA mount, 18.8in on
 * its stand. That makes the stand 4.5in, and against the 23.5in active width,
 * 0.19 of screen width — which is `neckHeight` plus `footHeight` here.
 */
export const MONITOR_STAND: MonitorStand = {
  neckWidth: 0.145,
  neckHeight: 0.168,
  flareAt: 0.58,
  flareWidth: 0.25,
  footWidth: 0.42,
  footHeight: 0.038,
  footTop: 0.5,
  footInset: 0.055,
  footShape: "disc",
  footRadius: 0.011,
  overlap: 0.006,
};

/**
 * The ultrawide's stand, which is the same object against a much wider panel.
 *
 * A stand does not grow with the diagonal the way a panel does — a 34in
 * ultrawide and a 27in 16:9 sit at about the same height on a desk — so every
 * fraction here is smaller, because the thing it is divided by got bigger.
 * Scaled from the 27-inch by the ratio of the two active widths, 23.5/31.25.
 */
export const MONITOR_STAND_WIDE: MonitorStand = {
  neckWidth: 0.105,
  neckHeight: 0.126,
  flareAt: 0.56,
  flareWidth: 0.19,
  footWidth: 0.32,
  footHeight: 0.028,
  footTop: 0.5,
  footInset: 0.055,
  footShape: "disc",
  footRadius: 0.008,
  overlap: 0.005,
};

/**
 * The office monitor's stand: a tapered post on a flat plate.
 *
 * No flare — `flareAt` at 1 means the column runs to the foot and meets it
 * square — but not a stick either. The first version was a rectangle on a
 * rounded bar and looked like a lolly: the post was the same width top and
 * bottom, so nothing about it suggested it was bearing any weight, and the
 * base was too thin to be a thing a monitor could stand on.
 *
 * What is actually on a desk is a column that widens as it descends, on a
 * plate broad and thick enough to be a counterweight. So the post tapers from
 * 0.082 at the panel to 0.125 at the desk, and the plate is nearly half the
 * panel wide and two-thirds thicker than it was.
 */
export const MONITOR_STAND_POST: MonitorStand = {
  neckWidth: 0.082,
  neckWidthBottom: 0.125,
  neckHeight: 0.158,
  flareAt: 1,
  footWidth: 0.42,
  footHeight: 0.058,
  footTop: 0.6,
  footInset: 0.1,
  footShape: "slab",
  footRadius: 0.016,
  overlap: 0.006,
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
   * A desktop display, from devices.css's Pro Display XDR: a 624×352 screen
   * inside a 640×368 body — an even 8px bezel on all four sides — on a 152px
   * column of a stand.
   *
   * The one place this departs from the reference is the corner radius. The
   * original is 4px on a 640px body, which at the sizes anyone exports at
   * rounds to nothing and draws as a hard rectangle indistinguishable from the
   * window with no device at all. 0.012 of the screen width is about 7px at
   * reference scale: still a sharp-edged professional panel, but visibly a
   * panel.
   */
  {
    id: "monitor",
    label: "Monitor",
    model: "27-inch",
    modelNote: "16:9",
    family: "monitor",
    stand: MONITOR_STAND,
    note: "16:9 on a flared pedestal.",
    bezelMark: "camera",
    screenRatio: 16 / 9,
    /*
     * Thicker than devices.css's 8/624 = 0.0128, because that is the Pro
     * Display XDR and this is the far commoner 27-inch shape. Apple's own
     * figures for the Studio Display give a 24.5in body around a 23.5in
     * picture — half an inch of bezel a side, which against the active width
     * is 0.021 — and 1.1in of bezel top and bottom together, so the chin is
     * barely heavier than the top rather than the deep lip a television has.
     */
    bezel: { top: 0.021, side: 0.021, bottom: 0.0234 },
    bodyRadius: 0.012,
    screenRadius: 0.005,
    windowChrome: true,
    minScreenWidth: 620,
  },
  /*
   * The ultrawide, from LG's published figures for the 34WN80C: a 32.1in body
   * around a 34in 21:9 picture, which works out to 31.25 x 13.39in of active
   * area. So the bezel is 0.43in a side — thinner against the picture than the
   * 27-inch's, which is why an ultrawide looks like all screen.
   *
   * The reason to offer it is that 21:9 is the one shape where the device
   * changes what the snippet can be. A 16:9 panel beside a short function is
   * mostly empty; at 21:9 two files fit side by side and look like a working
   * desk rather than a demo.
   */
  {
    id: "monitor-wide",
    label: "Monitor",
    model: "Ultrawide",
    modelNote: "21:9",
    family: "monitor",
    stand: MONITOR_STAND_WIDE,
    note: "21:9. Two files fit side by side.",
    bezelMark: "power-led",
    screenRatio: 21 / 9,
    bezel: { top: 0.0106, side: 0.0136, bottom: 0.0128 },
    bodyRadius: 0.008,
    screenRadius: 0.0034,
    windowChrome: true,
    minScreenWidth: 780,
  },
  /*
   * The one on most desks: 16:10, a visibly heavier chin, and a straight post
   * on a plain foot rather than a sculpted pedestal.
   *
   * 16:10 is not a rounding of 16:9. It is four per cent more vertical, which
   * on a screen full of code is three or four more lines, and it is the reason
   * the shape survives in office monitors at all.
   */
  {
    id: "monitor-office",
    label: "Monitor",
    model: "Office",
    modelNote: "16:10",
    family: "monitor",
    stand: MONITOR_STAND_POST,
    note: "16:10, so a few more lines of code.",
    bezelMark: "power-led",
    screenRatio: 16 / 10,
    bezel: { top: 0.021, side: 0.021, bottom: 0.03 },
    bodyRadius: 0.01,
    screenRadius: 0.004,
    windowChrome: true,
    minScreenWidth: 600,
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
    model: "iPhone",
    modelNote: "14 Pro proportions",
    family: "phone",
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
    label: "Phone",
    model: "Pixel",
    modelNote: "6 Pro proportions",
    family: "phone",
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


/** The stand this device uses, or none if it does not stand on anything. */
export function standFor(d: Device): MonitorStand | undefined {
  return d.family === "monitor" ? (d.stand ?? MONITOR_STAND) : undefined;
}

/** How tall the stand is below the panel, in px. 0 for anything without one. */
export function monitorStandHeight(d: Device, screenW: number): number {
  const s = standFor(d);
  if (!s) return 0;
  return Math.round(screenW * (s.neckHeight + s.footHeight - s.overlap));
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
export function tiltTransform(
  tilt: Tilt,
  w: number,
  h: number,
  rotate: number,
  /**
   * What the lean turns about. The centre of the box unless given.
   *
   * A monitor turns about the top of its stand, not about its own middle —
   * which is the difference between a panel swivelling on a post and a whole
   * machine sliding sideways through the air.
   */
  pivot?: { x: number; y: number },
): string {
  const [a, b, c, d] = tilt.matrix;
  const cx = pivot?.x ?? w / 2;
  const cy = pivot?.y ?? h / 2;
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
  // devices.css's $device-gold #F6EEDB: a warm near-white, not a yellow.
  gold: { chassis: "#F6EEDB", chassisEdge: "#E3D6B8", chassisDark: "#C9B88E", panel: "#0D0D0D", rim: "#FFF8E8" },
  // devices.css's $device-purple #342C3F, the only genuinely coloured body in
  // the reference set. Dark enough to need its rim doing the separating.
  purple: { chassis: "#4A4059", chassisEdge: "#342C3F", chassisDark: "#241E2C", panel: "#09080B", rim: "#9C8FB4" },
};

/** Ordered for the picker, lightest to darkest. */
export const SHELL_ORDER = ["white", "silver", "gold", "graphite", "purple", "midnight", "black"] as const;

export const SHELL_LABELS: Record<string, string> = {
  white: "White",
  silver: "Silver",
  gold: "Gold",
  graphite: "Space grey",
  purple: "Deep purple",
  midnight: "Midnight",
  black: "Black",
};

export type ShellId = keyof typeof SHELLS;
