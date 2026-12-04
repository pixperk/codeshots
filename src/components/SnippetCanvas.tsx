"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { monoFont } from "@/lib/fonts";
import { codePadX, type GroupBox, type Metrics } from "@/lib/render/layout";
import { compose, previewKey } from "@/lib/render/compose";
import { type RenderInput, renderSvg } from "@/lib/render/svg";
import {
  type LineMark,
  type Pane,
  type Snippet,
  nextMark,
} from "@/lib/snippet";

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
  /**
   * The shape to hold while the first render is being measured.
   *
   * Without it the box is a fixed 440x280 until the renderer has run, which
   * is harmless in a studio pane centred in a padded area and ruinous on a
   * page: the hero held its space correctly, then this collapsed it to 280
   * pixels the instant the canvas mounted, then it grew back. Most of a CLS
   * of 0.42 was that one flinch.
   *
   * Given the composition's own proportions, the placeholder is the size the
   * picture is about to be, and nothing moves at all.
   */
  reserve?: { w: number; h: number };
  className?: string;
  label?: string;
};

/**
 * The fit measurement runs before the browser paints, not after.
 *
 * `fitScale` starts at 1, and the effect that corrects it used to run after
 * the commit — so on the frame the render first arrived, the box was painted
 * at full size and then corrected. In a studio pane that is a flicker nobody
 * reports. In the landing hero it was a 296x227 box becoming 296x724 for one
 * frame and back, which is a page jumping half a screen under the reader
 * while they are still deciding whether to stay.
 *
 * A layout effect runs after the DOM is updated and before paint, so the
 * corrected size is the first one shown. On the server there is no layout to
 * measure and React warns about the hook, so this falls back there; the
 * component renders nothing measurable until it is in a browser anyway.
 */
const useFitEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function SnippetCanvas({
  snippet,
  onPaneChange,
  editable = false,
  activePaneId,
  onActivatePane,
  scale = "fit",
  maxScale = 1,
  onState,
  reserve,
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

  const [render, setRender] = useState<{
    metrics: Metrics;
    input: RenderInput;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(1);

  // --- Highlight and render ------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const input = await compose(snippet);
        if (cancelled) return;

        const { svg, metrics } = await renderSvg(input, {
          embedFonts: false,
          uid,
        });
        if (cancelled || !host.current) return;

        // Parsed as XML rather than assigned as innerHTML: the SVG namespace
        // has case-sensitive attributes and element names, and this leaves no
        // room for an HTML parser to normalise one of them away.
        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        const node = doc.documentElement;
        if (node.nodeName === "parsererror")
          throw new Error("the renderer produced invalid SVG");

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
        setError(
          err instanceof Error ? err.message : "could not draw this snippet",
        );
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
  useFitEffect(() => {
    if ((scale !== "fit" && scale !== "fit-width") || !outer.current || !render)
      return;

    const box = outer.current.parentElement;
    if (!box) return;

    const recompute = () => {
      const style = getComputedStyle(box);
      const width =
        box.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const height =
        box.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom);
      if (width <= 0) return;

      const byWidth = width / render.metrics.width;
      // A parent with no height of its own (a column that grows with its
      // content) would otherwise clamp everything to nothing.
      const byHeight =
        scale === "fit-width" || height <= 0
          ? Infinity
          : height / render.metrics.height;
      setFitScale(Math.max(0.05, Math.min(byWidth, byHeight, maxScale)));
    };

    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(box);
    return () => ro.disconnect();
  }, [scale, render, maxScale]);

  const effective = scale === "fit" || scale === "fit-width" ? fitScale : scale;

  useEffect(() => {
    onState?.({
      metrics: render?.metrics ?? null,
      error,
      loading: !render && !error,
    });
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
            : error
              ? { width: 0, height: 0 }
              : reserve
                ? { width: "100%", aspectRatio: `${reserve.w} / ${reserve.h}` }
                : { width: 440, height: 280 }
        }
      >
        {!m && !error ? (
          <div
            className="absolute inset-0 animate-pulse rounded-xl bg-stage-raised"
            aria-hidden
          />
        ) : null}

        <div
          className="absolute top-0 left-0 origin-top-left"
          style={
            m
              ? {
                  width: m.width,
                  height: m.height,
                  transform: `scale(${effective})`,
                }
              : { width: 0, height: 0, overflow: "hidden" }
          }
        >
          <div
            ref={host}
            className="h-full w-full"
            role="img"
            aria-label={label ?? ariaLabel(snippet)}
          />

          {/* A picture pane has nothing to type into. Laying a transparent
              textarea over a screenshot put a caret on somebody's dashboard
              and swallowed every click meant for the picture. */}
          {m && editable && onPaneChange
            ? m.groups
                .filter((group) => !group.pane.shot)
                .map((group) => (
                  <PaneOverlay
                    key={group.pane.id}
                    group={group}
                    metrics={m}
                    snippet={snippet}
                    upright={upright}
                    active={
                      snippet.panes.length === 1 ||
                      group.pane.id === activePaneId
                    }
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

  /**
   * Put the code back into the box when it changed somewhere else.
   *
   * The textarea is uncontrolled, so nothing overwrites what you are typing.
   * The cost of that is this: a change made anywhere but the keyboard — undo,
   * a format, a preset, a pasted share link, picking a template — would leave
   * the box showing the old text.
   *
   * The guard is the whole point. When the change came from typing, the
   * element already holds it and the comparison fails, so nothing is written
   * and the caret is left exactly where the person put it. Only a genuine
   * outside change gets through.
   */
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el && el.value !== pane.code) el.value = pane.code;
  }, [pane.code]);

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
        style={{
          left: originX + group.box.x,
          top: originY + group.codeY,
          width: gutterWidth,
        }}
      >
        {group.lines.map((line, i) =>
          line.number === null ? null : (
            <button
              key={`${line.number}-${i}`}
              type="button"
              onClick={() => cycleMark(line.number! - pane.startLine + 1)}
              className="group absolute left-0 w-full cursor-pointer border-0 bg-transparent p-0"
              style={{
                top: i * metrics.lineHeight,
                height: metrics.lineHeight,
              }}
              title={markTitle(pane.marks[line.number! - pane.startLine + 1])}
            >
              <span className="sr-only">
                {markTitle(pane.marks[line.number! - pane.startLine + 1])}, line{" "}
                {line.number}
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
          ref={box}
          /*
           * Uncontrolled, deliberately, and this is the thing that makes
           * typing feel like an editor rather than like a form field.
           *
           * With `value={pane.code}` every keystroke made a round trip —
           * React re-rendered and wrote the string back into the element —
           * and writing a textarea's value puts the caret at the end. React's
           * own selection restoration covers the ordinary case and not this
           * one: measured, typing `x` between an auto-closed `()` left the
           * caret at 6 in `if (x)` instead of 5, so the `)` typed next had
           * nothing to step over and produced `if (x))`.
           *
           * Uncontrolled, the browser owns the text while you are typing and
           * nothing writes over it. `onChange` still reports every change
           * upward, so state, undo, the picture and the export are exactly as
           * before. The effect below puts the value back only when it changes
           * from somewhere else.
           */
          defaultValue={pane.code}
          onChange={(e) => onChange({ code: e.target.value })}
          onFocus={onActivate}
          onKeyDown={(e) => handleKeys(e, snippet, onChange, tabEscapes)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={
            snippet.panes.length > 1 ? `Code in ${pane.title}` : "Snippet code"
          }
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
              Math.min(
                group.codeW + metrics.advance * 2,
                group.box.w -
                  group.gutterW -
                  group.minimapW -
                  codePadX(snippet.fontSize),
              ),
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
  const lines = snippet.panes.reduce(
    (n, p) => n + p.code.split("\n").length,
    0,
  );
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
/**
 * Edit the box the way the browser does, not the way React does.
 *
 * Every one of these key handlers used to do the same thing: work out the new
 * value, hand it to `onChange`, and put the caret back in a `requestAnimation⁠Frame`.
 * That is correct for one keystroke and wrong for a person typing, because the
 * textarea is a controlled component — its value only changes once React has
 * re-rendered. Type fast enough and the next handler reads `el.value` from
 * before the last edit landed, and decides from stale text. Measured, not
 * guessed: typing `if (x) {` produced `if (x)) {`, because the `)` that should
 * have stepped over the auto-closed one was looking at a value that did not
 * have it yet.
 *
 * `insertText` is the browser's own editing command. It applies to the live
 * element synchronously, so `el.value` is right before the next key arrives;
 * it fires a real `input` event, so React's `onChange` still runs and state
 * still flows the usual way; and it goes onto the native undo stack, so ⌘Z
 * steps through edits one at a time instead of wiping the box.
 *
 * It is formally deprecated and has no replacement for this; every in-browser
 * code editor uses it for exactly this reason. The fallback keeps the old path
 * for anything that refuses.
 */
function replaceRange(
  el: HTMLTextAreaElement,
  from: number,
  to: number,
  text: string,
  onChange: (patch: Partial<Pane>) => void,
  caret?: number,
) {
  el.setSelectionRange(from, to);

  let applied = false;
  try {
    applied = document.execCommand("insertText", false, text);
  } catch {
    applied = false;
  }

  if (!applied) {
    const next = el.value.slice(0, from) + text + el.value.slice(to);
    onChange({ code: next });
    requestAnimationFrame(() => {
      const at = caret ?? from + text.length;
      el.setSelectionRange(at, at);
    });
    return;
  }

  /*
   * The caret is placed after React has committed, not before.
   *
   * `insertText` leaves the caret after what it inserted, which is right for
   * every edit except the ones that put something *behind* it — the closing
   * half of a bracket pair, the closer an Enter pushes onto its own line. For
   * those we want it further back.
   *
   * Setting it straight away does not hold. React saves the selection before
   * it commits a controlled input and restores it afterwards, so it puts back
   * the position `insertText` left, overwriting ours: measured, typing `(`
   * left the caret at 3 in `a()` rather than at 2, which is why every
   * auto-closed pair was being typed past instead of into.
   *
   * A frame later the commit has happened and the position sticks. That is
   * late enough to be overwritten by nothing and early enough that no human
   * keystroke beats it — and the *value* is already correct synchronously, so
   * a key that did arrive first would still read the right text.
   */
  if (caret !== undefined) {
    el.setSelectionRange(caret, caret);
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  }
}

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
      const blockEnd =
        value.indexOf("\n", end) === -1
          ? value.length
          : value.indexOf("\n", end);
      const block = value.slice(lineStart, blockEnd);
      const next = e.shiftKey
        ? block.replace(new RegExp(`^( {1,${snippet.tabSize}}|\t)`, "gm"), "")
        : block.replace(/^/gm, indent);
      replaceRange(el, lineStart, blockEnd, next, onChange);
      el.setSelectionRange(lineStart, lineStart + next.length);
      return;
    }

    if (e.shiftKey) {
      const line = value.slice(lineStart, start);
      const m = line.match(new RegExp(`( {1,${snippet.tabSize}}|\t)$`));
      if (!m) return;
      const cut = start - m[0].length;
      replaceRange(el, cut, start, "", onChange);
      return;
    }

    replaceRange(el, start, end, indent, onChange);
    return;
  }

  tabEscapes.current = false;

  /*
   * Enter, the way an editor does it.
   *
   * Three behaviours, in order of how much they are missed:
   *
   *   - the new line keeps the old line's indentation;
   *   - a line that opens a block indents one level further;
   *   - and if the closer is sitting right there, it goes to its own line at
   *     the original depth, with the caret in the space between.
   *
   * The last one is the one people describe as "it just works": you type
   * `function f() {`, press Enter, and you are inside the body with the brace
   * already closed beneath you.
   */
  if (e.key === "Enter" && !e.shiftKey) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const indent = value.slice(lineStart).match(/^[ \t]*/)?.[0] ?? "";
    const before = value.slice(lineStart, start).trimEnd();
    const after = value.slice(end);

    const opens = /[([{]$/.test(before) || /:$/.test(before);
    const step = " ".repeat(snippet.tabSize);
    const closerNext =
      /^[\s]*[)\]}]/.test(after) && CLOSES_OPENER(before, after);

    if (indent.length === 0 && !opens) return;
    e.preventDefault();

    if (opens && closerNext) {
      // Body line, then the closer on its own line, caret on the body line.
      const insert = `\n${indent}${step}\n${indent}`;
      replaceRange(
        el,
        start,
        end,
        insert,
        onChange,
        start + 1 + indent.length + step.length,
      );
      return;
    }

    replaceRange(el, start, end, `\n${indent}${opens ? step : ""}`, onChange);
    return;
  }

  /*
   * Backspace through indentation a level at a time.
   *
   * Four presses to undo one Tab is the single most tiring thing about typing
   * code into a plain textarea, and the fix is the one every editor ships:
   * inside leading whitespace, delete back to the previous tab stop instead of
   * one character. Anywhere else it is an ordinary backspace, untouched.
   */
  if (e.key === "Backspace" && start === end) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lead = value.slice(lineStart, start);
    if (lead.length > 0 && /^ +$/.test(lead)) {
      const back = lead.length % snippet.tabSize || snippet.tabSize;
      const cut = start - back;
      e.preventDefault();
      replaceRange(el, cut, start, "", onChange);
      return;
    }
  }

  /*
   * Brackets and quotes that close themselves — but only when they should.
   *
   * Auto-closing is the behaviour people most notice missing and most resent
   * when it is done carelessly, because a pair inserted in the wrong place has
   * to be deleted by hand. The two rules that make it welcome rather than
   * tiresome:
   *
   *   - with text selected, the pair wraps the selection rather than replacing
   *     it, which is how you quote something you have just highlighted;
   *   - with nothing selected, it only closes when the next character is the
   *     end of the line or something a closer may sit against. Typing `(`
   *     before an existing word leaves the word alone.
   */
  const pair = PAIRS[e.key];
  if (pair && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (start !== end) {
      e.preventDefault();
      const selected = value.slice(start, end);
      replaceRange(el, start, end, e.key + selected + pair, onChange);
      el.setSelectionRange(start + 1, end + 1);
      return;
    }
    const next = value[start] ?? "";
    // A quote next to a word is almost always closing one already open, so
    // doubling it there produces a stray character rather than a pair.
    const wordish = /[\w$]/.test(value[start - 1] ?? "");
    if (/^$|[\s)\]}>,;:]/.test(next) && !(QUOTES.has(e.key) && wordish)) {
      e.preventDefault();
      replaceRange(el, start, start, e.key + pair, onChange, start + 1);
      return;
    }
  }

  /*
   * Typing a closer that is already there steps over it.
   *
   * Without this, auto-closing is a net loss: every pair it saves you costs a
   * duplicate the moment you type the closing character yourself, which is the
   * reflex nobody unlearns.
   */
  if (
    CLOSERS.has(e.key) &&
    start === end &&
    value[start] === e.key &&
    !e.metaKey &&
    !e.ctrlKey
  ) {
    e.preventDefault();
    el.setSelectionRange(start + 1, start + 1);
    return;
  }
}

/** The closing half of each pair, keyed by the character that opens it. */
const PAIRS: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  '"': '"',
  "'": "'",
  "`": "`",
};

const QUOTES = new Set(['"', "'", "`"]);
const CLOSERS = new Set([")", "]", "}", '"', "'", "`"]);

/** Whether the closer sitting after the caret matches the opener just typed. */
function CLOSES_OPENER(before: string, after: string): boolean {
  const opener = before[before.length - 1];
  const closer = after.trimStart()[0];
  return PAIRS[opener] === closer;
}
