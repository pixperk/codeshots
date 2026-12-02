"use client";

import { useEffect, useRef, useState } from "react";
import { compose } from "@/lib/render/compose";
import { renderSvg } from "@/lib/render/svg";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * The product's own story, told as scroll.
 *
 * A minified line comes in; as the section passes the viewport it dissolves
 * into the formatted version, which settles and sharpens. Both frames are real
 * renderer output — the second one is literally what Prettier returns — so this
 * is a demonstration rather than an animation of a claim.
 *
 * It is the one piece of motion on the page that no other tool of this kind
 * could copy, because copying it would mean running the formatter.
 *
 * Everything is driven by a CSS scroll timeline. No library, no scroll
 * listener, nothing per frame. If the browser has no scroll timelines, or the
 * reader has asked for less motion, both frames simply sit there and the
 * second one is the one you see.
 */

const MESSY = `const retry=async(fn,{tries=3,base=200}={})=>{let last;for(let i=0;i<tries;i++){try{return await fn()}catch(e){last=e;await sleep(Math.random()*base*2**i)}}throw last}`;

const CLEAN = `const retry = async (
  fn,
  { tries = 3, base = 200 } = {},
) => {
  let last;

  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      await sleep(Math.random() * base * 2 ** i);
    }
  }

  throw last;
};`;

function frame(code: string, wrapAt: number): Snippet {
  return {
    ...DEFAULT_SNIPPET,
    theme: "vitesse-dark",
    background: "none",
    padding: 0,
    shadow: 0,
    radius: 10,
    inset: true,
    tabs: true,
    lineNumbers: true,
    fontSize: 14,
    panes: [newPane({ lang: "javascript", title: "retry.js", ghostTabs: [], code, wrapAt })],
  };
}

export function FormatScroll() {
  const before = useRef<HTMLDivElement>(null);
  const after = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const draw = async (snippet: Snippet, host: HTMLDivElement | null) => {
        if (!host) return;
        const { svg } = await renderSvg(await compose(snippet), { embedFonts: false, uid: `fs${host.id}` });
        if (cancelled) return;
        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        const node = doc.documentElement;
        node.setAttribute("width", "100%");
        node.removeAttribute("height");
        node.setAttribute("aria-hidden", "true");
        node.style.display = "block";
        host.replaceChildren(document.importNode(node, true));
      };

      await draw(frame(MESSY, 52), before.current);
      await draw(frame(CLEAN, 0), after.current);
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <figure className="m-0">
      <div className="format-scroll relative overflow-hidden rounded-xl border border-rule bg-void p-5 sm:p-8">
        {/* The formatted frame is the one underneath, so a browser that cannot
            scrub still shows the finished result rather than the mess. */}
        <div id="after" ref={after} className="format-after min-w-0" />
        <div id="before" ref={before} className="format-before absolute inset-5 min-w-0 sm:inset-8" />
        {!ready ? <div className="absolute inset-0 animate-pulse rounded-xl bg-ink" aria-hidden /> : null}
      </div>

      <figcaption className="mt-3 flex flex-wrap items-baseline gap-x-3 text-support text-graphite">
        <span className="font-mono text-[0.8125rem] text-chalk">retry.js</span>
        <span>Scroll, and the paste resolves into what Prettier actually returns for it.</span>
      </figcaption>
    </figure>
  );
}
