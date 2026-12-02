"use client";

import { useEffect, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * Stills of the product, rendered by the product.
 *
 * Nothing on this page is a screenshot taken once and checked in. Each example
 * is the live renderer running the same code path a visitor's own snippet
 * would, which means the page cannot drift out of date and cannot overpromise:
 * if a feature breaks, the marketing page breaks with it.
 */

export type ShowcaseId =
  | "editor"
  | "split"
  | "laptop"
  | "light"
  | "terminal"
  | "ed-vscode"
  | "ed-jetbrains"
  | "ed-xcode"
  | "ed-zed"
  | "ed-sublime"
  | "ed-neovim"
  | "hero";

const BASE_PANE = DEFAULT_SNIPPET.panes[0];

/** One snippet per editor, identical but for the chrome, so the comparison is fair. */
function editorExample(editor: Snippet["editor"], theme: string): Snippet {
  return {
    ...DEFAULT_SNIPPET,
    editor,
    theme,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    background: "ink",
    padding: 0,
    radius: 0,
    shadow: 0,
    inset: false,
    fontSize: 12,
    panes: [
      newPane({
        lang: "typescript",
        title: "retry.ts",
        ghostTabs: ["client.ts"],
        code: `export async function retry<T>(\n  work: () => Promise<T>,\n  { tries = 3 } = {},\n): Promise<T> {\n  let last: unknown;\n\n  for (let i = 0; i < tries; i++) {\n    try {\n      return await work();\n    } catch (err) {\n      last = err;\n      await backoff(i);\n    }\n  }\n\n  throw last;\n}`,
      }),
    ],
  };
}

const EXAMPLES: Record<ShowcaseId, Snippet> = {
  /**
   * The hero shot. The most finished thing the product makes, so somebody
   * who reads nothing else has still seen the destination.
   */
  hero: {
    ...DEFAULT_SNIPPET,
    theme: "vitesse-dark",
    background: "ribbon-night",
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    minimap: true,
    lineNumbers: true,
    indentGuides: true,
    fontSize: 13,
    padding: 52,
    radius: 11,
    shadow: 3,
    panes: [
      newPane({
        lang: "tsx",
        title: "useDebounced.ts",
        ghostTabs: ["useEvent.ts", "index.ts"],
        code: `/** Waits for a value to stop changing before reporting it. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);

  return settled;
}`,
      }),
    ],
  },

  "ed-vscode": editorExample("vscode", "github-dark-default"),
  "ed-jetbrains": editorExample("jetbrains", "dracula"),
  "ed-xcode": editorExample("xcode", "github-light-default"),
  "ed-zed": editorExample("zed", "vitesse-dark"),
  "ed-sublime": editorExample("sublime", "monokai"),
  "ed-neovim": editorExample("neovim", "tokyo-night"),

  editor: {
    ...DEFAULT_SNIPPET,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    breadcrumbs: true,
    minimap: true,
    theme: "github-dark-default",
    background: "horizon-deep",
    fontSize: 12,
    padding: 40,
    shadow: 3,
  },
  split: {
    ...DEFAULT_SNIPPET,
    split: "row",
    theme: "tokyo-night",
    background: "ribbon-dusk",
    fontSize: 13,
    padding: 30,
    panes: [
      newPane({
        lang: "javascript",
        title: "before.js",
        caption: "Before",
        ghostTabs: [],
        marks: { 3: "remove", 4: "remove" },
        code: `function total(items) {\n  let t = 0\n  for (var i=0;i<items.length;i++){\n    t = t + items[i].price\n  }\n  return t\n}`,
      }),
      newPane({
        lang: "typescript",
        title: "after.ts",
        caption: "After",
        ghostTabs: [],
        marks: { 2: "add", 3: "add" },
        code: `function total(items: Item[]) {\n  return items\n    .reduce((t, i) => t + i.price, 0);\n}`,
      }),
    ],
  },
  laptop: {
    ...DEFAULT_SNIPPET,
    device: "laptop",
    tilt: "flat",
    reflection: 0.22,
    sidebar: true,
    activityBar: true,
    statusBar: true,
    minimap: true,
    theme: "catppuccin-mocha",
    background: "bloom-violet",
    fontSize: 10,
    padding: 44,
    shadow: 3,
  },
  light: {
    ...DEFAULT_SNIPPET,
    device: "browser",
    reflection: 0.2,
    theme: "vitesse-light",
    background: "ribbon-day",
    url: "codeshots.app/studio",
    fontSize: 12,
    padding: 36,
    shadow: 3,
  },
  terminal: {
    ...DEFAULT_SNIPPET,
    split: "column",
    theme: "vesper",
    background: "ink",
    fontSize: 12,
    padding: 32,
    statusBar: false,
    panes: [
      newPane({
        lang: "go",
        title: "main.go",
        ghostTabs: [],
        code: `func main() {\n\tif err := run(); err != nil {\n\t\tlog.Fatal(err)\n\t}\n}`,
      }),
      newPane({
        kind: "terminal",
        lang: "shellsession",
        title: "zsh",
        ghostTabs: [],
        code: `$ go build ./... && ./server\nlistening on :8080\n$ curl -s :8080/health\n{"ok":true}`,
      }),
    ],
  },
};

export function Showcase({ id, label, className }: { id: ShowcaseId; label: string; className?: string }) {
  // Rendering six examples on first paint would make the hero wait behind
  // them, so each one waits for the browser to be idle.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const schedule =
      typeof requestIdleCallback === "function"
        ? requestIdleCallback
        : (cb: () => void) => setTimeout(cb, 300);
    const handle = schedule(() => setReady(true));
    return () => {
      if (typeof cancelIdleCallback === "function" && typeof handle === "number") cancelIdleCallback(handle);
    };
  }, []);

  if (!ready) {
    // The placeholder has to be the same box as the render it is standing in
    // for, or the grid reflows under the reader when six of them arrive.
    return <div className={`${className} animate-pulse bg-ink`} aria-hidden style={{ minHeight: 190 }} />;
  }

  return (
    <div className={`flex min-w-0 items-center justify-center overflow-hidden ${className ?? ""}`}>
      <SnippetCanvas snippet={EXAMPLES[id]} scale="fit" maxScale={1} label={label} />
    </div>
  );
}

export { BASE_PANE };
