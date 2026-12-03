import { type Rect, sane } from "./crop";
import type { Shot } from "./snippet";

/**
 * Marking up a screenshot: boxes, arrows, text, highlights and redaction.
 *
 * Everything here is stored against the picture in normalised coordinates —
 * 0 to 1 across the image, whatever size it currently is — so a mark put
 * around a button stays around that button when the picture is stretched,
 * resized or drawn into a different pane. A crop is the one operation that
 * moves them relative to the image, and `remap` is how they follow it.
 *
 * Marks are vector and stay vector: they are drawn by the renderer, in the
 * export, as SVG. That keeps them crisp at any size and editable afterwards,
 * which matters because an arrow is almost never in the right place first try.
 *
 * Redaction is the exception, and it is not a kind of mark at all. See
 * `redact`.
 */

export type MarkKind = "box" | "arrow" | "text" | "highlight";

export type Mark = {
  id: string;
  kind: MarkKind;
  /** Normalised against the image: 0 is its left or top edge, 1 the other. */
  x: number;
  y: number;
  /** The far corner for a box or a highlight, the point for an arrow. */
  x2: number;
  y2: number;
  colour: string;
  /** Only for text. */
  text?: string;
};

/** The colours offered, named for what they are for rather than for the hue. */
export const MARK_COLOURS = [
  { id: "#E5484D", label: "Red" },
  { id: "#F5A524", label: "Amber" },
  { id: "#30A46C", label: "Green" },
  { id: "#0090FF", label: "Blue" },
  { id: "#FFFFFF", label: "White" },
  { id: "#111111", label: "Black" },
] as const;

export function newMark(kind: MarkKind, colour: string, x: number, y: number): Mark {
  return {
    id: Math.random().toString(36).slice(2, 9),
    kind,
    colour,
    x,
    y,
    x2: x,
    y2: y,
    text: kind === "text" ? "" : undefined,
  };
}

/** A mark's rectangle, with the corners the right way round. */
export function boundsOf(mark: Mark): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.min(mark.x, mark.x2),
    y: Math.min(mark.y, mark.y2),
    w: Math.abs(mark.x2 - mark.x),
    h: Math.abs(mark.y2 - mark.y),
  };
}

/**
 * Where the image lands inside a box it does not have the shape of.
 *
 * The same two rules the renderer gives SVG — `slice` covers the box and
 * spills, `meet` fits inside it and leaves bands — worked out here as numbers,
 * because a mark drawn on the image has to be placed through exactly the same
 * transform or it will not sit where it was put.
 */
export function fitRect(
  box: { x: number; y: number; w: number; h: number },
  imageW: number,
  imageH: number,
  fit: "fit" | "fill",
) {
  const aspect = imageW / Math.max(1, imageH);
  const w = fit === "fill" ? Math.max(box.w, box.h * aspect) : Math.min(box.w, box.h * aspect);
  const h = w / aspect;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/**
 * A drawn piece of a mark, in the coordinates of whatever is drawing it.
 *
 * Marks are drawn twice — once by the renderer into the export, once by the
 * studio over the picture you are pointing at — and two drawings of one thing
 * drift. So the geometry lives here, once, and the two callers do nothing but
 * turn these into SVG strings and React elements respectively. The cost of
 * drift is somebody placing an arrow against a preview that lied to them.
 */
export type Shape =
  | { kind: "path"; d: string; fill?: string; stroke?: string; width?: number; opacity?: number; round?: boolean }
  | { kind: "rect"; x: number; y: number; w: number; h: number; r: number; fill?: string; stroke?: string; width?: number; opacity?: number }
  | { kind: "text"; x: number; y: number; text: string; size: number; fill: string };

/**
 * How bright a colour is, 0 to 1.
 *
 * Rec. 601 luma, which is the cheap one and the right one for "can this be
 * read": the eye weights green far above blue, and an equal-weight average
 * calls a saturated blue as readable as a yellow.
 */
export function luma(colour: string): number {
  const hex = colour.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Roughly how wide this label will be, in its own units.
 *
 * Per character rather than one average width for all of them, because the
 * plate behind a label is drawn to this number and the average is wrong in a
 * way you can see: "fixed in 1.2s" is mostly narrow letters and a dot, so a
 * flat estimate left a finger of empty plate hanging off the end of it.
 *
 * Still an estimate — the interface face is proportional and nothing here
 * measures it — but one that is wrong by a hair rather than by a word.
 */
function labelWidth(text: string, size: number): number {
  let units = 0;
  for (const ch of text) {
    if ("iljtfIr.,:;'`!|[]()-".includes(ch)) units += 0.32;
    else if ("mwMW@".includes(ch)) units += 0.88;
    else if (ch === " ") units += 0.28;
    else if (ch >= "A" && ch <= "Z") units += 0.65;
    else units += 0.54;
  }
  return units * size;
}

/**
 * How far an arrow bows off the straight line, as a fraction of its length.
 *
 * Enough to read as drawn rather than as a diagram's connector, and not so
 * much that it stops pointing. A straight line between two points is the thing
 * every tool draws by default and the thing that makes an annotation look like
 * it was generated; a slight bow is most of what makes one look placed.
 */
const BOW = 0.13;

/**
 * Everything one mark draws, in the coordinates of the box it sits in.
 *
 * `area` is where the picture is actually drawn — not the pane, since a
 * picture rarely has its pane's shape — and the mark's own fractions are
 * measured against that.
 */
export function shapesFor(mark: Mark, area: { x: number; y: number; w: number; h: number }): Shape[] {
  const a = { x: area.x + mark.x * area.w, y: area.y + mark.y * area.h };
  const b = { x: area.x + mark.x2 * area.w, y: area.y + mark.y2 * area.h };
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);

  /*
   * One weight for the whole set, from the drawn size.
   *
   * Marks on a small picture should not be hairlines and marks on a large one
   * should not be slabs, and a weight chosen per mark makes a page of
   * annotations look like several people drew it.
   */
  const weight = Math.max(2, Math.min(Math.min(area.w, area.h) * 0.0075, 10));

  /*
   * A dark edge under every mark, at low opacity.
   *
   * A screenshot is an uncontrolled background: a red box is invisible on a
   * red error state, and white text disappears into a white panel. A soft dark
   * outline underneath costs nothing on a dark background and saves the mark
   * on a light one. It is drawn first and wider, so it reads as a shadow
   * rather than as a second outline.
   */
  const halo = (shape: Shape): Shape[] => {
    if (shape.kind === "rect") {
      return [{ ...shape, stroke: "#000000", width: (shape.width ?? weight) * 2.1, opacity: 0.22, fill: undefined }, shape];
    }
    if (shape.kind === "path" && shape.stroke) {
      return [{ ...shape, stroke: "#000000", width: (shape.width ?? weight) * 2.1, opacity: 0.22, fill: undefined }, shape];
    }
    return [shape];
  };

  if (mark.kind === "box") {
    return halo({ kind: "rect", x: left, y: top, w, h, r: weight * 1.8, stroke: mark.colour, width: weight });
  }

  if (mark.kind === "highlight") {
    return [{ kind: "rect", x: left, y: top, w, h, r: weight, fill: mark.colour, opacity: 0.34 }];
  }

  if (mark.kind === "arrow") {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < weight * 2) return [];

    const ux = dx / length;
    const uy = dy / length;
    // The control point, pushed off the line along its own normal, so the bow
    // stays proportional whatever the arrow's length or angle.
    const cx = (a.x + b.x) / 2 - uy * length * BOW;
    const cy = (a.y + b.y) / 2 + ux * length * BOW;

    /*
     * The head is angled to the curve's own tangent, not to the straight line
     * between the ends, so it points where the arrow is actually travelling.
     * For a quadratic that tangent is simply the tip minus the control point.
     */
    const tx = b.x - cx;
    const ty = b.y - cy;
    const tl = Math.hypot(tx, ty) || 1;
    const hx = tx / tl;
    const hy = ty / tl;

    const head = Math.max(weight * 3.2, Math.min(length * 0.26, weight * 8));
    const halfW = head * 0.46;
    // Where the shaft stops: the notch in the back of the head, so no stroke
    // shows through the fill.
    const backX = b.x - hx * head * 0.62;
    const backY = b.y - hy * head * 0.62;

    /*
     * The shaft is the curve cut short at that notch, by subdividing it rather
     * than by drawing to a point beside it. De Casteljau at t gives the first
     * half exactly: control becomes the control lerped from the start, end
     * becomes the point on the curve. Drawing to an off-curve point instead
     * puts a visible kink where the shaft meets the head.
     */
    const t = Math.max(0.08, 1 - (head * 0.62) / length);
    const c1x = a.x + (cx - a.x) * t;
    const c1y = a.y + (cy - a.y) * t;
    const ex = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x;
    const ey = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y;

    const shaft: Shape = {
      kind: "path",
      d: `M ${r(a.x)} ${r(a.y)} Q ${r(c1x)} ${r(c1y)} ${r(ex)} ${r(ey)}`,
      stroke: mark.colour,
      width: weight,
      round: true,
    };

    /*
     * A swept head: tip, two barbs, and a notch cut back between them. A plain
     * isoceles triangle is what every default arrowhead is and it reads as a
     * shape stuck on the end of a line; the notch is most of what makes one
     * read as an arrow.
     */
    const px = -hy;
    const py = hx;
    const headPath = [
      `M ${r(b.x)} ${r(b.y)}`,
      `L ${r(b.x - hx * head + px * halfW)} ${r(b.y - hy * head + py * halfW)}`,
      `L ${r(backX)} ${r(backY)}`,
      `L ${r(b.x - hx * head - px * halfW)} ${r(b.y - hy * head - py * halfW)}`,
      "Z",
    ].join(" ");

    return [
      ...halo(shaft),
      { kind: "path", d: headPath, fill: "#000000", opacity: 0.22 },
      { kind: "path", d: headPath, fill: mark.colour },
    ];
  }

  const text = (mark.text ?? "").trim();
  if (!text) return [];

  /*
   * Text sits on a dark plate, not on a block of its own colour.
   *
   * The first version filled the chip with the mark's colour and put black or
   * white ink on it, which is correct, legible, and looks like a sticker
   * somebody slapped on the screenshot — a solid white slab over the picture
   * is the thing you see before you read the word on it.
   *
   * A dark translucent plate behind the text is what a caption looks like.
   * It hugs the words rather than claiming a rectangle, the picture still
   * shows through it, and the label keeps its own colour, which is what ties
   * it to the arrow or the box it belongs to.
   */
  const size = Math.max(12, Math.min(Math.min(area.w, area.h) * 0.045, 44));
  const padX = size * 0.42;
  const padY = size * 0.26;
  const chipW = labelWidth(text, size) + padX * 2;
  const chipH = size + padY * 2;

  return [
    { kind: "rect", x: a.x, y: a.y, w: chipW, h: chipH, r: chipH * 0.3, fill: "#0B0D11", opacity: 0.66 },
    {
      kind: "text",
      x: a.x + padX,
      y: a.y + padY + size * 0.78,
      text,
      size,
      // The mark's own colour, unless it is too dark to read on the plate, in
      // which case the plate wins and the text goes white.
      fill: luma(mark.colour) < 0.3 ? "#FFFFFF" : mark.colour,
    },
  ];
}

/** Trimmed to a sane number of decimals, so the path strings stay short. */
function r(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Marks moved to follow a crop.
 *
 * Normalised coordinates are a fraction of the image, so cutting the image
 * changes what every fraction refers to. A mark whose subject was cropped away
 * is dropped rather than clamped to an edge: an arrow pointing at nothing,
 * parked against the border, is worse than no arrow.
 */
export function remap(marks: Mark[] | undefined, rect: Rect, from: { w: number; h: number }): Mark[] | undefined {
  if (!marks?.length) return marks;

  const moved = marks
    .map((mark) => ({
      ...mark,
      x: (mark.x * from.w - rect.x) / rect.w,
      y: (mark.y * from.h - rect.y) / rect.h,
      x2: (mark.x2 * from.w - rect.x) / rect.w,
      y2: (mark.y2 * from.h - rect.y) / rect.h,
    }))
    // Still at least partly inside what was kept.
    .filter((mark) => {
      const b = boundsOf(mark);
      return b.x + b.w > 0 && b.y + b.h > 0 && b.x < 1 && b.y < 1;
    });

  return moved.length ? moved : undefined;
}

/**
 * Paint a rectangle of the picture out, permanently.
 *
 * Not a mark, and deliberately not drawn like one. A black box laid over an
 * image in the export is a covering, not a redaction: the picture underneath
 * is still in the file, and anybody who opens it recovers whatever was
 * supposedly hidden. That is the single most reported failure of every tool
 * that has ever offered this, and it has leaked real secrets.
 *
 * So this re-encodes the raster with the area filled in, and the pixels that
 * were there are gone. Solid fill rather than a blur or a pixelation, because
 * both of those are reversible in principle — a pixelated screenshot of
 * monospaced text has been recovered by brute force more than once — and the
 * point of this button is that the thing underneath cannot be got back.
 *
 * The undo is `Revert`, which puts back the image as it arrived. That is a
 * deliberate trade: an edit that can be undone *in the file* is not a
 * redaction.
 */
export async function redact(shot: Shot, areas: Rect[]): Promise<Shot | null> {
  if (!areas.length) return shot;

  const img = await loadImage(shot.src);
  if (!img) return null;

  const canvas = document.createElement("canvas");
  canvas.width = sane(shot.w);
  canvas.height = sane(shot.h);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#101114";
  for (const area of areas) {
    ctx.fillRect(Math.round(area.x), Math.round(area.y), Math.round(area.w), Math.round(area.h));
  }

  return {
    ...shot,
    src: canvas.toDataURL("image/png"),
    original: shot.original ?? { src: shot.src, w: shot.w, h: shot.h },
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
