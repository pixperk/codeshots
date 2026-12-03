import type { RenderInput } from "./svg";
import { renderSvg } from "./svg";

/**
 * Turning a rendered SVG into something a person can use.
 *
 * Raster export goes SVG -> `<img>` -> `<canvas>`, which is the one path where
 * the browser's own text shaper does the drawing. That matters: the PNG is
 * typeset by the same engine that drew the preview, so there is no second
 * layout to disagree with the first. Fonts are inlined as base64 before the
 * handover because a canvas will not fetch a font for an image it is given.
 */

const fontCache = new Map<string, Promise<string>>();

/** Fetch a woff2 and return it base64-encoded, cached for the session. */
export function loadFontBase64(url: string): Promise<string> {
  const hit = fontCache.get(url);
  if (hit) return hit;

  const p = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`font ${url}: ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < buf.length; i += CHUNK) {
      binary += String.fromCharCode(...buf.subarray(i, i + CHUNK));
    }
    return btoa(binary);
  })();

  fontCache.set(url, p);
  return p;
}

export type ExportFormat = "png" | "jpeg" | "webp" | "svg";

export type ExportRequest = {
  input: RenderInput;
  format: ExportFormat;
  /** Pixel multiplier for raster formats. */
  scale: number;
  transparent: boolean;
};

export type ExportResult = { blob: Blob; width: number; height: number; filename: string };

const MIME: Record<Exclude<ExportFormat, "svg">, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export async function exportSnippet(req: ExportRequest): Promise<ExportResult> {
  const transparent = req.transparent || req.input.snippet.background === "none";

  const { svg, width, height } = await renderSvg(req.input, {
    embedFonts: true,
    loadFont: loadFontBase64,
    transparent,
  });

  const name = filenameFor(req);

  if (req.format === "svg") {
    return {
      blob: new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      width,
      height,
      filename: name,
    };
  }

  const scale = clampScale(req.scale, width, height);
  const bitmap = await rasterise(svg, width, height, scale, req.format === "jpeg");
  const blob = await canvasToBlob(bitmap, MIME[req.format]);

  return { blob, width: bitmap.width, height: bitmap.height, filename: name };
}

/** Canvas has a hard area limit; past it the draw silently yields a blank. */
function clampScale(scale: number, w: number, h: number): number {
  const MAX_AREA = 16_000_000;
  const MAX_EDGE = 8192;
  let s = scale;
  while (s > 1 && (w * s * (h * s) > MAX_AREA || w * s > MAX_EDGE || h * s > MAX_EDGE)) {
    s -= 1;
  }
  return Math.max(1, s);
}

async function rasterise(
  svg: string,
  width: number,
  height: number,
  scale: number,
  opaque: boolean,
): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));

  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("the browser could not read the rendered SVG"));
      img.src = url;
    });
    // Safari resolves `onload` before the embedded fonts are applied.
    if (typeof img.decode === "function") {
      await img.decode().catch(() => {});
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d canvas available in this browser");

    if (opaque) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("export produced no data"))),
      mime,
      mime === "image/jpeg" ? 0.94 : undefined,
    );
  });
}

function filenameFor(req: ExportRequest): string {
  const snippet = req.input.snippet;
  // A screenshot is named after itself, not after a code pane that is not
  // being drawn. Saving a picture of a dashboard as `retry.png` is the kind of
  // small wrongness nobody reports and everybody has to rename by hand.
  /*
   * Named after the first pane, whatever that pane holds.
   *
   * A composition that is only a screenshot is named after the screenshot,
   * which is the whole point: a pasted picture of somebody's dashboard used to
   * download as `retry.ts.png`, after a code pane that was not being drawn.
   * One with code first is named after the code, because that is the subject
   * and the picture beside it is the illustration.
   */
  const first = snippet.panes[0];
  const title = (first?.shot?.alt || first?.title || snippet.title).trim();
  const stem =
    (title ? title.replace(/\.[^.]+$/, "") : (snippet.panes[0]?.lang ?? "snippet"))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "snippet";
  return `${stem}.${req.format === "jpeg" ? "jpg" : req.format}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  // Revoking immediately cancels the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type CopyOutcome = "copied" | "unsupported" | "failed";

/**
 * Put a PNG on the clipboard.
 *
 * Firefox has no image clipboard write, and every browser rejects the write
 * unless it happens in the same task as the click — so the blob is handed to
 * the clipboard inside a promise the API resolves itself, rather than awaited
 * first.
 */
export async function copyImageToClipboard(blobPromise: Promise<Blob>): Promise<CopyOutcome> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    return "unsupported";
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
    return "copied";
  } catch {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": await blobPromise })]);
      return "copied";
    } catch {
      return "failed";
    }
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export type SaveOutcome = "shared" | "downloaded" | "cancelled";

/**
 * Put the finished picture somewhere the person can keep it.
 *
 * On a desktop that means a download, and `downloadBlob` has always been the
 * whole story. On a phone it is not: a downloaded file on iOS lands in Files,
 * not in Photos, and getting it from there into the message somebody is
 * writing is several steps in two apps. The share sheet is the route the
 * platform actually provides — Save Image, Messages, Mail, AirDrop, all in one
 * tap — so where it accepts a file, that is what this hands it.
 *
 * `canShare` is checked with the real file rather than for the method's
 * existence: desktop Chrome and Safari both have `navigator.share`, and both
 * refuse files, so asking the wrong question sends a laptop into a sheet it
 * cannot open.
 *
 * Cancelling the sheet is reported as cancelling, not as failing. It is the
 * commonest thing to do with a share sheet you opened by mistake, and the one
 * thing that must not then also download a file.
 */
export async function saveImage(blob: Blob, filename: string): Promise<SaveOutcome> {
  const file = new File([blob], filename, { type: blob.type });

  /*
   * The sheet is for fingers only.
   *
   * macOS Safari supports `navigator.share` with files too, so checking
   * `canShare` alone sent a laptop into a share sheet when the person had
   * asked for a file — and a download is not merely acceptable on a desktop,
   * it is the thing they meant. A pointer-coarse check is the honest question:
   * is a saved file hard to get at from here. On a phone it is, on a desk it
   * is not.
   */
  const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;

  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return "cancelled";
      // Anything else — no transient activation left, no handler for the type
      // — is the sheet failing, not the person declining. The file is still
      // wanted, so fall through to the download that always works.
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}
