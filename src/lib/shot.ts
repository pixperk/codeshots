import type { Shot } from "./snippet";

/**
 * Turning a dropped or pasted image into something the renderer can draw.
 *
 * Read in the tab and never uploaded, the same promise the code half makes.
 * A data URL rather than an object URL, because the picture has to survive
 * being handed to the exporter, inlined into an SVG and drawn onto a canvas,
 * and an object URL is tied to the document that made it.
 */

/** What a browser will reliably decode and re-encode. */
const KINDS = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];

/**
 * The most a screenshot may weigh.
 *
 * It becomes base64 inside the SVG, which is a third larger again, and that
 * string is held in memory, re-parsed on every render and handed to the
 * canvas on every export. Past about eight megabytes the editor stops feeling
 * immediate, and no screenshot anybody wants to share is that large.
 */
const MAX_BYTES = 8 * 1024 * 1024;

export type ShotError = "type" | "size" | "unreadable";

export async function shotFromFile(file: File): Promise<Shot | ShotError> {
  if (!KINDS.includes(file.type)) return "type";
  if (file.size > MAX_BYTES) return "size";

  try {
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("unreadable"));
      reader.readAsDataURL(file);
    });

    // The natural size, because the window is drawn to the image's own shape
    // rather than the image being squeezed into a shape chosen for it.
    const { width, height } = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("unreadable"));
      img.src = src;
    });

    if (width < 1 || height < 1) return "unreadable";

    return {
      src,
      w: width,
      h: height,
      // The file's own name is the only description anybody has given it, and
      // it is better than "image" for somebody listening rather than looking.
      alt: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Screenshot",
    };
  } catch {
    return "unreadable";
  }
}

/** The first image on a clipboard or a drop, if there is one. */
export function imageFrom(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of Array.from(data.files)) {
    if (item.type.startsWith("image/")) return item;
  }
  return null;
}

export function shotProblem(err: ShotError): string {
  switch (err) {
    case "type":
      return "That is not an image Codeshots can read. PNG, JPEG, WebP, GIF and AVIF all work.";
    case "size":
      return "That image is over 8 MB. Anything that large stops the editor feeling immediate.";
    default:
      return "That image could not be read.";
  }
}
