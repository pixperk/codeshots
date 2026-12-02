"use client";

import { useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { DEFAULT_SNIPPET, newPane } from "@/lib/snippet";

const THEMES = ["vitesse-dark", "github-dark-default", "tokyo-night", "vitesse-light"];
const CANVASES = ["ribbon-night", "horizon-deep", "aurora", "quartz"];

/**
 * The worked example on a language page, rendered live.
 *
 * It is the same renderer the studio uses, so a language page cannot claim
 * support the product does not actually have. The two buttons exist so a
 * visitor can see the thing respond before deciding whether to open the studio.
 */
export function LanguageExample({ lang, file, code }: { lang: string; file: string; code: string }) {
  const [theme, setTheme] = useState(0);
  const [canvas, setCanvas] = useState(0);

  const snippet = {
    ...DEFAULT_SNIPPET,
    theme: THEMES[theme % THEMES.length],
    background: CANVASES[canvas % CANVASES.length],
    fontSize: 13,
    padding: 40,
    panes: [newPane({ lang, title: file, code, ghostTabs: [] })],
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-[320px] min-w-0 items-center justify-center overflow-hidden rounded-xl border border-rule bg-ink p-4 sm:min-h-[420px] sm:p-6">
        <SnippetCanvas snippet={snippet} scale="fit" maxScale={1} label={`A ${lang} snippet in ${file}`} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTheme((t) => t + 1)}
          className="cursor-pointer rounded-full border border-rule-strong px-4 py-2 text-support text-chalk transition-colors hover:bg-ink"
        >
          Theme
        </button>
        <button
          type="button"
          onClick={() => setCanvas((c) => c + 1)}
          className="cursor-pointer rounded-full border border-rule-strong px-4 py-2 text-support text-chalk transition-colors hover:bg-ink"
        >
          Canvas
        </button>
      </div>
    </div>
  );
}
