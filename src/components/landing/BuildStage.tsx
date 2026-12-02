"use client";

import { useEffect, useRef, useState } from "react";
import { compose } from "@/lib/render/compose";
import { renderSvg } from "@/lib/render/svg";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * The hero: the product building itself out of nothing as you scroll.
 *
 * Four states of the same snippet are rendered up front and stacked. Scrolling
 * the stage cross-fades through them — bare code, then the gutter and tabs,
 * then the whole editor, then the finished export on its canvas — while the
 * whole thing scales up towards the viewport.
 *
 * The obvious way to do this would be a scrubbed video, which is how product
 * pages normally pull it off. Rendering the real states instead costs four
 * passes of the actual renderer and buys something a video cannot: what you
 * are watching assemble is the thing the studio will hand you, not a film of
 * it. Nothing here is a mock-up of the product.
 */

/**
 * The snippet on the stage.
 *
 * Chosen for how it photographs: short enough that the editor has presence
 * around it, varied enough that every token colour in the theme gets used —
 * generics, a type annotation, a number, a string, a comment, hook calls — and
 * shaped so the right-hand edge is ragged rather than a block.
 */
const CODE = `/** Waits for a value to stop changing before reporting it. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);

  return settled;
}`;

const BASE: Snippet = {
  ...DEFAULT_SNIPPET,
  theme: "vitesse-dark",
  background: "none",
  padding: 0,
  shadow: 0,
  radius: 12,
  fontSize: 15,
  frame: "none",
  tabs: false,
  sidebar: false,
  activityBar: false,
  statusBar: false,
  breadcrumbs: false,
  minimap: false,
  lineNumbers: false,
  indentGuides: false,
  inset: false,
  panes: [newPane({ lang: "tsx", title: "useDebounced.ts", ghostTabs: ["useEvent.ts", "index.ts"], code: CODE })],
};

/** Four beats: bare code, a window, the whole editor, the finished export. */
const BEATS: Array<{ snippet: Snippet; title: string; body: string }> = [
  {
    snippet: BASE,
    title: "Start with the code",
    body: "Paste it, or type straight onto the picture. The formatter its own community uses runs here, in your browser.",
  },
  {
    snippet: { ...BASE, frame: "mac", tabs: true, lineNumbers: true, indentGuides: true, inset: true },
    title: "It becomes a window",
    body: "Traffic lights, a tab strip with real file icons, a gutter. Every part optional, every colour from the theme.",
  },
  {
    snippet: {
      ...BASE,
      frame: "mac",
      tabs: true,
      lineNumbers: true,
      indentGuides: true,
      inset: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      breadcrumbs: true,
      minimap: true,
    },
    title: "Then a whole editor",
    body: "Explorer, breadcrumbs, a minimap drawn from your own tokens, a status bar on your branch. Or any of six editors.",
  },
  {
    snippet: {
      ...BASE,
      frame: "mac",
      tabs: true,
      lineNumbers: true,
      indentGuides: true,
      inset: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      minimap: true,
      background: "ribbon-night",
      padding: 44,
      shadow: 3,
    },
    title: "And then it is an export",
    body: "On a generated canvas, as vector. Sharp at any size, and the words inside it are still real text.",
  },
];

export function BuildStage() {
  const hosts = useRef<Array<HTMLDivElement | null>>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      for (const [i, beat] of BEATS.entries()) {
        const { svg } = await renderSvg(await compose(beat.snippet), { embedFonts: false, uid: `bs${i}` });
        if (cancelled) return;
        const host = hosts.current[i];
        if (!host) continue;

        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        const node = doc.documentElement;
        node.setAttribute("width", "100%");
        node.removeAttribute("height");
        node.setAttribute("aria-hidden", "true");
        node.style.display = "block";
        host.replaceChildren(document.importNode(node, true));
      }
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="stage" aria-label="How a snippet is built">
      {/* The track is four screens tall; the pin holds one screen of it. */}
      <div className="stage-track h-[320vh]">
        <div className="stage-pin">
          <div className="relative flex w-full max-w-[1180px] flex-col items-center gap-10 px-5 sm:px-8">
            {/* The product shot. Each beat is stacked; the last is the one
                left visible when nothing can scrub. */}
            <div className="stage-subject relative w-full max-w-[760px]">
              {BEATS.map((beat, i) => (
                <div
                  key={beat.title}
                  ref={(el) => {
                    hosts.current[i] = el;
                  }}
                  className={`min-w-0 ${i === 0 ? "relative" : "absolute inset-0"} beat beat-${i + 1}`}
                />
              ))}
              {!ready ? (
                <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-ink" aria-hidden />
              ) : null}
            </div>

            {/* The copy crosses the stage with it. */}
            <div className="relative h-24 w-full max-w-[52ch] text-center">
              {BEATS.map((beat, i) => (
                <div key={beat.title} className={`beat beat-${i + 1} absolute inset-0`}>
                  <h2 className="font-display text-[clamp(1.5rem,3vw,2.1rem)] leading-tight tracking-[-0.03em]">
                    {beat.title}
                  </h2>
                  <p className="mx-auto mt-2 max-w-[46ch] text-support text-graphite">{beat.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
