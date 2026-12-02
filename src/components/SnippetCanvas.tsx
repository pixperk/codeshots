"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { monoFont } from "@/lib/fonts";
import { codePadX, type GroupBox, type Metrics } from "@/lib/render/layout";
import { compose, previewKey } from "@/lib/render/compose";
import { type RenderInput, renderSvg } from "@/lib/render/svg";
import { type LineMark, type Pane, type Snippet, nextMark } from "@/lib/snippet";

/**
 * A snippet, drawn.
 *
 * The picture is the export's own SVG inlined into the page, so there is
 * nothing to keep in sync: a slider moves, the renderer runs, and what appears
 * is byte-for-byte what a download would contain apart from the embedded fonts.
 *
 * On top of that sit two transparent affordances per pane. A textarea, aligned
 * to the code by the same arithmetic the renderer used, so people type on the
 * finished thing instead of in a box beside it. And a strip of buttons down the
 * gutter, so a line can be focused or marked as added by clicking it.
 */

export type CanvasState = {
  metrics: Metrics | null;
  error: string | null;
  loading: boolean;
};

type Props = {
  snippet: Snippet;
  onPaneChange?: (paneId: string, patch: Partial<Pane>) => void;
  /** Allows typing on the snippet and clicking the gutter. */
  editable?: boolean;
  /** Which pane the rail is pointed at, highlighted while several are open. */
  activePaneId?: string;
  onActivatePane?: (paneId: string) => void;
  /**
   * `fit` scales to the container's width and height; `fit-width` to its
   * width alone; a number is a fixed multiplier.
   *
   * `fit-width` exists for a container with no height of its own. Such a box
   * takes its height from this picture, so measuring it gives back the
   * height the current scale produced — and the scale then settles at
   * whatever it already was and never grows. The width is a real constraint
   * in that case and the height is not, so only the width is asked.
   */
  scale?: "fit" | "fit-width" | number;
  maxScale?: number;
  onState?: (state: CanvasState) => void;
  className?: string;
  label?: string;
};

export function SnippetCanvas({
  snippet,
  onPaneChange,
  editable = false,
  activePaneId,
  onActivatePane,
  scale = "fit",
  maxScale = 1,
  onState,
  className,
  label,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const key = useMemo(() => previewKey(snippet), [snippet]);

  const host = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  // Tab indents code, which would otherwise trap a keyboard user in the
  // snippet. Escape arms the next Tab to move focus instead — the same way
  // CodeMirror and Monaco let people out.
  const tabEscapes = useRef(false);

  const [render, setRender] = useState<{ metrics: Metrics; input: RenderInput } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(1);

  // --- Highlight and render ------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const input = await compose(snippet);
        if (cancelled) return;

        const { svg, metrics } = await renderSvg(input, { embedFonts: false, uid });
        if (cancelled || !host.current) return;

        // Parsed as XML rather than assigned as innerHTML: the SVG namespace
        // has case-sensitive attributes and element names, and this leaves no
        // room for an HTML parser to normalise one of them away.
        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        const node = doc.documentElement;
        if (node.nodeName === "parsererror") throw new Error("the renderer produced invalid SVG");

        node.setAttribute("width", "100%");
        node.setAttribute("height", "100%");
        node.setAttribute("aria-hidden", "true");
        node.setAttribute("focusable", "false");
        node.style.display = "block";

        host.current.replaceChildren(document.importNode(node, true));
        setRender({ metrics, input });
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "could not draw this snippet");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [key, snippet, uid]);

  // --- Fit to container ----------------------------------------------------
  //
  // The parent is measured, never this element. This element is sized by the
  // picture inside it, so measuring it would ask "how much room is there?" and
  // get back "as much as I am already using" — a loop that can only ever grow.
  useEffect(() => {
    if ((scale !== "fit" && scale !== "fit-width") || !outer.current || !render) return;

    const box = outer.current.parentElement;
    if (!box) return;

    const recompute = () => {
      const style = getComputedStyle(box);
      const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (width <= 0) return;

      const byWidth = width / render.metrics.width;
      // A parent with no height of its own (a column that grows with its
      // content) would otherwise clamp everything to nothing.
      const byHeight =
        scale === "fit-width" || height <= 0 ? Infinity : height / render.metrics.height;
      setFitScale(Math.max(0.05, Math.min(byWidth, byHeight, maxScale)));
    };

    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(box);
    return () => ro.disconnect();
  }, [scale, render, maxScale]);

  const effective = scale === "fit" || scale === "fit-width" ? fitScale : scale;

  useEffect(() => {
    onState?.({ metrics: render?.metrics ?? null, error, loading: !render && !error });
  }, [render, error, onState]);

  const m = render?.metrics;
  const font = monoFont(snippet.font);

  // A tilted or rotated window no longer lines up with an upright textarea, and
  // a caret that sits beside the glyph it belongs to is worse than no caret. In
  // those modes the rail's code pane takes over the editing.
  const upright = snippet.tilt === "flat" && snippet.rotate === 0;

  return (
    // `min-w-0` matters more than it looks. Without it a grid or flex parent
    // takes its minimum width from the fixed-size picture inside, so the
    // container grows to fit the picture, the picture is then scaled to fit
    // the container, and a 650px snippet drags a 390px page sideways.
    <div ref={outer} className={`min-w-0 max-w-full ${className ?? ""}`}>
      {error ? (
        <p className="mx-auto max-w-sm rounded-lg border border-stage-rule bg-stage-raised px-4 py-3 text-support text-stage-graphite">
          {error}
        </p>
      ) : null}

      {/* The host is always in the tree. It has to be: the renderer writes into
          it, and the measurements that size everything around it only exist
          once that write has happened. */}
      <div
        className="relative"
        style={
          m
            ? { width: m.width * effective, height: m.height * effective }
            : { width: error ? 0 : 440, height: error ? 0 : 280 }
        }
      >
        {!m && !error ? (
          <div className="absolute inset-0 animate-pulse rounded-xl bg-stage-raised" aria-hidden />
        ) : null}

        <div
          className="absolute top-0 left-0 origin-top-left"
          style={
            m
              ? { width: m.width, height: m.height, transform: `scale(${effective})` }
              : { width: 0, height: 0, overflow: "hidden" }
          }
        >
          <div ref={host} className="h-full w-full" role="img" aria-label={label ?? ariaLabel(snippet)} />

          {m && editable && onPaneChange
            ? m.groups.map((group) => (
                <PaneOverlay
                  key={group.pane.id}
                  group={group}
                  metrics={m}
                  snippet={snippet}
                  upright={upright}
                  active={snippet.panes.length === 1 || group.pane.id === activePaneId}
                  fontFamily={font.family}
                  allowLigatures={snippet.ligatures && font.ligatures}
                  dark={render!.input.palette.dark}
                  tabEscapes={tabEscapes}
                  onChange={(patch) => onPaneChange(group.pane.id, patch)}
                  onActivate={() => onActivatePane?.(group.pane.id)}
                />
              ))
            : null}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function PaneOverlay({
  group,
  metrics,
  snippet,
  upright,
  active,
  fontFamily,
  allowLigatures,
  dark,
  tabEscapes,
  onChange,
  onActivate,
}: {
  group: GroupBox;
  metrics: Metrics;
  snippet: Snippet;
  upright: boolean;
  active: boolean;
  fontFamily: string;
  allowLigatures: boolean;
  dark: boolean;
  tabEscapes: React.RefObject<boolean>;
  onChange: (patch: Partial<Pane>) => void;
  onActivate: () => void;
}) {
  const { pane } = group;
  // Everything inside the window is placed relative to the window's own origin,
  // which sits inside the device shell, which sits on the canvas.
  const originX = metrics.shellX + metrics.windowInShellX;
  const originY = metrics.shellY + metrics.windowInShellY;

  function cycleMark(line: number) {
    const marks = { ...pane.marks };
    const next = nextMark(marks[line]);
    if (next) marks[line] = next;
    else delete marks[line];
    onChange({ marks });
  }

  const gutterWidth = Math.max(group.gutterW, 22);

  return (
    <>
      {/* Gutter hit targets: one per source line, cycling its mark. */}
      <div
        className="absolute"
        style={{ left: originX + group.box.x, top: originY + group.codeY, width: gutterWidth }}
      >
        {group.lines.map((line, i) =>
          line.number === null ? null : (
            <button
              key={`${line.number}-${i}`}
              type="button"
              onClick={() => cycleMark(line.number! - pane.startLine + 1)}
              className="group absolute left-0 w-full cursor-pointer border-0 bg-transparent p-0"
              style={{ top: i * metrics.lineHeight, height: metrics.lineHeight }}
              title={markTitle(pane.marks[line.number! - pane.startLine + 1])}
            >
              <span className="sr-only">
                {markTitle(pane.marks[line.number! - pane.startLine + 1])}, line {line.number}
                {snippet.panes.length > 1 ? ` of ${pane.title}` : ""}
              </span>
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-[3px] bg-mark opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-80"
              />
            </button>
          ),
        )}
      </div>

      {upright ? (
        <textarea
          value={pane.code}
          onChange={(e) => onChange({ code: e.target.value })}
          onFocus={onActivate}
          onKeyDown={(e) => handleKeys(e, snippet, onChange, tabEscapes)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={snippet.panes.length > 1 ? `Code in ${pane.title}` : "Snippet code"}
          // Which pane this box belongs to. The editor needs it to know whose
          // language a paste should change — with two panes open, the pane
          // the rail happens to be pointed at is not necessarily the pane the
          // code landed in.
          data-pane={pane.id}
          className="absolute resize-none overflow-hidden border-0 bg-transparent p-0 text-transparent outline-none"
          style={{
            left: originX + group.codeX,
            top: originY + group.codeY,
            width: Math.max(
              Math.min(group.codeW + metrics.advance * 2, group.box.w - group.gutterW - group.minimapW - codePadX(snippet.fontSize)),
              40,
            ),
            height: group.codeH + metrics.lineHeight,
            fontFamily: `'${fontFamily}', ui-monospace, monospace`,
            fontSize: snippet.fontSize,
            lineHeight: `${metrics.lineHeight}px`,
            tabSize: snippet.tabSize,
            whiteSpace: "pre",
            caretColor: dark ? "#ffffff" : "#17181c",
            fontVariantLigatures: allowLigatures ? "contextual" : "none",
            opacity: active ? 1 : 0.999,
          }}
        />
      ) : null}
    </>
  );
}

function ariaLabel(snippet: Snippet): string {
  const lines = snippet.panes.reduce((n, p) => n + p.code.split("\n").length, 0);
  const langs = [...new Set(snippet.panes.map((p) => p.lang))].join(" and ");
  return `${langs} snippet, ${lines} line${lines === 1 ? "" : "s"}`;
}

function markTitle(mark: LineMark | undefined): string {
  switch (mark) {
    case "focus":
      return "Focused. Click to mark as added";
    case "add":
      return "Marked as added. Click to mark as removed";
    case "remove":
      return "Marked as removed. Click to flag";
    case "warn":
      return "Flagged. Click to clear";
    default:
      return "Click to focus this line";
  }
}

/**
 * A textarea does none of what people expect from a code editor, so the keys
 * that matter most are handled: Tab indents instead of leaving the field, Enter
 * keeps the current indentation, and Escape arms Tab to move focus out.
 */
function handleKeys(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  snippet: Snippet,
  onChange: (patch: Partial<Pane>) => void,
  tabEscapes: React.RefObject<boolean>,
) {
  const el = e.currentTarget;
  const { selectionStart: start, selectionEnd: end, value } = el;

  if (e.key === "Escape") {
    tabEscapes.current = true;
    return;
  }

  if (e.key === "Tab") {
    if (tabEscapes.current) {
      tabEscapes.current = false;
      return;
    }
    e.preventDefault();
    const indent = " ".repeat(snippet.tabSize);
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;

    if (start !== end && value.slice(start, end).includes("\n")) {
      const blockEnd = value.indexOf("\n", end) === -1 ? value.length : value.indexOf("\n", end);
      const block = value.slice(lineStart, blockEnd);
      const next = e.shiftKey
        ? block.replace(new RegExp(`^( {1,${snippet.tabSize}}|\t)`, "gm"), "")
        : block.replace(/^/gm, indent);
      onChange({ code: value.slice(0, lineStart) + next + value.slice(blockEnd) });
      requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart + next.length));
      return;
    }

    if (e.shiftKey) {
      const line = value.slice(lineStart, start);
      const m = line.match(new RegExp(`( {1,${snippet.tabSize}}|\t)$`));
      if (!m) return;
      const cut = start - m[0].length;
      onChange({ code: value.slice(0, cut) + value.slice(start) });
      requestAnimationFrame(() => el.setSelectionRange(cut, cut));
      return;
    }

    onChange({ code: value.slice(0, start) + indent + value.slice(end) });
    requestAnimationFrame(() => el.setSelectionRange(start + indent.length, start + indent.length));
    return;
  }

  tabEscapes.current = false;

  if (e.key === "Enter" && !e.shiftKey) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const indent = value.slice(lineStart).match(/^[ \t]*/)?.[0] ?? "";
    if (indent.length === 0) return;
    e.preventDefault();
    const insert = `\n${indent}`;
    onChange({ code: value.slice(0, start) + insert + value.slice(end) });
    requestAnimationFrame(() => el.setSelectionRange(start + insert.length, start + insert.length));
  }
}
