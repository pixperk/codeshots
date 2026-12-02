"use client";

import { useEffect, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * One export, large and straight on. This is the hero.
 *
 * It was a fan of five cards, which was wrong in three separate ways, and
 * replacing it fixes all three at once.
 *
 * It was cluttered. Four of the five were half-covered, so what you could
 * actually read was four left edges and one middle — the claim was "there are
 * a lot of these and they all look good" and the evidence was illegible.
 * Linear, whose opening this follows, shows exactly one product shot: straight
 * on, filling the width, lit from behind. One thing shown properly says more
 * than five things shown partially.
 *
 * It was clipped. Five cards at 44% of the width stepping 14% reach the
 * right-hand edge before they are rotated, and the outer two were rotated
 * eight degrees, so their outer halves were cut off by the section's own
 * overflow. A single centred shot has no such arithmetic to get wrong.
 *
 * And it broke under the cursor. The cards overlapped, so hovering one lifted
 * it over its neighbour and the neighbour's visible sliver disappeared
 * underneath — a hover state that destroys the thing next to it.
 *
 * What is here instead is a real export, drawn by the same code the Save
 * button runs: the whole window, every chrome row, at a size where the type is
 * legible. None of it is a screenshot of the product.
 */

const CODE = `export async function retry<T>(
  work: () => Promise<T>,
  { tries = 3, base = 200 } = {},
): Promise<T> {
  let last: unknown;

  for (let i = 0; i < tries; i++) {
    try {
      return await work();
    } catch (err) {
      last = err;
      // Full jitter: spread the herd instead of
      // sending every client back at the same moment.
      const wait = Math.random() * base * 2 ** i;
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  throw last;
}`;

const SHOT: Snippet = {
  ...DEFAULT_SNIPPET,
  theme: "vitesse-dark",
  background: "ribbon-night",
  tabs: true,
  sidebar: true,
  activityBar: true,
  statusBar: true,
  breadcrumbs: false,
  minimap: true,
  lineNumbers: true,
  indentGuides: true,
  fontSize: 13,
  lineHeight: 1.6,
  radius: 12,
  shadow: 3,
  // Small, because the glow behind the shot does what canvas padding used to:
  // the picture sits in the page's own light rather than on a visible mat.
  padding: 34,
  light: 0.4,
  vignette: 0.12,
  panes: [
    newPane({
      lang: "typescript",
      title: "retry.ts",
      ghostTabs: ["client.ts", "index.ts"],
      code: CODE,
    }),
  ],
};

export function Deck() {
  // The largest single render on the page. Holding first paint behind it buys
  // nothing — the copy above is what gets read first.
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
    <div className="hero-shot" aria-label="A Codeshots export: a TypeScript retry function in a VS Code window">
      {ready ? <SnippetCanvas snippet={SHOT} scale="fit-width" maxScale={1.15} label="" /> : null}
    </div>
  );
}
