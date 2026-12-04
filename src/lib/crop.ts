import type { Shot } from "./snippet";

/**
 * Editing a screenshot: crop, trim, stretch, turn, mirror.
 *
 * Every one of these changes the raster rather than annotating it: the result
 * is a new data URL with the removed pixels genuinely gone and the new
 * dimensions real. That matters more than it sounds. A crop expressed as a
 * viewBox leaves the whole original inside the exported SVG, so anybody who
 * opens the file gets back everything that was supposedly cropped away, which
 * for a screenshot of a dashboard is a quiet way to leak the rest of the
 * dashboard. A rotation expressed as a transform has the same problem in a
 * different coat: the picture downstream is no longer the picture the person
 * edited, and every frame, lean and reflection would have to be told about the
 * transform to keep agreeing with it.
 *
 * Baking instead means nothing downstream has to know an edit happened. The
 * renderer asks a shot for its `src`, `w` and `h`, and that is all it ever
 * asks.
 *
 * The one thing kept is a copy of the image as it arrived, so every edit can
 * be undone at once. That copy never reaches an export.
 */

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * How different a pixel may be from the border colour and still count as
 * border, per channel, out of 255.
 *
 * Not zero, and the reason is written into the platform: MDN notes that
 * browsers with fingerprinting protection add "random subtle noise" to
 * `getImageData`, so an exact comparison can fail on an image that is
 * genuinely uniform. Anti-aliasing needs the same slack: the one-pixel fringe
 * around a rounded window corner differs from the background by far more than
 * a rounding error.
 *
 * Twelve is loose enough for both and tight enough to stop at real content.
 */
const TOLERANCE = 12;

/**
 * The smallest result worth applying.
 *
 * Trimming two pixels off an image is not a feature, it is a jitter: the
 * picture barely changes and the person is left wondering whether the button
 * did anything.
 */
const MIN_TRIM = 4;

/**
 * The largest side any edit will produce, in pixels.
 *
 * A shot lives in a data URL, and a PNG's size follows its area, so enlarging
 * a 2000px screenshot four times over does not make a better picture: it makes
 * a composition too heavy to hold in memory while the renderer is also holding
 * a rasterised copy of it. Four thousand is past every display anybody is
 * exporting for and still well inside what a canvas will encode.
 */
export const MAX_SIDE = 4096;

/** The smallest side worth having. Below this there is nothing to look at. */
const MIN_SIDE = 16;

/**
 * The content of an image, with uniform border trimmed away.
 *
 * Returns null when there is nothing worth trimming, which covers three real
 * cases: an image that is already tight, an image that is entirely one colour,
 * and an image whose edges are a gradient and therefore match nothing.
 *
 * The scan stops at the first row or column holding a pixel unlike the border,
 * so the work is proportional to how much border there is rather than to the
 * size of the image. A 4K screenshot with a thin border costs a few thousand
 * comparisons.
 */
export function trimRect(data: ImageData, tolerance = TOLERANCE): Rect | null {
  const { width: w, height: h } = data;
  const px = data.data;
  if (w < 2 || h < 2) return null;

  // The top-left pixel is the reference, which is what every implementation of
  // this uses and is right for a screenshot: whatever is in the corner is the
  // background, or there is no border to trim.
  const at = (x: number, y: number) => (y * w + x) * 4;
  const r0 = px[0];
  const g0 = px[1];
  const b0 = px[2];
  const a0 = px[3];

  const matches = (i: number) =>
    Math.abs(px[i] - r0) <= tolerance &&
    Math.abs(px[i + 1] - g0) <= tolerance &&
    Math.abs(px[i + 2] - b0) <= tolerance &&
    Math.abs(px[i + 3] - a0) <= tolerance;

  const rowIsBorder = (y: number) => {
    for (let x = 0; x < w; x++) if (!matches(at(x, y))) return false;
    return true;
  };
  const colIsBorder = (x: number) => {
    for (let y = 0; y < h; y++) if (!matches(at(x, y))) return false;
    return true;
  };

  let top = 0;
  while (top < h && rowIsBorder(top)) top++;
  // Entirely one colour. There is no content to trim down to.
  if (top === h) return null;

  let bottom = h - 1;
  while (bottom > top && rowIsBorder(bottom)) bottom--;

  let left = 0;
  while (left < w && colIsBorder(left)) left++;
  let right = w - 1;
  while (right > left && colIsBorder(right)) right--;

  const rect = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  const removed = w * h - rect.w * rect.h;
  if (removed <= 0 || (w - rect.w < MIN_TRIM && h - rect.h < MIN_TRIM)) return null;
  return rect;
}

/** Read an image back as pixels, so it can be measured. */
async function pixels(src: string, w: number, h: number): Promise<ImageData | null> {
  const img = await load(src);
  if (!img) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  // Told up front, because this canvas exists only to be read from.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  try {
    return ctx.getImageData(0, 0, w, h);
  } catch {
    // A tainted canvas. Cannot happen with a data URL, but the throw is real
    // and losing the editor over a failed trim would not be worth it.
    return null;
  }
}

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Draw a shot into a canvas of a given size and hand back a new shot.
 *
 * Every edit in this file is this function with a different three lines in the
 * middle, which is the point: one place decides how an edit is encoded, what
 * the size limits are, and what gets remembered so it can be undone. An edit
 * that reached for its own canvas would be the one that forgot the original.
 */
async function bake(
  shot: Shot,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, img: HTMLImageElement) => void,
): Promise<Shot | null> {
  const img = await load(shot.src);
  if (!img) return null;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Asked for rather than assumed. Every current browser smooths by default,
  // and the spec lets one not, and the difference on an enlarged screenshot is
  // the difference between soft and chunky.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  draw(ctx, img);

  return {
    ...shot,
    src: canvas.toDataURL("image/png"),
    w: canvas.width,
    h: canvas.height,
    // Only the first edit records an original; editing twice should still
    // restore the picture that was pasted, not the state before the last
    // change.
    original: shot.original ?? { src: shot.src, w: shot.w, h: shot.h },
  };
}

/** A size that is inside the limits, rounded to whole pixels. */
export function sane(side: number): number {
  return Math.max(MIN_SIDE, Math.min(MAX_SIDE, Math.round(side) || MIN_SIDE));
}

/** Where `trimRect` would cut this shot, or null if nowhere useful. */
export async function findTrim(shot: Shot): Promise<Rect | null> {
  const data = await pixels(shot.src, shot.w, shot.h);
  return data ? trimRect(data) : null;
}

/** Cut a shot down to `rect`, in the image's own pixels. */
export function cropShot(shot: Shot, rect: Rect): Promise<Shot | null> {
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const w = Math.max(1, Math.min(Math.round(rect.w), shot.w - x));
  const h = Math.max(1, Math.min(Math.round(rect.h), shot.h - y));
  return bake(shot, w, h, (ctx, img) => {
    ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  });
}

/**
 * Redraw a shot at a given size and angle in one pass.
 *
 * One pass, not a resize followed by a rotation, because each pass is a
 * re-encode and a resample: doing it twice costs a visible amount of sharpness
 * on text, and a screenshot is mostly text. So the editor collects a stretch
 * and a turn as one intention and bakes them together.
 *
 * At anything but a quarter turn the result has to grow to hold its own
 * corners, and the wedges left in them are transparent. That is the honest
 * answer and the only one that loses nothing: the alternative keeps the
 * original size and cuts the corners off the picture.
 */
export type Transform = {
  /** Target size in the image's own pixels, before rotation. */
  w: number;
  h: number;
  /** Clockwise degrees. Anything but a multiple of 90 leaves clear corners. */
  angle: number;
  mirrorX?: boolean;
  mirrorY?: boolean;
};

export function transformShot(shot: Shot, { w, h, angle, mirrorX, mirrorY }: Transform): Promise<Shot | null> {
  const tw = sane(w);
  const th = sane(h);
  const a = ((angle % 360) + 360) % 360;
  if (tw === shot.w && th === shot.h && a === 0 && !mirrorX && !mirrorY) return Promise.resolve(shot);

  /*
   * A stretch changes the proportions, so it grows rather than shrinks.
   *
   * Dragging an edge inwards used to resample the picture down to the new
   * size, and a picture resampled down and then drawn back up into its pane
   * comes out visibly soft — the person asked for a different shape and got a
   * blurrier image. The shape is a ratio, and the same ratio can be reached by
   * growing the other side instead, which throws nothing away.
   *
   * So the result is scaled up until its longest side is at least what it was,
   * within the overall limit. Dragging inwards and outwards now differ only in
   * which side ends up longer, which is all they ever meant.
   */
  const longest = Math.max(shot.w, shot.h);
  const grow = Math.min(
    Math.max(1, longest / Math.max(1, Math.max(tw, th))),
    MAX_SIDE / Math.max(1, Math.max(tw, th)),
  );
  const fw = Math.round(tw * grow);
  const fh = Math.round(th * grow);

  const rad = (a * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  // The bounding box of a rotated rectangle. At 0 and 180 this is the
  // rectangle itself; at 90 and 270 it is the rectangle with its sides
  // swapped; in between it is larger than both.
  let outW = fw * cos + fh * sin;
  let outH = fw * sin + fh * cos;

  // Scaled down together if the diagonal has pushed a side past the limit, so
  // a turn never silently changes the proportions.
  const shrink = Math.min(1, MAX_SIDE / Math.max(outW, outH));
  outW = Math.round(outW * shrink);
  outH = Math.round(outH * shrink);

  return bake(shot, outW, outH, (ctx, img) => {
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate(rad);
    // After the rotation, so a mirror means what it says on screen: across
    // the picture as you are looking at it, not across its original axes.
    ctx.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
    ctx.drawImage(img, 0, 0, shot.w, shot.h, (-fw * shrink) / 2, (-fh * shrink) / 2, fw * shrink, fh * shrink);
  });
}

/** The shot as it arrived, if it has been edited since. */
export function asArrived(shot: Shot): Shot | null {
  if (!shot.original) return null;
  return { ...shot, src: shot.original.src, w: shot.original.w, h: shot.original.h, original: undefined };
}
