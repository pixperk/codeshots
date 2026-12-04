"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Stretching the picture by dragging its edges.
 *
 * The same eight grab points as a crop, doing the opposite job: a crop decides
 * what to keep, this decides what shape it is. Dragging is the only honest way
 * to offer it, because the question being answered is "does this now fit",
 * which is a thing you look at rather than a number you know. The width and
 * height fields this replaced required somebody to work out what number would
 * make a 704-wide screenshot sit in a 19.5:9 screen, and then type it.
 *
 * Everything is reported in the image's own pixels. The caller supplies how
 * many display pixels one image pixel currently occupies, which is the only
 * thing this needs to know about where it has been drawn.
 */

type Edge = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const EDGES: Edge[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function StretchHandles({
  size,
  perPixel,
  angle,
  onSize,
}: {
  /** The picture's size in its own pixels, as the draft currently stands. */
  size: { w: number; h: number };
  /** Display pixels per image pixel, on each axis. */
  perPixel: { x: number; y: number };
  /** How far the picture has been turned, clockwise, in degrees. */
  angle: number;
  /** The new size in image pixels, absolute, with proportions already settled. */
  onSize: (size: { w: number; h: number }) => void;
}) {
  const stop = useRef<(() => void) | null>(null);

  const begin = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const mode = (e.currentTarget.dataset.edge ?? "se") as Edge;
      e.preventDefault();
      e.stopPropagation();
      stop.current?.();

      const from = size;
      const pp = perPixel;
      const rad = (angle * Math.PI) / 180;
      const startX = e.clientX;
      const startY = e.clientY;

      function move(ev: PointerEvent) {
        /*
         * Turned back into the picture's own axes before anything is decided.
         *
         * The handles turn with the picture, so on a picture lying on its
         * side the handle marked east is pointing down the screen. Projecting
         * the drag onto the picture's axes is what makes the edge you grabbed
         * follow your hand rather than the one at right angles to it.
         */
        const sx = (ev.clientX - startX) / (pp.x || 1);
        const sy = (ev.clientY - startY) / (pp.y || 1);

        /*
         * One pixel of drag, one pixel of width.
         *
         * It was two, on the geometric argument that a centred picture grows
         * at both ends so the edge under the cursor only moves half as far as
         * the width changes. True, and it felt broken: a small drag moved the
         * size about three times further than the hand, and on a large picture
         * scaled down into a small pane that is a great many image pixels for
         * a short movement. Matching the hand beats matching the geometry when
         * the two disagree.
         */
        const dx = sx * Math.cos(rad) + sy * Math.sin(rad);
        const dy = -sx * Math.sin(rad) + sy * Math.cos(rad);

        let w = from.w;
        let h = from.h;
        if (mode.includes("e")) w = from.w + dx;
        if (mode.includes("w")) w = from.w - dx;
        if (mode.includes("s")) h = from.h + dy;
        if (mode.includes("n")) h = from.h - dy;

        /*
         * A corner keeps the proportions unless Shift says otherwise, which is
         * the arrangement every editor uses and the one people's hands already
         * know. An edge is a stretch by definition: that is what it is for.
         *
         * The scale is taken against the size this gesture started at, which
         * is the only size that stays still while it runs. Measuring it
         * against the live draft instead compounds — every move multiplies the
         * result of the last one — and a corner dragged a short way shot
         * straight to the size limit.
         */
        if (mode.length === 2 && !ev.shiftKey) {
          const by = Math.abs(w / from.w - 1) > Math.abs(h / from.h - 1) ? w / from.w : h / from.h;
          w = from.w * by;
          h = from.h * by;
        }

        onSize({ w, h });
      }

      function end() {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        stop.current = null;
      }

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      stop.current = end;
    },
    [size, perPixel, angle, onSize],
  );

  useEffect(() => () => stop.current?.(), []);

  return (
    <div className="absolute inset-0 z-20 touch-none select-none">
      <div className="absolute inset-0 outline outline-2 outline-mark/80" aria-hidden />
      {EDGES.map((edge) => (
        <button
          key={edge}
          type="button"
          aria-label={`Stretch from ${edge}`}
          data-edge={edge}
          onPointerDown={begin}
          className="absolute size-6 cursor-pointer"
          style={{
            left: edge.includes("w") ? "-12px" : edge.includes("e") ? "calc(100% - 12px)" : "calc(50% - 12px)",
            top: edge.includes("n") ? "-12px" : edge.includes("s") ? "calc(100% - 12px)" : "calc(50% - 12px)",
            cursor: `${edge}-resize`,
          }}
        >
          <span className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mark shadow-[0_0_0_1.5px_rgba(255,255,255,0.9)]" />
        </button>
      ))}
    </div>
  );
}
