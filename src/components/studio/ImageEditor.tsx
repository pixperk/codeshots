"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CropOverlay } from "./CropOverlay";
import { MarkLayer } from "./MarkLayer";
import { StretchHandles } from "./StretchHandles";
import { MARK_COLOURS, type Mark, type MarkKind, redact, remap } from "@/lib/annotate";
import { type Rect, type Transform, asArrived, cropShot, findTrim, sane, transformShot } from "@/lib/crop";
import type { Device, ShellColors } from "@/lib/frames";
import type { Metrics } from "@/lib/render/layout";
import type { Shot, ShotFit } from "@/lib/snippet";

/**
 * Editing the image itself, away from everything that frames it.
 *
 * The first version of this put a crop rectangle straight onto the canvas,
 * over the device screen the screenshot was filling, and it was wrong in two
 * ways at once. The small one is that a shell, a lean and a reflection are a
 * lot of furniture to judge a crop through. The large one is that it did not
 * even describe the right rectangle: a screenshot set to fill its screen is
 * drawn with `slice`, so parts of it sit outside the window, and a rectangle
 * drawn on the window therefore named different pixels than the ones under the
 * cursor. Leaning the device made it worse, because then the window was not
 * even axis-aligned.
 *
 * So editing happens here instead, on the picture at its own proportions: no
 * stage, no shadow, no lean. What you are dragging is the image.
 *
 * The device is still drawn, as a guide over the top rather than a frame
 * around the outside, because the question people actually have is "does this
 * fit the phone", and that is not answerable from a picture with no phone
 * anywhere near it. It is translucent and the picture is at full strength
 * under it: the part being lost is exactly the part you most need to see.
 *
 * One tool is active at a time and only that tool's controls are on screen.
 * Both tools are dragged rather than typed. The row of equally weighted text
 * links this replaced asked somebody to read six options before doing one
 * thing, and the number fields after it asked them to work out which number
 * makes a 704-wide screenshot sit in a 19.5:9 screen.
 */

type Tool = "crop" | "transform" | "mark";

const TOOLS: Array<{ id: Tool; label: string; hint: string }> = [
  { id: "crop", label: "Crop", hint: "Drag a rectangle, then press Apply" },
  { id: "transform", label: "Stretch and turn", hint: "Drag the edges. Corners keep the proportions; hold Shift to stretch" },
  { id: "mark", label: "Mark up", hint: "Drag to draw. Click a mark to move or remove it" },
];

/** What a drag draws. Redaction is last, because it cannot be undone. */
const MARK_KINDS: Array<{ id: MarkKind | "redact"; label: string }> = [
  { id: "box", label: "Box" },
  { id: "arrow", label: "Arrow" },
  { id: "text", label: "Text" },
  { id: "highlight", label: "Highlight" },
  { id: "redact", label: "Redact" },
];

/** A rectangle in the composition's own pixels. */
type Box = { x: number; y: number; w: number; h: number };

/**
 * The device the picture is going into, as the layout actually computed it.
 *
 * Taken from the renderer's own metrics rather than re-derived from the
 * device's published fractions, because a guide that disagrees with the
 * picture by a title bar is worse than no guide: it is confidently wrong about
 * the one number somebody opened it to find out.
 */
export type FrameGuide = {
  metrics: Metrics;
  /** Null with no device, where the window itself is the thing to fit into. */
  device: Device | null;
  shell: ShellColors;
  /** Which pane holds the picture being edited. */
  paneId: string;
};

/**
 * Where the picture, the screen and the body sit while editing.
 *
 * All of it in one space — the composition's pixels when there is a device,
 * the image's own when there is not — and converted to percentages at the last
 * moment, so the arrangement is right at every size without being measured
 * twice.
 */
function stageFor(w: number, h: number, frame: FrameGuide | null, fit: ShotFit) {
  const ai = w / h;

  if (!frame) {
    const image = { x: 0, y: 0, w, h };
    return { total: image, image, screen: null, body: null, area: null, siblings: [], radius: 0 };
  }

  const m = frame.metrics;
  const winX = m.shellX + m.windowInShellX;
  const winY = m.shellY + m.windowInShellY;

  /*
   * Where this pane's picture is actually drawn.
   *
   * The pane's own box, less its tab strip, its breadcrumb and its caption,
   * because those are drawn over the top of it rather than in it. Taken from
   * the renderer's metrics rather than worked out again here: a guide that
   * disagrees with the export by a tab strip is worse than no guide, since it
   * is confidently wrong about the one number somebody opened it to find.
   */
  const group = m.groups.find((g) => g.pane.id === frame.paneId) ?? m.groups[0];
  const area: Box = group
    ? {
        x: winX + group.box.x,
        y: winY + group.box.y + group.tabBarH + group.breadcrumbH,
        w: group.box.w,
        h: group.box.h - group.tabBarH - group.breadcrumbH - group.captionH,
      }
    : { x: winX + m.editorArea.x, y: winY + m.editorArea.y, w: m.editorArea.w, h: m.editorArea.h };

  /*
   * The other panes, in their real places.
   *
   * Without these, stretching a screenshot that shares a window with a code
   * pane is done against a rectangle floating in nothing, and the question
   * being asked — does this sit well beside that — has nothing in the picture
   * to answer it. They are drawn as blocks rather than rendered, because the
   * render is on the canvas behind this and the job here is placement.
   */
  const siblings = m.groups
    .filter((g) => g !== group)
    .map((g) => ({ box: { x: winX + g.box.x, y: winY + g.box.y, w: g.box.w, h: g.box.h }, pane: g.pane }));

  // The same two words the renderer uses: `slice` covers the box and spills,
  // `meet` fits inside it and leaves bands.
  const iw = fit === "fill" ? Math.max(area.w, area.h * ai) : Math.min(area.w, area.h * ai);
  const ih = iw / ai;
  const image: Box = { x: area.x + (area.w - iw) / 2, y: area.y + (area.h - ih) / 2, w: iw, h: ih };

  const screen: Box = { x: winX, y: winY, w: m.windowW, h: m.windowH };
  /*
   * The body, not the shell box: the shell box includes a monitor's stand, and
   * a stand is not something anybody is fitting a screenshot into. With no
   * device there is no body, and the window is the only edge that matters.
   */
  const body: Box | null = frame.device
    ? { x: m.shellX + (m.lidW ? m.lidX : 0), y: m.shellY, w: m.lidW || m.shellW, h: m.lidH || m.shellH }
    : null;

  // Everything that has to be visible, including whatever the picture spills
  // past the device, because the spill is the answer to "how much fits".
  const bounds = [screen, image, ...siblings.map((sib) => sib.box), ...(body ? [body] : [])];
  const x0 = Math.min(...bounds.map((b) => b.x));
  const y0 = Math.min(...bounds.map((b) => b.y));
  const total: Box = {
    x: x0,
    y: y0,
    w: Math.max(...bounds.map((b) => b.x + b.w)) - x0,
    h: Math.max(...bounds.map((b) => b.y + b.h)) - y0,
  };

  const shift = (b: Box): Box => ({ x: b.x - x0, y: b.y - y0, w: b.w, h: b.h });
  return {
    total,
    image: shift(image),
    screen: shift(screen),
    body: body ? shift(body) : null,
    area: shift(area),
    siblings: siblings.map((sib) => ({ box: shift(sib.box), pane: sib.pane })),
    radius: m.windowW,
  };
}

export function ImageEditor({
  shot,
  frame,
  fit,
  onFit,
  onChange,
  onClose,
  onBusy,
  say,
}: {
  shot: Shot;
  /** Absent with no device, where there is no screen to fit anything into. */
  frame: FrameGuide | null;
  fit: ShotFit;
  /**
   * Absent when the choice is not the person's to make.
   *
   * A picture sharing a window with code is always fitted, because its pane is
   * shaped by the code beside it rather than by anything they chose, so
   * "cover" would crop their screenshot to a rectangle they did not pick. The
   * switch is hidden rather than shown doing nothing.
   */
  onFit?: (fit: ShotFit) => void;
  onChange: (shot: Shot) => void;
  onClose: () => void;
  onBusy: (what: string | null) => void;
  say: (message: string, tone?: "ok" | "warn") => void;
}) {
  const [tool, setTool] = useState<Tool>("crop");

  /*
   * The crop rectangle is remounted per image, by key, rather than reset in an
   * effect: the overlay's whole state is the rectangle, and a new image means
   * every bit of it is stale.
   */
  const [cropKey, setCropKey] = useState(0);

  /** A rectangle the crop tool should open on, rather than the whole image. */
  const [cropStart, setCropStart] = useState<Rect | null>(null);

  /** The rectangle currently drawn, so Apply knows what it would apply. */
  const [cropRect, setCropRect] = useState<Rect | null>(null);

  const [markKind, setMarkKind] = useState<MarkKind | "redact">("box");
  const [markColour, setMarkColour] = useState<string>(MARK_COLOURS[0].id);
  const [selectedMark, setSelectedMark] = useState<string | null>(null);

  /**
   * A stretch and a turn being considered, not yet baked.
   *
   * Held as one intention and applied in one pass, because every pass is a
   * resample: turning and then stretching costs twice the sharpness of doing
   * both at once, and a screenshot is mostly text, which is where that shows.
   */
  const [draft, setDraft] = useState<Transform | null>(null);
  const view: Transform = draft ?? { w: shot.w, h: shot.h, angle: 0 };
  const dirty = draft !== null && (draft.w !== shot.w || draft.h !== shot.h || draft.angle !== 0 || !!draft.mirrorX || !!draft.mirrorY);

  /** Run one edit, with the picture's state as the only source of truth. */
  const apply = useCallback(
    async (what: string, run: () => Promise<Shot | null>) => {
      onBusy(what);
      const next = await run();
      onBusy(null);
      if (!next) {
        say(`That ${what.toLowerCase()} could not be applied.`, "warn");
        return null;
      }
      onChange(next);
      setDraft(null);
      setCropStart(null);
      setCropKey((k) => k + 1);
      return next;
    },
    [onBusy, onChange, say],
  );

  const commitCrop = useCallback(
    async (rect: Rect) => {
      // A crop of the whole image is somebody deciding not to crop. Saying so
      // beats re-encoding the picture for no change.
      if (Math.round(rect.w) >= shot.w && Math.round(rect.h) >= shot.h) {
        say("That is the whole image, so nothing was cropped.");
        return;
      }
      const next = await apply("Cropping", () =>
        cropShot(shot, rect).then((cropped) =>
          // The marks are fractions of the picture, so cutting the picture
          // changes what every fraction refers to. They move with it.
          cropped ? { ...cropped, marks: remap(shot.marks, rect, { w: shot.w, h: shot.h }) } : cropped,
        ),
      );
      if (next) say(`Cropped to ${next.w} × ${next.h}. The removed pixels are gone from the export.`);
    },
    [shot, apply, say],
  );

  const commitTransform = useCallback(async () => {
    if (!dirty || !draft) return;
    const next = await apply("Resizing", () => transformShot(shot, draft));
    if (next) say(`Now ${next.w} × ${next.h}.`);
  }, [dirty, draft, shot, apply, say]);

  /**
   * Trim the uniform border, if there is one worth trimming.
   *
   * Applied outright rather than offered as a rectangle to accept, because
   * Revert is right there and undoes it. The scan can be wrong on a screenshot
   * of a mostly-white page, and the answer to that is a cheap way back, not a
   * confirmation step on the common case where it is right.
   */
  const trim = useCallback(async () => {
    onBusy("Trimming");
    const rect = await findTrim(shot);
    onBusy(null);
    if (!rect) {
      say("Nothing to trim: the edges are already tight, or they are not one colour.");
      return;
    }
    const next = await apply("Trimming", () => cropShot(shot, rect));
    if (next) say(`Trimmed to ${next.w} × ${next.h}.`);
  }, [shot, apply, onBusy, say]);

  /**
   * How much room the picture has, measured.
   *
   * Measured rather than left to CSS, after an attempt at the CSS way shipped
   * an editor that was not there: a box with an `aspect-ratio`, a `max-height`
   * and a `max-width` but no definite width shrink-to-fits, and everything
   * inside this one is absolutely positioned, so it shrank to nothing and drew
   * a 0x0 picture. A size in pixels ends the whole class of problem, and it is
   * what every real image editor does: measure the viewport, fit the canvas.
   */
  const room = useRef<HTMLDivElement>(null);
  const [roomSize, setRoomSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setRoomSize({ w: r.width, h: r.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /*
   * The picture's footprint once it has been turned.
   *
   * A turned rectangle occupies its own bounding box, and that box is what the
   * renderer will be fitting into the screen — so it is what the guide has to
   * be built from. Leaving it out previewed a quarter turn as a picture lying
   * sideways in a box the shape it used to be, which is a picture of nothing
   * that will ever be exported.
   */
  const rad = (view.angle * Math.PI) / 180;
  const bound = {
    w: view.w * Math.abs(Math.cos(rad)) + view.h * Math.abs(Math.sin(rad)),
    h: view.w * Math.abs(Math.sin(rad)) + view.h * Math.abs(Math.cos(rad)),
  };

  const stage = stageFor(bound.w, bound.h, frame, fit);
  /** What shape the screen wants, measured where the picture actually lands. */
  const screenRatio = stage.area ? stage.area.w / stage.area.h : null;

  /*
   * The largest the whole arrangement can be and still fit.
   *
   * Enlarged up to twice, because a 300px screenshot shown at its own size in
   * a window this wide is a stamp with handles on it that nobody can place
   * accurately. Past 1:1 the pixels are drawn as pixels rather than smoothed,
   * which is what every editor does when you zoom in and is the honest
   * picture: those blocks are the data the crop is being decided against.
   */
  const k = roomSize.w && roomSize.h ? Math.min(roomSize.w / stage.total.w, roomSize.h / stage.total.h, 2) : 0;
  const crisp = k > 1.05 ? ({ imageRendering: "pixelated" } as const) : undefined;
  const boxW = stage.total.w * k;
  const boxH = stage.total.h * k;

  /** The picture inside its own footprint: offset, size and turn. */
  const inner = {
    left: `${(50 * (1 - view.w / bound.w)).toFixed(4)}%`,
    top: `${(50 * (1 - view.h / bound.h)).toFixed(4)}%`,
    width: `${((view.w / bound.w) * 100).toFixed(4)}%`,
    height: `${((view.h / bound.h) * 100).toFixed(4)}%`,
    transform: `rotate(${view.angle}deg) scale(${view.mirrorX ? -1 : 1}, ${view.mirrorY ? -1 : 1})`,
  };

  /** Display pixels per image pixel, which is all the handles need to know. */
  const perPixel = { x: (stage.image.w * k) / bound.w, y: (stage.image.h * k) / bound.h };

  const setMarks = useCallback(
    (next: Mark[]) => onChange({ ...shot, marks: next.length ? next : undefined }),
    [shot, onChange],
  );

  // Memoised only so the callbacks below keep a stable identity: `?? []`
  // makes a new array every render.
  const marks = useMemo(() => shot.marks ?? [], [shot.marks]);
  const selected = marks.find((mark) => mark.id === selectedMark) ?? null;

  /**
   * Burn a rectangle out of the picture.
   *
   * Applied at once and not as a mark, because a mark is drawn *over* the
   * image and leaves it intact underneath — which is a covering, not a
   * redaction, and anybody opening the exported file gets back whatever was
   * supposedly hidden.
   */
  const applyRedaction = useCallback(
    async (area: { x: number; y: number; w: number; h: number }) => {
      onBusy("Redacting");
      const next = await redact(shot, [
        { x: area.x * shot.w, y: area.y * shot.h, w: area.w * shot.w, h: area.h * shot.h },
      ]);
      onBusy(null);
      if (!next) {
        say("That could not be redacted.", "warn");
        return;
      }
      onChange(next);
      say("Redacted. Those pixels are gone from the image, not covered over.");
    },
    [shot, onChange, onBusy, say],
  );

  const removeSelected = useCallback(() => {
    if (!selectedMark) return;
    setMarks(marks.filter((m) => m.id !== selectedMark));
    setSelectedMark(null);
  }, [selectedMark, marks, setMarks]);

  /** Whether the rectangle drawn would actually remove anything. */
  const cropped = cropRect !== null && (Math.round(cropRect.w) < shot.w || Math.round(cropRect.h) < shot.h);

  const stretch = useCallback(
    (next: { w: number; h: number }) => {
      setDraft((d) => ({ ...(d ?? { w: shot.w, h: shot.h, angle: 0 }), w: sane(next.w), h: sane(next.h) }));
    },
    [shot.w, shot.h],
  );

  const nudge = (patch: Partial<Transform>) =>
    setDraft((d) => ({ ...(d ?? { w: shot.w, h: shot.h, angle: 0 }), ...patch }));

  /** Stretch to a proportion, keeping the longer side so nothing is enlarged. */
  const stretchTo = (r: number) => {
    const base = { w: view.w, h: view.h };
    if (base.w / base.h > r) nudge({ w: base.w, h: Math.round(base.w / r) });
    else nudge({ w: Math.round(base.h * r), h: base.h });
  };

  const cropToScreen = () => {
    if (!screenRatio) return;
    let w = shot.w;
    let h = w / screenRatio;
    if (h > shot.h) {
      h = shot.h;
      w = h * screenRatio;
    }
    setCropStart({ x: (shot.w - w) / 2, y: (shot.h - h) / 2, w, h });
    setCropKey((k2) => k2 + 1);
  };

  /*
   * Switching tools with a stretch pending bakes it first.
   *
   * The alternative is a crop drawn on a picture whose proportions are about
   * to change, which crops the wrong thing, or throwing the stretch away,
   * which throws away work nobody said to throw away.
   */
  const pick = (next: Tool) => {
    if (next !== "transform" && dirty) void commitTransform();
    setTool(next);
  };

  // Escape leaves, except while a rectangle is being dragged: there, Escape
  // belongs to the rectangle, and the overlay has already taken it.
  useEffect(() => {
    if (tool === "crop") return;
    function key(e: KeyboardEvent) {
      // Not while they are typing a label into the toolbar.
      const el = e.target as HTMLElement | null;
      const typing = Boolean(el?.closest?.("input, textarea"));

      if ((e.key === "Delete" || e.key === "Backspace") && !typing && selectedMark) {
        e.preventDefault();
        removeSelected();
        return;
      }
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (selectedMark) {
        setSelectedMark(null);
        return;
      }
      onClose();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [tool, onClose, selectedMark, removeSelected]);

  const active = TOOLS.find((t) => t.id === tool);

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-stage" role="group" aria-label="Edit image">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-stage-rule border-b px-3 py-2.5 sm:px-4">
        <div role="group" aria-label="Image tools" className="flex gap-1 rounded-md bg-stage-raised p-1">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === tool}
              title={t.hint}
              onClick={() => pick(t.id)}
              className={`cursor-pointer rounded px-3 py-1.5 text-[13px] transition-colors ${
                t.id === tool ? "bg-stage-ink font-medium text-stage" : "text-stage-graphite hover:text-stage-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="min-w-0 flex-1 truncate text-[12.5px] text-stage-graphite">
          <span className="text-stage-ink">{shot.alt}</span>
          <span className="tabular-nums">
            {" "}
            · {Math.round(view.w)} × {Math.round(view.h)}
          </span>
          {dirty ? <span className="text-mark"> · not applied yet</span> : shot.original ? <span> · edited</span> : null}
        </p>

        {/*
         * Cover or fit, where the consequence is visible.
         *
         * This control is in the rail as well, and it belongs here too,
         * because here it is the difference between a picture with its edges
         * cut off and a picture with bands beside it, and both of those are on
         * screen as you press it. In the rail it is two words and a guess.
         */}
        {frame && onFit ? (
          <div
            role="group"
            aria-label="How the screenshot meets the screen"
            className="flex gap-1 rounded-md bg-stage-raised p-1"
          >
            {(["fill", "fit"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={fit === f}
                title={f === "fill" ? "Cover the screen; the edges are cut off" : "Fit inside the screen; bands are left"}
                onClick={() => onFit(f)}
                className={`cursor-pointer rounded px-2.5 py-1 text-[12px] transition-colors ${
                  fit === f ? "bg-stage-ink text-stage" : "text-stage-graphite hover:text-stage-ink"
                }`}
              >
                {f === "fill" ? "Cover" : "Fit"}
              </button>
            ))}
          </div>
        ) : null}

        {shot.original ? (
          <button
            type="button"
            onClick={() => {
              const back = asArrived(shot);
              if (!back) return;
              onChange(back);
              setDraft(null);
              setCropStart(null);
              setCropKey((key2) => key2 + 1);
              say("Back to the image as it arrived.");
            }}
            className="cursor-pointer rounded-md px-2.5 py-1.5 text-[13px] text-stage-graphite transition-colors hover:text-stage-ink"
          >
            Revert
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => {
            if (dirty) void commitTransform();
            onClose();
          }}
          className="cursor-pointer rounded-md bg-stage-ink px-3.5 py-1.5 text-[13px] font-medium text-stage transition-opacity hover:opacity-85"
        >
          Done
        </button>
      </header>

      {/* The active tool, and nothing else. */}
      <div className="flex min-h-[46px] flex-wrap items-center gap-2 border-stage-rule border-b px-3 py-2 sm:px-4">
        {tool === "crop" ? (
          <>
            <span className="hidden text-[12.5px] text-stage-graphite lg:inline">{active?.hint}</span>
            {cropRect ? (
              <span className="text-[12.5px] text-stage-graphite tabular-nums">
                {Math.round(cropRect.w)} × {Math.round(cropRect.h)}
              </span>
            ) : null}
            <span className="flex-1" />
            {screenRatio ? <Chip label="Select the screen’s shape" onClick={cropToScreen} /> : null}
            <Chip label="Trim edges" onClick={() => void trim()} />
            {/*
             * Apply, and not only the Enter key.
             *
             * Enter commits and always did, and nothing on screen said so, so
             * the way to finish a crop was a keystroke you had to already know
             * about. It stays — it is faster — but it is no longer the only
             * way out of the tool.
             */}
            <button
              type="button"
              disabled={!cropped}
              title="Enter"
              onClick={() => cropRect && void commitCrop(cropRect)}
              className="cursor-pointer rounded-md bg-mark px-3 py-1.5 text-[12.5px] font-medium text-chalk transition-opacity hover:opacity-85 disabled:cursor-default disabled:opacity-35"
            >
              Apply
            </button>
          </>
        ) : tool === "mark" ? (
          <>
            <div role="group" aria-label="What to draw" className="flex gap-1 rounded-md bg-stage-raised p-1">
              {MARK_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  aria-pressed={markKind === k.id}
                  onClick={() => {
                    setMarkKind(k.id);
                    /*
                     * And nothing stays selected.
                     *
                     * A new mark is selected the moment it is drawn, which is
                     * what makes Remove and the label field work on it — but
                     * it also meant that choosing a colour for the *next*
                     * mark recoloured the last one instead. Reaching for a
                     * different kind is the clearest signal that the previous
                     * mark is finished with.
                     */
                    setSelectedMark(null);
                  }}
                  className={`cursor-pointer rounded px-2.5 py-1 text-[12px] transition-colors ${
                    markKind === k.id
                      ? k.id === "redact"
                        ? "bg-mark font-medium text-chalk"
                        : "bg-stage-ink font-medium text-stage"
                      : "text-stage-graphite hover:text-stage-ink"
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {markKind === "redact" ? (
              <span className="text-[12.5px] text-mark">
                Drag over anything secret. Those pixels are destroyed, not covered.
              </span>
            ) : (
              <div role="group" aria-label="Colour" className="flex items-center gap-1">
                {MARK_COLOURS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={c.label}
                    aria-pressed={markColour === c.id}
                    onClick={() => {
                      setMarkColour(c.id);
                      // Recolouring whatever is selected, because that is what
                      // anybody pressing a colour with something selected
                      // means by it.
                      if (selected) setMarks(marks.map((m) => (m.id === selected.id ? { ...m, colour: c.id } : m)));
                    }}
                    className={`size-5 cursor-pointer rounded-full transition-transform ${
                      markColour === c.id ? "scale-110 ring-2 ring-stage-ink ring-offset-2 ring-offset-stage" : ""
                    }`}
                    style={{ background: c.id }}
                  />
                ))}
              </div>
            )}

            {selected?.kind === "text" ? (
              <input
                type="text"
                aria-label="Text"
                autoFocus
                value={selected.text ?? ""}
                onChange={(e) =>
                  setMarks(marks.map((m) => (m.id === selected.id ? { ...m, text: e.target.value } : m)))
                }
                placeholder="Type the label"
                className="w-[200px] rounded-md border border-stage-rule bg-stage-raised px-2.5 py-1.5 text-[12.5px] text-stage-ink outline-none placeholder:text-stage-graphite/70 focus-visible:border-stage-ink/40"
              />
            ) : null}

            <span className="flex-1" />
            {selected ? <Chip label="Remove" onClick={() => removeSelected()} /> : null}
            {marks.length ? <Chip label="Clear all" onClick={() => setMarks([])} /> : null}
          </>
        ) : (
          <>
            <span className="hidden text-[12.5px] text-stage-graphite lg:inline">{active?.hint}</span>

            <label className="flex items-center gap-2 text-[12.5px] text-stage-graphite">
              <span>Turn</span>
              {/* A slider, because an angle is a thing you judge by looking at
                  it. The quarter turns beside it are exact, which a slider
                  dragged by hand is not. */}
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                aria-label="Turn"
                value={view.angle}
                onChange={(e) => nudge({ angle: Number(e.target.value) })}
                className="w-[120px] accent-mark"
              />
              <span className="w-[42px] tabular-nums text-stage-ink">{view.angle}&deg;</span>
            </label>

            <Step label="Turn a quarter left" onClick={() => nudge({ angle: quarter(view.angle, -1) })}>
              <Turn ccw />
            </Step>
            <Step label="Turn a quarter right" onClick={() => nudge({ angle: quarter(view.angle, 1) })}>
              <Turn />
            </Step>
            <Step label="Mirror across" onClick={() => nudge({ mirrorX: !view.mirrorX })}>
              <Mirror />
            </Step>
            <Step label="Mirror down" onClick={() => nudge({ mirrorY: !view.mirrorY })}>
              <Mirror down />
            </Step>

            <span className="flex-1" />
            {screenRatio ? <Chip label="Stretch to the screen" onClick={() => stretchTo(screenRatio)} /> : null}
            {dirty ? (
              <>
                <Chip label="Reset" onClick={() => setDraft(null)} />
                <button
                  type="button"
                  onClick={() => void commitTransform()}
                  className="cursor-pointer rounded-md bg-mark px-3 py-1.5 text-[12.5px] font-medium text-chalk transition-opacity hover:opacity-85"
                >
                  Apply
                </button>
              </>
            ) : null}
          </>
        )}
      </div>

      {/*
       * The picture, whole, with the device over it.
       *
       * Whole and undistorted is what makes both overlays trustworthy: the box
       * they sit in *is* the drawn picture, so a rectangle at half the box is
       * half the image at every zoom, with nothing measured.
       */}
      <div ref={room} className="relative flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
        <div className="relative" style={{ width: boxW, height: boxH }}>
          {/* The footprint, which is what the pane sees. */}
          <div className="absolute" data-frame="picture" style={pc(stage.image, stage.total)}>
            {/* The picture itself, inside its footprint, turned. At rest the
                two are the same box and this costs nothing. */}
            <div className="absolute" data-frame="image" style={inner}>
              <img
                src={shot.src}
                alt={shot.alt}
                className="block h-full w-full"
                style={{ objectFit: "fill", ...crisp }}
              />
            </div>
          </div>

          {/*
           * What falls outside the pane, dimmed.
           *
           * The rule everywhere else in this editor is that dim means lost,
           * and it only held while the picture was spilling past a device,
           * where outside the device is plainly outside. In a split window the
           * spill lands on the pane next door, drawn at full strength over the
           * top of it, which reads as the picture being broken rather than as
           * the picture being cropped. Four cheap rectangles round the pane put
           * the rule back: what is dim is what the pane will not show.
           */}
          {stage.area ? (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 bg-void/60" style={{ height: pct(stage.area.y, stage.total.h) }} aria-hidden />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-void/60"
                style={{ top: pct(stage.area.y + stage.area.h, stage.total.h) }}
                aria-hidden
              />
              <div
                className="pointer-events-none absolute left-0 bg-void/60"
                style={{
                  top: pct(stage.area.y, stage.total.h),
                  height: pct(stage.area.h, stage.total.h),
                  width: pct(stage.area.x, stage.total.w),
                }}
                aria-hidden
              />
              <div
                className="pointer-events-none absolute right-0 bg-void/60"
                style={{
                  top: pct(stage.area.y, stage.total.h),
                  height: pct(stage.area.h, stage.total.h),
                  left: pct(stage.area.x + stage.area.w, stage.total.w),
                }}
                aria-hidden
              />
            </>
          ) : null}

          {stage.screen && stage.area ? (
            <>
              {/*
               * The other panes, as blocks where they really sit.
               *
               * Enough to place the picture against: a pane is a rectangle
               * with a name, and which rectangle is which is the whole of what
               * somebody needs here.
               */}
              {stage.siblings.map((sib) => (
                <div
                  key={sib.pane.id}
                  className="pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-[3px] border border-chalk/20 bg-chalk/10"
                  style={pc(sib.box, stage.total)}
                  data-frame="sibling"
                  aria-hidden
                >
                  <span className="truncate px-2 font-mono text-[11px] text-chalk/80">
                    {sib.pane.shot ? sib.pane.shot.alt : sib.pane.title || "code"}
                  </span>
                </div>
              ))}

              {/*
               * The device, over the picture and letting it through.
               *
               * It was drawn as a solid object with the picture inside it,
               * which is a fine thing to look at and the wrong thing to edit:
               * the chassis and the panel covered whatever they overlapped, so
               * the part of the image you were deciding to lose was the part
               * you could not see. The render lives on the canvas behind this.
               * Here the device is a guide.
               */}
              {stage.body && frame?.device ? (
                <div
                  className="pointer-events-none absolute"
                  style={{
                    ...pc(stage.body, stage.total),
                    // Enough chassis to read as a body, not enough to hide
                    // what is under it.
                    background: frame.shell.chassis,
                    opacity: 0.3,
                    borderRadius: axisRadius(frame.device.bodyRadius * stage.radius, stage.body),
                    boxShadow: `inset 0 0 0 1px ${frame.shell.chassisEdge}`,
                  }}
                  data-frame="body"
                  aria-hidden
                />
              ) : null}

              {/* The window, as an edge rather than a surface: this is the
                  line the picture has to reach. With a device it is the
                  screen; without one it is the window itself. */}
              <div
                className="pointer-events-none absolute"
                style={{
                  ...pc(stage.screen, stage.total),
                  borderRadius: axisRadius((frame?.device?.screenRadius ?? 0) * stage.radius, stage.screen),
                  boxShadow: `inset 0 0 0 2px ${frame?.device ? frame.shell.rim : "rgba(245,245,247,0.55)"}`,
                }}
                data-frame="screen"
                aria-hidden
              />

              {/* Where this pane's picture is drawn, inside the window by
                  whatever chrome, tab strip and safe area sit above it.
                  Dashed, because it is the boundary of a region rather than a
                  physical edge. */}
              <div
                className="pointer-events-none absolute border border-chalk/70 border-dashed"
                style={pc(stage.area, stage.total)}
                data-frame="area"
                aria-hidden
              />
            </>
          ) : null}

          {/* Last, so neither the dimming nor the guide can sit on top of a
              handle somebody is trying to grab. */}
          <div className="absolute" style={pc(stage.image, stage.total)}>
            <div className="absolute" style={inner}>
              {tool === "transform" ? (
                <StretchHandles size={{ w: view.w, h: view.h }} perPixel={perPixel} angle={view.angle} onSize={stretch} />
              ) : null}
              {tool === "mark" ? (
                <MarkLayer
                  marks={marks}
                  kind={markKind === "redact" ? "box" : markKind}
                  colour={markColour}
                  selected={selectedMark}
                  onSelect={setSelectedMark}
                  onCreate={(made) => {
                    setMarks([...marks, made]);
                    setSelectedMark(made.id);
                  }}
                  onMove={(id, dx, dy) =>
                    setMarks(
                      marks.map((m) =>
                        m.id === id ? { ...m, x: m.x + dx, y: m.y + dy, x2: m.x2 + dx, y2: m.y2 + dy } : m,
                      ),
                    )
                  }
                  redacting={markKind === "redact"}
                  onRedact={(area) => void applyRedaction(area)}
                  // The picture's drawn size, so a mark is drawn at the scale
                  // it will be drawn at in the export.
                  width={(stage.image.w * k * view.w) / bound.w}
                  height={(stage.image.h * k * view.h) / bound.h}
                />
              ) : null}
              {tool === "crop" ? (
                <CropOverlay
                  key={cropKey}
                  width={shot.w}
                  height={shot.h}
                  initial={cropStart ?? undefined}
                  onRect={setCropRect}
                  onCommit={commitCrop}
                  onCancel={onClose}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The next multiple of 90 in a direction, from wherever the angle is now. */
function quarter(angle: number, direction: 1 | -1): number {
  const next = Math.round(angle / 90) * 90 + direction * 90;
  return ((((next + 180) % 360) + 360) % 360) - 180;
}

/**
 * A corner radius in pixels, as the two percentages a stretched box needs.
 *
 * `border-radius: 4%` on a box twice as wide as it is tall gives corners twice
 * as wide as they are tall. The slash form sets the horizontal and vertical
 * radii separately, which is what keeps a monitor's corners round.
 */
function axisRadius(r: number, box: Box) {
  return `${(r / box.w) * 100}% / ${(r / box.h) * 100}%`;
}

/** One length as a percentage of another. */
function pct(v: number, total: number) {
  return `${(v / total) * 100}%`;
}

/** A box inside another box, as the percentages CSS wants. */
function pc(b: Box, total: Box) {
  return {
    left: `${(b.x / total.w) * 100}%`,
    top: `${(b.y / total.h) * 100}%`,
    width: `${(b.w / total.w) * 100}%`,
    height: `${(b.h / total.h) * 100}%`,
  };
}

function Step({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-stage-rule text-stage-ink transition-colors hover:border-stage-ink/40"
    >
      {children}
    </button>
  );
}

function Chip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer rounded-md border border-stage-rule px-2.5 py-1.5 text-[12.5px] text-stage-ink transition-colors hover:border-stage-ink/40"
    >
      {label}
    </button>
  );
}

/* Two marks, drawn rather than imported, because an arrow bent round a corner
   and a thing with a mirror line through it is the whole vocabulary needed. */

function Turn({ ccw = false }: { ccw?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden
      style={ccw ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M8 3A5 5 0 1 1 4.46 11.54" />
      <path d="M7.6 1.1 10.2 3 7.6 4.9z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Mirror({ down = false }: { down?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden
      style={down ? { transform: "rotate(90deg)" } : undefined}
    >
      <path d="M8 2v12" strokeDasharray="2 2" />
      <path d="M6 5 2.5 8 6 11z" fill="currentColor" />
      <path d="M10 5 13.5 8 10 11z" />
    </svg>
  );
}
