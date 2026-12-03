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

/**
 * How long one beat holds, as a fraction of the viewport's height.
 *
 * The sentinels used to be a quarter of the track each, which sounds even and
 * is not. The track is four screens tall and the pin holds one of them, so the
 * pin is stuck for three screens of scrolling — and dividing *four* screens
 * into quarters against a band at the middle of the viewport gave the first
 * and last beats 270 pixels each while the middle two got 720. The opening
 * card went past in a third of the time the others held for, which is the kind
 * of unevenness you feel without being able to name.
 *
 * So a beat's hold is stated once, here, in the same unit the pin is measured
 * in, and both the track and the sentinels are derived from it.
 */
const HOLD = 55;

/** Four beats: bare code, a window, the whole editor, the finished export. */
/**
 * `fill` makes a beat cover the box, and frames it as a picture.
 *
 * Only the last one needs it, and it needs it for a reason worth writing down:
 * it is the only beat whose snippet has a canvas of its own. Fitted inside the
 * box like the others, its canvas was letterboxed and the page's own black
 * showed around it — two backgrounds, nested, with a visible seam between
 * them.
 *
 * Covering the box fixed that and introduced its own problem: a canvas cut off
 * square at the edge of an invisible box is a hard-edged rectangle that
 * appears out of nowhere, and the four straight lines where it stops are the
 * most conspicuous thing on the page. A radius and a shadow are what make the
 * difference between a torn edge and a photograph — which is the one thing
 * this beat is trying to say it is.
 */
const BEATS: Array<{ snippet: Snippet; title: string; body: string; fill?: boolean }> = [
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
    fill: true,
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

        /*
         * Fitted into the box rather than sizing it.
         *
         * The four snippets are deliberately different — bare code, then a
         * window, then a whole editor, then a canvas — so their natural
         * aspects run from 1.76 to 2.30 and their heights varied by ninety
         * pixels. Stacked and cross-faded, that made every hand-over jump the
         * picture and shove the copy underneath it. Letting each one scale to
         * fit a fixed box keeps the footprint identical, so the only thing
         * that changes between beats is the thing the beat is about.
         */
        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        const node = doc.documentElement;
        node.setAttribute("width", "100%");
        node.setAttribute("height", "100%");
        node.setAttribute("preserveAspectRatio", beat.fill ? "xMidYMid slice" : "xMidYMid meet");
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

  /**
   * Which beat is showing, decided by scroll but *not* driven by it.
   *
   * This used to be four CSS animations on a scroll timeline, so the opacity
   * of each card was a direct function of scroll position. That is the right
   * mechanism for a progress bar and the wrong one for a card: scroll arrives
   * in chunks — a trackpad flick is a handful of large jumps, not a smooth
   * ramp — and a dissolve wired straight to it inherits every one of them. It
   * looked stepped however carefully the ranges were tuned, because the
   * stepping was in the input.
   *
   * So scroll only chooses *which* beat; the dissolve itself is a plain CSS
   * transition with its own easing and its own 520ms, and comes out identical
   * whether you nudge the wheel or throw the page. The distinction is the one
   * the scrollytelling literature draws between scroll-driven and
   * scroll-triggered, and it says reveals belong in the second camp.
   *
   * Four sentinels spaced down the track, each activating as it crosses the
   * middle of the viewport. An observer rather than a scroll handler, so the
   * work happens when a boundary is crossed rather than on every frame.
   */
  /*
   * With reduced motion there is no sequence: the conclusion is shown and the
   * observer never runs. Decided in the initialiser rather than corrected by
   * an effect, so the first paint is already right.
   */
  const [active, setActive] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? BEATS.length - 1
      : 0,
  );
  const marks = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const els = marks.current.filter(Boolean) as HTMLDivElement[];
    if (els.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;


    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const i = els.indexOf(entry.target as HTMLDivElement);
          if (i >= 0) setActive(i);
        }
      },
      /*
       * A thin band across the middle of the screen, and sentinels that each
       * span a quarter of the track — so exactly one is in the band at a time
       * and crossing a boundary hands over cleanly in either direction.
       *
       * The band needs height. An exact `-50% / -50%` leaves a line of zero
       * height, and an intersection of zero area never reports as
       * intersecting, which is why the first attempt sat on beat one for the
       * whole section.
       */
      { rootMargin: "-49.9% 0px -49.9% 0px", threshold: 0 },
    );

    for (const el of els) io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="stage" aria-label="How a snippet is built">
      {/* The pin holds one screen; each beat adds its own hold on top. */}
      <div className="stage-track relative" style={{ height: `${BEATS.length * HOLD + 100}vh` }}>
        {/*
         * One band per beat, each holding for exactly as long as the next.
         * They draw nothing; they exist to be crossed.
         *
         * The half-viewport offset is the observer's band, which sits across
         * the middle of the screen: a sentinel starting at the very top of the
         * track is already half a screen past that band before the pin has
         * even stuck. Adding it back is what makes the first beat hold for as
         * long as the other three.
         */}
        {BEATS.map((beat, i) => (
          <div
            key={`mark-${beat.title}`}
            ref={(el) => {
              marks.current[i] = el;
            }}
            aria-hidden
            className="pointer-events-none absolute inset-x-0"
            style={{ top: `${i * HOLD + 50}vh`, height: `${HOLD}vh` }}
          />
        ))}

        <div className="stage-pin">
          <div className="relative flex w-full max-w-[1180px] flex-col items-center gap-10 px-5 sm:px-8">
            {/* The product shot. Each beat is stacked; the last is the one
                left visible when nothing can scrub. */}
            <div className="stage-subject relative h-[clamp(240px,30vw,380px)] w-full max-w-[860px]">
              {BEATS.map((beat, i) => (
                <div
                  key={beat.title}
                  ref={(el) => {
                    hosts.current[i] = el;
                  }}
                  data-active={i === active}
                  className={`beat absolute inset-0 flex min-w-0 items-center justify-center ${
                    beat.fill
                      ? // The one beat that fills its box is the one that needs
                        // an edge of its own. `overflow-hidden` is what the
                        // radius actually acts on, since the picture inside is
                        // an SVG covering the whole box.
                        "overflow-hidden rounded-[14px] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.75)]"
                      : ""
                  }`}
                />
              ))}
              {!ready ? <div className="absolute inset-0 animate-pulse rounded-xl bg-ink" aria-hidden /> : null}
            </div>

            {/* The copy crosses the stage with it. */}
            {/* A fixed box, tall enough for the longest body at the narrowest
                width, so the copy never reflows the section as it changes. */}
            <div className="relative h-[8.5rem] w-full max-w-[52ch] text-center sm:h-28">
              {BEATS.map((beat, i) => (
                <div key={beat.title} data-active={i === active} className="beat absolute inset-0">
                  <h2 className="font-display text-[clamp(1.5rem,3vw,2.1rem)] leading-[1.1] tracking-[-0.03em] text-balance">
                    {beat.title}
                  </h2>
                  <p className="mx-auto mt-2.5 max-w-[46ch] text-support leading-relaxed text-graphite text-pretty">
                    {beat.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
