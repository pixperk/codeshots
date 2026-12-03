"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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
 *
 * On a touch screen it says something else entirely, for the reason under
 * `pointer` below.
 */

/** Nothing to subscribe to: neither of these changes under us. */
const subscribeNothing = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);

/**
 * Whether this is a finger or a cursor.
 *
 * The first version of this screen asked everybody to press ⌘V, and worked
 * out which modifier to name from the user agent — so an iPhone, being Apple,
 * was told to press Command on a device that has no Command key, no keyboard
 * and no paste shortcut. It was not a slightly worse instruction on a phone;
 * it was the only instruction on the screen and it was impossible to follow.
 *
 * `(hover: none) and (pointer: coarse)` asks the question that actually
 * matters — can this person point at something, or only touch it — rather
 * than guessing from the make of the machine. A laptop with a touchscreen
 * still reports a fine pointer and still gets the shortcut, which is right:
 * it has the keyboard the shortcut needs.
 */
const coarsePointer = () => window.matchMedia("(hover: none) and (pointer: coarse)").matches;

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
  onText,
  onPickImage,
  onDismiss,
}: {
  onPick: (snippet: Snippet) => void;
  /** Code that arrived here rather than through the window's paste handler. */
  onText: (text: string) => void;
  /** Opens the file picker, for somebody who would rather not paste. */
  onPickImage: () => void;
  onDismiss: () => void;
}) {
  /*
   * Both of these are read through `useSyncExternalStore` rather than in an
   * effect, because this page is prerendered — an effect would render one
   * shape and correct itself to the other a frame later, which is both a
   * flicker and a hydration mismatch. The build gets the desktop Mac answer,
   * the browser gets its own on its first client render, and React is told the
   * two may differ.
   */
  const meta = useSyncExternalStore(subscribeNothing, isApplePlatform, () => true);
  const touch = useSyncExternalStore(subscribeNothing, coarsePointer, () => false);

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

  /**
   * The box, shown only once the button has failed to do the job for them.
   *
   * `readText` is the good path and it is not the reliable one: Firefox does
   * not give it to pages at all, Chrome asks a permission question that can be
   * refused, and Safari's own paste confirmation can simply be dismissed. A
   * screen whose single instruction can be refused needs a second route, and a
   * textarea is a route every browser has had for thirty years — long-press,
   * Paste, done.
   *
   * It is hidden until then rather than shown alongside, because two ways to
   * do one thing is a choice nobody arrived wanting to make.
   */
  const [manual, setManual] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (manual) box.current?.focus();
  }, [manual]);

  const fromClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard?.readText?.();
      if (text?.trim()) {
        onText(text);
        return;
      }
      setHint("Your clipboard is empty. Paste into the box instead.");
    } catch {
      setHint("This browser will not hand over the clipboard. Paste into the box instead.");
    }
    setManual(true);
  }, [onText]);

  return (
    /*
     * `justify-center` and an auto margin, not `items-center`.
     *
     * A centred flex child that outgrows its box overflows off the *top*, and
     * the top is unreachable: scrolling starts at zero, which is already past
     * it. On a 390×664 phone that cut the keycaps in half and there was no way
     * to scroll back to them. An auto margin centres the same way and gives
     * the overflow back to the scroll container.
     */
    <div className="flex h-full w-full justify-center overflow-auto p-4 sm:p-6">
      <div className="my-auto w-full max-w-[760px] text-center">
        {touch ? (
          <>
            <h1 className="font-display text-[clamp(1.5rem,6vw,2.1rem)] leading-tight tracking-[-0.03em] text-stage-ink">
              Paste your code
            </h1>
            <p className="mx-auto mt-2 max-w-[38ch] text-[13.5px] leading-relaxed text-stage-graphite">
              Codeshots works out the language and draws the editor around it. Nothing is uploaded.
            </p>

            <button
              type="button"
              onClick={fromClipboard}
              className="mt-5 w-full cursor-pointer rounded-lg bg-stage-ink px-4 py-3 text-[15px] font-medium text-stage transition-opacity active:opacity-80"
            >
              Paste from clipboard
            </button>

            {manual ? (
              <textarea
                ref={box}
                rows={4}
                placeholder="Long-press here and choose Paste"
                onChange={(e) => {
                  const text = e.target.value;
                  if (text.trim()) onText(text);
                }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                // The same reason the studio's own code box turns these off:
                // JetBrains Mono fuses `=>` into one glyph, which is handsome
                // in an exported picture and a menace in a field you type in.
                style={{ fontVariantLigatures: "none", fontFeatureSettings: '"liga" 0, "calt" 0' }}
                className="stage-scroll mt-3 w-full resize-none rounded-lg border border-stage-rule bg-stage-raised p-3 text-left font-mono text-[13px] leading-relaxed text-stage-ink outline-none focus-visible:border-stage-ink/40"
              />
            ) : null}

            {hint ? <p className="mt-2 text-[12.5px] text-stage-graphite">{hint}</p> : null}
          </>
        ) : (
          <>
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
          </>
        )}

        {/*
         * The other half of the product, said once, where somebody arriving
         * will read it.
         *
         * It is the same gesture as pasting code, so it belongs in the same
         * breath rather than behind a mode switch: whichever is on your
         * clipboard is what you get.
         */}
        <p className="mt-5 text-[13px] text-stage-graphite">
          Got a screenshot instead? Paste or drop that too.{" "}
          <button
            type="button"
            onClick={onPickImage}
            className="cursor-pointer text-stage-ink underline-offset-4 transition-colors hover:text-mark hover:underline"
          >
            Choose an image
          </button>
        </p>

        <div className="mt-7 sm:mt-9">
          <p className="label mb-3 text-stage-graphite">Or start from one of these</p>
          {/*
           * A scrolling row on a phone, a grid once there is room.
           *
           * Four cards two-up on a 390-point screen are 165 points wide and
           * 92 tall, which is a thumbnail of an editor: a grey rectangle with
           * grey marks on it. All four looked identical, so the row said
           * nothing except that the screen was full. Scrolling them lets each
           * card be wide enough to read the file name and see the shape of the
           * code, and it keeps the button above in reach.
           */}
          <ul className="stage-scroll m-0 flex list-none gap-2.5 overflow-x-auto px-0 sm:grid sm:grid-cols-4 sm:overflow-visible">
            {TEMPLATES.map((lang) => {
              const snippet = templateSnippet(lang);
              return (
                <li key={lang} className="shrink-0 sm:shrink">
                  <button
                    type="button"
                    onClick={() => onPick(snippet)}
                    className="w-[168px] cursor-pointer overflow-hidden rounded-lg border border-stage-rule text-left transition-colors hover:border-stage-ink/40 sm:w-full"
                  >
                    <span className="flex h-[104px] items-center justify-center overflow-hidden bg-stage-raised sm:h-[92px]">
                      {ready ? <SnippetCanvas snippet={snippet} scale="fit" maxScale={1} label="" /> : null}
                    </span>
                    <span className="block border-stage-rule border-t px-2 py-1.5 font-mono text-[12px] text-stage-ink">
                      {SAMPLES[lang].file}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 cursor-pointer text-[12.5px] text-stage-graphite underline-offset-4 transition-colors hover:text-stage-ink hover:underline sm:mt-7"
        >
          Skip, and let me look around
        </button>
      </div>
    </div>
  );
}
