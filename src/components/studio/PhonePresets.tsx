"use client";

import { useEffect, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { DEFAULT_SNIPPET, PRESETS, type Pane, type Snippet, newPane } from "@/lib/snippet";

/**
 * The studio's phone edition: pick a look, copy the picture, done.
 *
 * A phone gets a deliberately smaller product rather than the same one
 * squeezed. The desktop rail is six tabs and several dozen controls; on a
 * 390-point screen that was a sheet covering half the display, with sliders
 * too small to aim at and a canvas you could no longer see while you changed
 * it — so changing anything meant closing the thing you changed it with.
 *
 * What survives the cut is the part that does most of the work: the presets.
 * Each one is a complete look, one tap applies it, and the picture is visible
 * the whole time. Everything else is named honestly as living on a desktop,
 * because telling somebody a control exists elsewhere is kinder than hiding
 * it and kinder than giving them a version they cannot use.
 */

const PREVIEW = `export function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}`;

export function PhonePresets({
  snippet,
  update,
  updatePane,
  onFormat,
  tool,
  busy,
}: {
  snippet: Snippet;
  update: (patch: Partial<Snippet>) => void;
  updatePane: (paneId: string, patch: Partial<Pane>) => void;
  onFormat: () => void;
  /** The formatter that parses the current language, if any. */
  tool: string | undefined;
  busy: string | null;
}) {
  const [applied, setApplied] = useState<string | null>(null);

  // Sixteen live renders is a lot to put in front of the first paint of a
  // screen somebody opened to look at their own code.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const schedule =
      typeof requestIdleCallback === "function" ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 200);
    const handle = schedule(() => setReady(true));
    return () => {
      if (typeof cancelIdleCallback === "function" && typeof handle === "number") cancelIdleCallback(handle);
    };
  }, []);

  return (
    <div className="shrink-0 border-stage-rule border-t bg-stage lg:hidden">
      {/*
       * Format sits here rather than in the header.
       *
       * On a phone the header has room for a wordmark and one loud button, and
       * that button is Copy. Format belongs next to the picture it changes and
       * under a thumb, and naming the tool it will run is the difference
       * between a button somebody presses and one they wonder about.
       */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2.5 sm:hidden">
        <button
          type="button"
          onClick={onFormat}
          disabled={!tool || busy !== null}
          className="flex-1 cursor-pointer rounded-lg border border-stage-rule bg-stage-raised px-3 py-2.5 text-[13.5px] font-medium text-stage-ink transition-colors active:bg-stage-rule/40 disabled:opacity-40"
        >
          {busy === "Formatting" ? "Formatting…" : tool ? `Format with ${tool}` : "No formatter for this language"}
        </button>
      </div>

      <div className="flex items-baseline justify-between gap-3 px-4 pt-1 pb-2 sm:pt-3">
        <span className="label shrink-0 text-stage-graphite">Looks</span>
        <span className="truncate text-[11.5px] text-stage-graphite">
          Themes, editors and devices on desktop
        </span>
      </div>

      {/* A scrolling row rather than a grid: it keeps the canvas on screen,
          and a thumb can reach every card without the page moving. */}
      <ul
        className="stage-scroll m-0 flex list-none gap-2 overflow-x-auto px-4 pb-3"
        style={{ scrollSnapType: "x proximity" }}
      >
        {PRESETS.map((preset) => {
          const preview: Snippet = {
            ...DEFAULT_SNIPPET,
            ...preset.apply,
            font: snippet.font,
            panes: [
              newPane({
                lang: "typescript",
                title: "sum.ts",
                ghostTabs: [],
                code: PREVIEW,
                ...(preset.pane ?? { kind: "code" }),
              }),
            ],
          };

          return (
            <li key={preset.id} style={{ scrollSnapAlign: "center" }}>
              <button
                type="button"
                aria-pressed={applied === preset.id}
                onClick={() => {
                  update(preset.apply);
                  if (preset.pane) {
                    for (const p of snippet.panes) updatePane(p.id, preset.pane);
                  }
                  setApplied(preset.id);
                }}
                className={`w-[124px] cursor-pointer overflow-hidden rounded-lg border text-left transition-colors ${
                  applied === preset.id ? "border-stage-ink/70" : "border-stage-rule"
                }`}
              >
                <span className="flex h-[76px] items-center justify-center overflow-hidden bg-stage-raised">
                  {ready ? <SnippetCanvas snippet={preview} scale="fit" maxScale={1} label="" /> : null}
                </span>
                <span className="block truncate border-stage-rule border-t px-2 py-1.5 text-[12px] text-stage-ink">
                  {preset.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
