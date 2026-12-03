import type { Shot } from "./snippet";

/**
 * Cropping and trimming a screenshot.
 *
 * Both of these change the raster rather than annotating it: the result is a
 * new data URL with the removed pixels genuinely gone. That matters more than
 * it sounds. A crop expressed as a viewBox leaves the whole original inside
 * the exported SVG, so anybody who opens the file gets back everything that
 * was supposedly cropped away, which for a screenshot of a dashboard is a
 * quiet way to leak the rest of the dashboard.
 *
 * The one thing kept is a copy of what was there before, so the crop can be
 * undone inside the editor. That copy never reaches an export.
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

/** Where `trimRect` would cut this shot, or null if nowhere useful. */
export async function findTrim(shot: Shot): Promise<Rect | null> {
  const data = await pixels(shot.src, shot.w, shot.h);
  return data ? trimRect(data) : null;
}

/**
 * Cut a shot down to `rect`, in the image's own pixels.
 *
 * The original is kept on the result so the editor can put it back. It is a
 * field on the shot rather than a separate undo entry because a crop survives
 * everything else a person does afterwards, and "undo twelve times to get my
 * image back" is not an answer.
 */
export async function cropShot(shot: Shot, rect: Rect): Promise<Shot | null> {
  const img = await load(shot.src);
  if (!img) return null;

  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const w = Math.max(1, Math.min(Math.round(rect.w), shot.w - x));
  const h = Math.max(1, Math.min(Math.round(rect.h), shot.h - y));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);

  return {
    ...shot,
    src: canvas.toDataURL("image/png"),
    w,
    h,
    // Only the first crop records an original; cropping twice should still
    // restore the picture that was pasted, not the previous crop.
    original: shot.original ?? { src: shot.src, w: shot.w, h: shot.h },
  };
}

/** The shot as it arrived, if it has been cropped since. */
export function uncropped(shot: Shot): Shot | null {
  if (!shot.original) return null;
  return { ...shot, src: shot.original.src, w: shot.original.w, h: shot.original.h, original: undefined };
}
