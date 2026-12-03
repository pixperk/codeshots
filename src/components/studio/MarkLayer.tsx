"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Mark, type MarkKind, boundsOf, newMark, shapesFor } from "@/lib/annotate";

/**
 * Drawing on the picture, and moving what has been drawn.
 *
 * Marks are kept as fractions of the image, so everything here converts at the
 * edges: a pointer position becomes a fraction on the way in, and a fraction
 * becomes a position on the way out. Nothing in between knows how big the
 * picture is on screen, which is what lets a mark drawn at one zoom sit in the
 * same place at another and in the export.
 *
 * What it draws is deliberately close to what the renderer draws, rather than
 * a stand-in for it: the same arrowhead geometry, the same weight rule, the
 * same multiply blend on a highlight. Two drawings of one thing will drift,
 * and the cost of drift here is somebody placing a mark against a preview that
 * lied to them.
 */

export function MarkLayer({
  marks,
  kind,
  colour,
  selected,
  onSelect,
  onCreate,
  onMove,
  redacting,
  onRedact,
  width,
  height,
}: {
  marks: Mark[];
  /** What a drag on empty space will draw. */
  kind: MarkKind;
  colour: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (mark: Mark) => void;
  onMove: (id: string, dx: number, dy: number) => void;
  /** Redaction draws a rectangle and burns it into the picture. */
  redacting: boolean;
  onRedact: (area: { x: number; y: number; w: number; h: number }) => void;
  /** The picture's drawn size, so the marks are drawn at the same scale. */
  width: number;
  height: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Mark | null>(null);
  /** Detaches whatever gesture is running, in case another starts. */
  const stop = useRef<(() => void) | null>(null);

  /** A pointer position as a fraction of the picture. */
  const fractionOf = useCallback((e: { clientX: number; clientY: number }) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  }, []);

  const begin = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      stop.current?.();

      const moving = e.currentTarget.dataset.mark;
      const start = fractionOf(e);

      if (moving) {
        onSelect(moving);
        let last = start;
        const move = (ev: PointerEvent) => {
          const now = fractionOf(ev);
          onMove(moving, now.x - last.x, now.y - last.y);
          last = now;
        };
        const end = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          stop.current = null;
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        stop.current = end;
        return;
      }

      onSelect(null);
      const made = newMark(redacting ? "box" : kind, colour, start.x, start.y);
      setDraft(made);

      const move = (ev: PointerEvent) => {
        const now = fractionOf(ev);
        setDraft((d) => (d ? { ...d, x2: now.x, y2: now.y } : d));
      };
      const detach = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        stop.current = null;
      };

      function end(ev: PointerEvent) {
        detach();

        const now = fractionOf(ev);
        const finished = { ...made, x2: now.x, y2: now.y };
        setDraft(null);

        const b = boundsOf(finished);
        if (redacting) {
          // A redaction has to be an area. A stray click is not one, and
          // burning a one-pixel hole in somebody's screenshot on a misclick is
          // not a thing to do with an operation that cannot be undone.
          if (b.w > 0.01 && b.h > 0.01) onRedact(b);
          return;
        }
        // Text is placed with a click; everything else needs a drag worth
        // keeping, so a click that drew nothing leaves nothing behind.
        if (kind === "text" || b.w > 0.01 || b.h > 0.01) onCreate(finished);
      }

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      stop.current = detach;
    },
    [fractionOf, kind, colour, redacting, onCreate, onMove, onRedact, onSelect],
  );

  useEffect(() => () => stop.current?.(), []);

  const shown = draft ? [...marks, draft] : marks;

  return (
    <div ref={box} className="absolute inset-0 z-20 cursor-crosshair touch-none select-none" onPointerDown={begin}>
      {/*
       * Drawn in the overlay's own pixels, through the same geometry the
       * renderer uses.
       *
       * The first version drew into a square 0-100 space stretched to fit,
       * which distorts every stroke and every arrowhead the moment the picture
       * is not square — so the preview disagreed with the export about the
       * shape of the thing being placed.
       */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`}
        aria-hidden
      >
        {shown.flatMap((mark) =>
          shapesFor(redacting && mark === draft ? { ...mark, colour: "#101114" } : mark, {
            x: 0,
            y: 0,
            w: Math.max(1, width),
            h: Math.max(1, height),
          }).map((shape, i) => {
            const key = `${mark.id}-${i}`;
            if (shape.kind === "text") {
              return (
                <text
                  key={key}
                  x={shape.x}
                  y={shape.y}
                  fill={shape.fill}
                  fontSize={shape.size}
                  fontWeight={600}
                  className="font-sans"
                >
                  {shape.text}
                </text>
              );
            }
            if (shape.kind === "rect") {
              return (
                <rect
                  key={key}
                  x={shape.x}
                  y={shape.y}
                  width={shape.w}
                  height={shape.h}
                  rx={shape.r}
                  fill={shape.fill ?? "none"}
                  stroke={shape.stroke}
                  strokeWidth={shape.width}
                  opacity={shape.opacity}
                />
              );
            }
            return (
              <path
                key={key}
                d={shape.d}
                fill={shape.fill ?? "none"}
                stroke={shape.stroke}
                strokeWidth={shape.width}
                strokeLinecap={shape.round ? "round" : undefined}
                strokeLinejoin={shape.round ? "round" : undefined}
                opacity={shape.opacity}
              />
            );
          }),
        )}
      </svg>

      {/*
       * The grab targets, as HTML over the drawing.
       *
       * Separate from the shapes because an arrow is a thin curve and a
       * highlight is a translucent fill, and neither is something anybody can
       * reliably hit. A rectangle over each mark's bounds is.
       */}
      {marks.map((mark) => {
        const b = boundsOf(mark);
        return (
          <button
            key={mark.id}
            type="button"
            data-mark={mark.id}
            aria-label={`Move the ${mark.kind}`}
            onPointerDown={begin}
            className={`absolute cursor-move rounded-[3px] ${
              mark.id === selected ? "outline outline-1 outline-chalk/80 outline-dashed" : ""
            }`}
            style={{
              left: `${Math.min(b.x, 1) * 100}%`,
              top: `${Math.min(b.y, 1) * 100}%`,
              // A minimum, so a target never collapses to nothing: a text mark
              // has no width at all until it has been typed into.
              width: `max(${b.w * 100}%, 30px)`,
              height: `max(${b.h * 100}%, 26px)`,
            }}
          />
        );
      })}
    </div>
  );
}
