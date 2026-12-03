"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { SAMPLES } from "@/lib/samples";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * What the studio shows somebody who has never been here before.
 *
 * It used to open on `retry.ts` — a perfectly good file that the visitor did
 * not write, did not ask for, and has to clear out before they can start. It
 * demonstrated the product and obstructed it in the same breath, and it never
 * said the one thing a new arrival needs to know, which is that the next
 * keystroke is theirs.
 *
 * So the first screen says exactly that, and gives one alternative for people
 * who would rather look before they leap: four real exports, drawn by the same
 * renderer as everything else, that load as a starting point when clicked.
 * Both routes leave here immediately and never come back — the moment there is
 * a draft, there is no first visit to handle.
 */

/** Nothing to subscribe to: the platform does not change under us. */
const subscribeNothing = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);

const TEMPLATES = ["typescript", "python", "go", "rust"] as const;

/** A snippet built from one of the language samples, at the studio's default look. */
function templateSnippet(lang: string): Snippet {
  const sample = SAMPLES[lang];
  return {
    ...DEFAULT_SNIPPET,
    panes: [newPane({ lang, title: sample.file, ghostTabs: [], code: sample.code })],
  };
}

export function FirstRun({
  onPick,
  onDismiss,
}: {
  onPick: (snippet: Snippet) => void;
  onDismiss: () => void;
}) {
  /*
   * The shortcut is the whole message, so it has to be the right one: a
   * Windows or Linux visitor told to press Command is being told nothing.
   *
   * Read through `useSyncExternalStore` rather than in an effect, because this
   * page is prerendered — an effect would render one shortcut and correct
   * itself to the other a frame later, which is both a flicker and a
   * hydration mismatch. The build gets the Mac answer, the browser gets its
   * own on its first client render, and React is told the two may differ.
   */
  const meta = useSyncExternalStore(subscribeNothing, isApplePlatform, () => true);

  // Four live renders is four syntax highlights; the prompt should not wait
  // behind them, because the prompt is the part that matters.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const schedule =
      typeof requestIdleCallback === "function" ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 150);
    const handle = schedule(() => setReady(true));
    return () => {
      if (typeof cancelIdleCallback === "function" && typeof handle === "number") cancelIdleCallback(handle);
    };
  }, []);

  return (
    <div className="flex h-full w-full items-center justify-center overflow-auto p-6">
      <div className="w-full max-w-[760px] text-center">
        <p className="mb-5 flex items-center justify-center gap-2" aria-hidden>
          <kbd className="rounded-md border border-stage-rule border-b-2 bg-stage-raised px-3 py-1.5 font-mono text-[15px] text-stage-ink">
            {meta ? "⌘" : "Ctrl"}
          </kbd>
          <kbd className="rounded-md border border-stage-rule border-b-2 bg-stage-raised px-3 py-1.5 font-mono text-[15px] text-stage-ink">
            V
          </kbd>
        </p>

        <h1 className="font-display text-[clamp(1.6rem,3vw,2.1rem)] leading-tight tracking-[-0.03em] text-stage-ink">
          Paste your code
        </h1>
        <p className="mx-auto mt-2.5 max-w-[46ch] text-[13.5px] leading-relaxed text-stage-graphite">
          Press {meta ? "⌘V" : "Ctrl+V"} anywhere on this page. Codeshots works out the language, runs that
          language&rsquo;s own formatter, and draws the editor around it. Nothing is uploaded — your code stays in
          this tab.
        </p>

        <div className="mt-9">
          <p className="label mb-3 text-stage-graphite">Or start from one of these</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {TEMPLATES.map((lang) => {
              const snippet = templateSnippet(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onPick(snippet)}
                  className="group cursor-pointer overflow-hidden rounded-lg border border-stage-rule text-left transition-colors hover:border-stage-ink/40"
                >
                  <span className="flex h-[92px] items-center justify-center overflow-hidden bg-stage-raised">
                    {ready ? <SnippetCanvas snippet={snippet} scale="fit" maxScale={1} label="" /> : null}
                  </span>
                  <span className="block border-stage-rule border-t px-2 py-1.5 font-mono text-[12px] text-stage-ink">
                    {SAMPLES[lang].file}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-7 cursor-pointer text-[12.5px] text-stage-graphite underline-offset-4 transition-colors hover:text-stage-ink hover:underline"
        >
          Skip, and let me look around
        </button>
      </div>
    </div>
  );
}
