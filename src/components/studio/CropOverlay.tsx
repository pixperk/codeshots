"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Rect } from "@/lib/crop";

/**
 * Choosing a rectangle, over the picture itself.
 *
 * Drawn on top of the image rather than in a dialog, because a crop is a
 * judgement about the image and judging it in a second, smaller copy of it is
 * how you crop the wrong thing. Everything here works in the image's own
 * pixels and is converted for display at the last moment, so a crop decided at
 * one zoom is the same crop at another.
 *
 * Table stakes, and all of them are here: eight handles, drag inside to move,
 * the outside dimmed, a live readout in source pixels, arrow keys to nudge,
 * Enter to commit and Escape to clear. The handles have a hit target far
 * larger than they look, because a four-pixel square is not something anybody
 * can hit with a trackpad.
 */

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The smallest crop worth having, in source pixels. */
const MIN = 16;

export function CropOverlay({
  width,
  height,
  initial,
  onRect,
  onCommit,
  onCancel,
}: {
  /** The image's own pixel size. The rectangle is expressed in these. */
  width: number;
  height: number;
  /**
   * Where to start, if not the whole image.
   *
   * Used to open on a rectangle somebody asked for by name — the shape of the
   * screen the picture is going into, say. The overlay is remounted to change
   * it, because the rectangle is the whole of its state.
   */
  initial?: Rect;
  /** The rectangle as it stands, so the toolbar can offer to apply it. */
  onRect?: (rect: Rect) => void;
  onCommit: (rect: Rect) => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<Rect>(initial ?? { x: 0, y: 0, w: width, h: height });

  /** Display pixels to image pixels. */
  const scale = useCallback(() => {
    const el = box.current;
    if (!el) return 1;
    return width / el.getBoundingClientRect().width;
  }, [width]);

  const clamp = useCallback(
    (r: Rect): Rect => {
      const w = Math.max(MIN, Math.min(r.w, width));
      const h = Math.max(MIN, Math.min(r.h, height));
      return {
        w,
        h,
        x: Math.max(0, Math.min(r.x, width - w)),
        y: Math.max(0, Math.min(r.y, height - h)),
      };
    },
    [width, height],
  );

  /**
   * The drag in progress, as the function that ends it.
   *
   * This was a piece of state and an effect that added the window listeners
   * once React had committed it, and it lost pointer moves: a pointer-down
   * followed immediately by fast moves — a flick of a handle, or any automated
   * drag — delivers every one of them before the effect has run, so the
   * rectangle never moved and the crop silently did nothing. Attaching the
   * listeners inside the gesture leaves no such window.
   */
  const stop = useRef<(() => void) | null>(null);

  /*
   * One handler for all nine grab points, told which it is by the element it
   * is on.
   *
   * Not a function per handle and not a curried one either: a curried
   * `start("se")` is *called* during render to produce its handler, which puts
   * the body in render scope as far as React's rules are concerned, and they
   * are right to object, because nothing in render should be touching a ref.
   */
  const begin = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const mode = (e.currentTarget.dataset.handle ?? "move") as Handle | "move";
      e.preventDefault();
      e.stopPropagation();
      stop.current?.();

      // The rectangle as it was when the gesture started, which is what every
      // move during the gesture is measured from.
      const from = rect;
      const startX = e.clientX;
      const startY = e.clientY;

      function move(ev: PointerEvent) {
        const k = scale();
        const dx = (ev.clientX - startX) * k;
        const dy = (ev.clientY - startY) * k;

        if (mode === "move") {
          setRect(clamp({ ...from, x: from.x + dx, y: from.y + dy }));
          return;
        }

        // Each handle moves the edges it names and leaves the others alone.
        let { x, y, w, h } = from;
        if (mode.includes("w")) {
          const nx = Math.min(from.x + dx, from.x + from.w - MIN);
          w = from.x + from.w - nx;
          x = nx;
        }
        if (mode.includes("e")) w = from.w + dx;
        if (mode.includes("n")) {
          const ny = Math.min(from.y + dy, from.y + from.h - MIN);
          h = from.y + from.h - ny;
          y = ny;
        }
        if (mode.includes("s")) h = from.h + dy;

        // Clamped against the image, not just against zero, so a handle
        // dragged past the edge stops at the edge instead of selecting
        // nothing.
        x = Math.max(0, x);
        y = Math.max(0, y);
        setRect(clamp({ x, y, w: Math.min(w, width - x), h: Math.min(h, height - y) }));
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
    [rect, clamp, scale, width, height],
  );

  // A drag interrupted by the editor closing would otherwise leave listeners
  // on the window holding this component alive.
  useEffect(() => () => stop.current?.(), []);

  // Reported outwards rather than kept here, because the Apply button is in
  // the toolbar with the rest of the tool's controls, and a button that cannot
  // see the rectangle cannot know whether there is anything to apply.
  useEffect(() => {
    onRect?.(rect);
  }, [rect, onRect]);

  // Enter commits, Escape clears, arrows nudge. Caught on the window because
  // the overlay covers the picture and there is nothing else to be typing into.
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        /*
         * Escape clears the selection, and only leaves once there is nothing
         * to clear.
         *
         * One key, two jobs, in the order anybody wants them: somebody who has
         * dragged a rectangle they do not like presses Escape to be rid of the
         * rectangle, not to be thrown out of the editor. Pressing it again,
         * with the whole image selected, leaves.
         */
        if (rect.x === 0 && rect.y === 0 && rect.w === width && rect.h === height) {
          onCancel();
          return;
        }
        setRect({ x: 0, y: 0, w: width, h: height });
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        onCommit(rect);
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const by: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const d = by[e.key];
      if (!d) return;
      e.preventDefault();
      setRect((r) => clamp({ ...r, x: r.x + d[0], y: r.y + d[1] }));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [rect, onCommit, onCancel, clamp, width, height]);

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const style = {
    left: pct(rect.x, width),
    top: pct(rect.y, height),
    width: pct(rect.w, width),
    height: pct(rect.h, height),
  };

  return (
    <div ref={box} className="absolute inset-0 z-20 touch-none select-none">
      {/*
       * The dimming is four rectangles around the selection rather than one
       * with a hole in it: a single overlay with `mix-blend` or a mask costs a
       * compositing layer the size of the picture on every pointer move, and
       * this is four cheap divs.
       */}
      <div className="absolute inset-x-0 top-0 bg-void/60" style={{ height: style.top }} />
      <div className="absolute inset-x-0 bottom-0 bg-void/60" style={{ top: `calc(${style.top} + ${style.height})` }} />
      <div className="absolute left-0 bg-void/60" style={{ top: style.top, height: style.height, width: style.left }} />
      <div
        className="absolute right-0 bg-void/60"
        style={{ top: style.top, height: style.height, left: `calc(${style.left} + ${style.width})` }}
      />

      <div
        className="absolute cursor-move outline outline-2 outline-chalk/90"
        style={style}
        data-handle="move"
        onPointerDown={begin}
      >
        {/* Thirds, which is the guide every crop tool draws and the only one
            anybody uses. */}
        <div className="pointer-events-none absolute inset-0 opacity-45" aria-hidden>
          <div className="absolute inset-y-0 left-1/3 w-px bg-chalk/70" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-chalk/70" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-chalk/70" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-chalk/70" />
        </div>

        {HANDLES.map((h) => (
          <button
            key={h}
            type="button"
            aria-label={`Resize from ${h}`}
            data-handle={h}
            onPointerDown={begin}
            className="absolute size-6 cursor-pointer"
            style={{
              // The visible square is 10px; the button is 24px. A handle you
              // cannot hit is not a handle.
              left: h.includes("w") ? "-12px" : h.includes("e") ? "calc(100% - 12px)" : "calc(50% - 12px)",
              top: h.includes("n") ? "-12px" : h.includes("s") ? "calc(100% - 12px)" : "calc(50% - 12px)",
              cursor: `${h}-resize`,
            }}
          >
            <span className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-chalk shadow-[0_0_0_1px_rgba(0,0,0,0.45)]" />
          </button>
        ))}

        {/* The size, in the image's own pixels, which is the number anybody
            cropping to a spec actually needs. */}
        <span
          className={`absolute left-0 rounded bg-void/90 px-1.5 py-0.5 font-mono text-[11px] text-chalk tabular-nums ${
            // Above the rectangle, unless there is no above: a rectangle at
            // the top edge is the state the overlay opens in, and its readout
            // would have been drawn off the picture.
            rect.y / height < 0.08 ? "top-1" : "-top-7"
          }`}
        >
          {Math.round(rect.w)} × {Math.round(rect.h)}
        </span>
      </div>
    </div>
  );
}
