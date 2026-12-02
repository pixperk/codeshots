"use client";

import { useEffect, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { registerCustomTheme } from "@/lib/highlight";
import { copyText } from "@/lib/render/export";
import { type Snippet } from "@/lib/snippet";
import { decodeSnippet } from "@/lib/state";

/**
 * A snippet embedded in somebody else's page.
 *
 * The drawing is the same SVG the exporter produces, so the embed and the
 * downloaded image are the same picture. What the image cannot do, this can:
 * the code is real text, so it is selectable, searchable by the host page,
 * announced properly by a screen reader, and one button away from the
 * clipboard. That is the thing posting code as a picture normally costs you.
 */
export function Embed() {
  const [snippet, setSnippet] = useState<Snippet | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "bad">("loading");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function read() {
      const hash = window.location.hash.slice(1);
      const decoded = hash ? decodeSnippet(hash) : null;
      if (!decoded) {
        setState("bad");
        return;
      }
      if (decoded.customTheme) {
        await registerCustomTheme(decoded.customTheme).catch(() => {});
      }
      if (cancelled) return;
      setSnippet(decoded.snippet);
      setState("ready");
    }

    void read();
    const onHash = () => void read();
    window.addEventListener("hashchange", onHash);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  if (state === "bad") {
    return <p className="p-4 font-sans text-[14px] text-graphite">This embed link does not carry a snippet.</p>;
  }

  if (!snippet) return <div className="h-40 animate-pulse rounded-lg bg-rule" aria-hidden />;

  const source = snippet.panes.map((p) => p.code).join("\n\n");

  return (
    <figure className="group relative m-0 min-w-0 overflow-hidden">
      <SnippetCanvas snippet={snippet} scale={1} label={`${snippet.panes[0]?.lang ?? "code"} snippet`} />

      {/* The source, for anything that reads rather than looks: screen
          readers, in-page search, translation, and view-source. */}
      <figcaption className="sr-only">
        <pre>
          <code>{source}</code>
        </pre>
      </figcaption>

      <button
        type="button"
        onClick={async () => setCopied(await copyText(source))}
        className="absolute top-2.5 right-2.5 rounded-md border border-white/15 bg-black/45 px-2.5 py-1.5 font-sans text-[12px] text-white/90 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </figure>
  );
}
