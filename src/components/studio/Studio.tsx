"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type CanvasState, SnippetCanvas } from "@/components/SnippetCanvas";
import { Wordmark } from "@/components/Wordmark";
import { detectLanguage } from "@/lib/detect";
import { formatCode, formatterFor, toolNameFor } from "@/lib/format";
import { defaultFilename } from "@/lib/languages";
import { compose } from "@/lib/render/compose";
import { copyImageToClipboard, copyText, downloadBlob, exportSnippet } from "@/lib/render/export";
import { type Pane, type Snippet } from "@/lib/snippet";
import { embedSnippetHtml, encodeSnippet, fits, studioUrl } from "@/lib/state";
import { isCustomTheme } from "@/lib/themes";
import { useSnippet } from "@/lib/useSnippet";
import { Listbox } from "./Listbox";
import { Rail } from "./Rail";

type Note = { id: number; text: string; tone: "ok" | "warn" } | null;

export function Studio() {
  const s = useSnippet();
  const { snippet, update, updatePane, addPane, removePane, undo, redo, reset, hydrated, canUndo, canRedo } = s;

  const [canvas, setCanvas] = useState<CanvasState>({ metrics: null, error: null, loading: true });
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [scale, setScale] = useState(2);
  const [format, setFormat] = useState<"png" | "jpeg" | "webp" | "svg">("png");
  const [activePaneId, setActivePaneId] = useState<string>(snippet.panes[0]?.id ?? "p0");
  const [railOpen, setRailOpen] = useState(false);

  const noteId = useRef(0);
  const say = useCallback((text: string, tone: "ok" | "warn" = "ok") => {
    noteId.current += 1;
    setNote({ id: noteId.current, text, tone });
  }, []);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote((n) => (n?.id === note.id ? null : n)), 4600);
    return () => clearTimeout(t);
  }, [note]);

  // Keep the rail pointed at a pane that still exists.
  useEffect(() => {
    if (!snippet.panes.some((p) => p.id === activePaneId)) {
      setActivePaneId(snippet.panes[0]?.id ?? "");
    }
  }, [snippet.panes, activePaneId]);

  const activePane: Pane = snippet.panes.find((p) => p.id === activePaneId) ?? snippet.panes[0];
  const customTheme = isCustomTheme(snippet.theme) ? s.customThemeFor(snippet.theme) : undefined;

  /**
   * A paste over a whole pane is somebody starting again. That is the one
   * moment where guessing the language is welcome rather than presumptuous, so
   * it happens there and nowhere else — a guess that overrides a deliberate
   * choice mid-edit is worse than no guess at all.
   */
  const onPaste = useCallback(
    (text: string, paneId: string) => {
      const pane = snippet.panes.find((p) => p.id === paneId);
      if (!pane || text.trim().length < 12) return;

      const d = detectLanguage(text);
      if (d.confidence < 0.45 || d.lang === pane.lang) return;

      const patch: Partial<Pane> = { lang: d.lang };
      if (!pane.title || pane.title === defaultFilename(pane.lang)) patch.title = defaultFilename(d.lang);
      updatePane(paneId, patch);

      const tool = toolNameFor(d.lang);
      say(tool ? `Detected ${d.lang}. Press ⌘⇧F to run ${tool}.` : `Detected ${d.lang}.`);
    },
    [snippet.panes, updatePane, say],
  );

  // --- Formatting ----------------------------------------------------------
  const runFormat = useCallback(async () => {
    const pane = activePane;
    if (!pane) return;
    if (!formatterFor(pane.lang)) {
      say(`No formatter parses ${pane.lang}, so the code is left as you pasted it.`, "warn");
      return;
    }

    setBusy("Formatting");
    const result = await formatCode(pane.code, pane.lang, { indent: snippet.tabSize });
    setBusy(null);

    if (!result.ok) {
      say(
        result.reason === "unsupported"
          ? `No formatter parses ${pane.lang}.`
          : `${result.tool} could not parse this: ${result.message}`,
        "warn",
      );
      return;
    }
    if (!result.changed) {
      say(`${result.tool} found nothing to change. It was already clean.`);
      return;
    }
    updatePane(pane.id, { code: result.code }, { coalesce: false });
    say(`Reprinted with ${result.tool}.`);
  }, [activePane, snippet.tabSize, updatePane, say]);

  // --- Export --------------------------------------------------------------
  const doExport = useCallback(async () => {
    setBusy("Exporting");
    try {
      const result = await exportSnippet({
        input: await compose(snippet),
        format,
        scale,
        transparent: snippet.background === "none",
      });
      downloadBlob(result.blob, result.filename);
      say(`Saved ${result.filename}, ${result.width}×${result.height}.`);
    } catch (err) {
      say(err instanceof Error ? err.message : "Export failed.", "warn");
    } finally {
      setBusy(null);
    }
  }, [snippet, format, scale, say]);

  const doCopyImage = useCallback(async () => {
    setBusy("Copying");
    const blob = compose(snippet)
      .then((input) => exportSnippet({ input, format: "png", scale, transparent: snippet.background === "none" }))
      .then((r) => r.blob);

    const outcome = await copyImageToClipboard(blob);
    setBusy(null);

    if (outcome === "copied") say("Image copied. Paste it anywhere.");
    else if (outcome === "unsupported") say("This browser cannot copy images. Use Save instead.", "warn");
    else say("The copy was blocked. Use Save instead.", "warn");
  }, [snippet, scale, say]);

  const doCopyLink = useCallback(async () => {
    const encoded = encodeSnippet(snippet, customTheme);
    const origin = window.location.origin;
    if (!fits(encoded, origin)) {
      say("This composition is too long to fit in a link. Save the image instead.", "warn");
      return;
    }
    history.replaceState(null, "", `#${encoded}`);
    const ok = await copyText(studioUrl(snippet, origin, customTheme));
    say(
      ok
        ? snippet.backgroundImage
          ? "Link copied. Your uploaded background is not included, since it never leaves this tab."
          : "Link copied. It carries the whole snippet, so nothing is stored on a server."
        : "Could not reach the clipboard.",
      ok ? "ok" : "warn",
    );
  }, [snippet, customTheme, say]);

  const doCopyEmbed = useCallback(async () => {
    const encoded = encodeSnippet(snippet, customTheme);
    const origin = window.location.origin;
    if (!fits(encoded, origin)) {
      say("This composition is too long to embed by link.", "warn");
      return;
    }
    const height = (canvas.metrics?.height ?? 400) + 2;
    const ok = await copyText(embedSnippetHtml(snippet, origin, height, customTheme));
    say(ok ? "Embed code copied. The code inside stays selectable." : "Could not reach the clipboard.", ok ? "ok" : "warn");
  }, [snippet, customTheme, canvas.metrics, say]);

  const doCopyCode = useCallback(async () => {
    const text = snippet.panes.map((p) => p.code).join("\n\n");
    say((await copyText(text)) ? "Code copied as text." : "Could not reach the clipboard.");
  }, [snippet.panes, say]);

  // --- Keyboard ------------------------------------------------------------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();

      if (key === "s") {
        e.preventDefault();
        void doExport();
      } else if (key === "c" && e.shiftKey) {
        e.preventDefault();
        void doCopyImage();
      } else if (key === "f" && e.shiftKey) {
        e.preventDefault();
        void runFormat();
      } else if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doExport, doCopyImage, runFormat, undo, redo]);

  const m = canvas.metrics;
  const tool = toolNameFor(activePane?.lang ?? "");

  return (
    <div className="flex h-dvh flex-col bg-stage text-stage-ink">
      {/* ---------------------------------------------------------------- */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-stage-rule border-b px-3 py-2.5 sm:px-4">
        <Link href="/" className="shrink-0" aria-label="Codeshots home">
          <Wordmark className="h-4 w-auto" tone="light" />
        </Link>

        <div className="mx-1 hidden h-5 w-px bg-stage-rule sm:block" aria-hidden />

        <button
          type="button"
          onClick={runFormat}
          disabled={!tool || busy !== null}
          title={tool ? `Reprint with ${tool} (⌘⇧F)` : `No formatter parses ${activePane?.lang}`}
          className="shrink-0 cursor-pointer rounded-md border border-stage-rule px-3 py-1.5 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/40 hover:bg-stage-raised disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy === "Formatting" ? "Formatting…" : "Format"}
        </button>
        {tool ? (
          <span className="hidden shrink-0 text-[12px] text-stage-graphite lg:inline">{tool}</span>
        ) : (
          <span className="hidden shrink-0 text-[12px] text-stage-graphite/70 lg:inline" title="No formatter parses this language, so the code is left exactly as pasted">
            highlight only
          </span>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <IconButton label="Undo" onClick={undo} disabled={!canUndo} shortcut="⌘Z">
            <path d="M3 8h8a4 4 0 0 1 0 8H7" />
            <path d="m6 5-3 3 3 3" />
          </IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!canRedo} shortcut="⌘⇧Z">
            <path d="M17 8H9a4 4 0 0 0 0 8h4" />
            <path d="m14 5 3 3-3 3" />
          </IconButton>

          <div className="mx-1 h-5 w-px bg-stage-rule" aria-hidden />

          <button
            type="button"
            onClick={doCopyImage}
            disabled={busy !== null}
            title="Copy as PNG (⌘⇧C)"
            className="hidden cursor-pointer rounded-md border border-stage-rule px-3 py-1.5 text-[13px] transition-colors hover:border-stage-ink/40 hover:bg-stage-raised disabled:opacity-50 sm:block"
          >
            {busy === "Copying" ? "Copying…" : "Copy image"}
          </button>
          <button
            type="button"
            onClick={doExport}
            disabled={busy !== null}
            title="Save (⌘S)"
            className="cursor-pointer rounded-md bg-stage-ink px-3.5 py-1.5 text-[13px] font-medium text-stage transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy === "Exporting" ? "Saving…" : "Save"}
          </button>

          <button
            type="button"
            onClick={() => setRailOpen((v) => !v)}
            aria-expanded={railOpen}
            className="cursor-pointer rounded-md border border-stage-rule px-3 py-1.5 text-[13px] lg:hidden"
          >
            {railOpen ? "Close" : "Settings"}
          </button>
        </div>
      </header>

      {/* ---------------------------------------------------------------- */}
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <aside
          className={`${
            railOpen ? "flex" : "hidden"
          } h-[55vh] w-full shrink-0 flex-col border-stage-rule border-t lg:flex lg:h-auto lg:w-[320px] lg:border-t-0 lg:border-r`}
        >
          <Rail
            snippet={snippet}
            update={update}
            updatePane={updatePane}
            addPane={addPane}
            removePane={removePane}
            activePaneId={activePane?.id ?? ""}
            setActivePaneId={setActivePaneId}
            customThemes={s.customThemes}
            saveCustomTheme={s.saveCustomTheme}
            deleteCustomTheme={s.deleteCustomTheme}
            starterTheme={s.starterTheme}
            say={say}
          />
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 sm:p-6 lg:p-10"
            onPaste={(e) => {
              const target = e.target;
              if (!(target instanceof HTMLTextAreaElement)) return;
              const text = e.clipboardData.getData("text/plain");
              const selected = target.selectionEnd - target.selectionStart;
              const replacedAll = target.value.length === 0 || selected >= target.value.length - 1;
              if (!replacedAll) return;
              // Let React apply the paste before the language changes under it.
              queueMicrotask(() => onPaste(text, activePane?.id ?? ""));
            }}
          >
            {hydrated ? (
              <SnippetCanvas
                snippet={snippet}
                onPaneChange={updatePane}
                editable
                activePaneId={activePane?.id}
                onActivatePane={setActivePaneId}
                scale="fit"
                // A short snippet is allowed to fill the stage: this is a
                // working screen, and people are judging detail they cannot
                // see at a third of the room's width.
                maxScale={2}
                onState={setCanvas}
                label="Snippet preview"
              />
            ) : null}
          </div>

          {/* A code pane for the cases the overlay cannot serve: a tilted
              window, or anyone who simply prefers a box. */}
          {snippet.tilt !== "flat" || snippet.rotate !== 0 ? (
            <div className="shrink-0 border-stage-rule border-t px-4 py-3">
              <label htmlFor="codepane" className="label mb-2 block text-stage-graphite">
                {activePane?.title || "Code"}
              </label>
              <textarea
                id="codepane"
                value={activePane?.code ?? ""}
                onChange={(e) => updatePane(activePane.id, { code: e.target.value }, { coalesce: true })}
                spellCheck={false}
                rows={6}
                className="stage-scroll w-full resize-y rounded-md border border-stage-rule bg-stage-raised p-3 font-mono text-[13px] leading-relaxed text-stage-ink outline-none focus-visible:border-stage-ink/40"
              />
            </div>
          ) : null}

          {/* ------------------------------------------------------------ */}
          <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-stage-rule border-t px-4 py-2.5 text-[12px] text-stage-graphite">
            {m ? (
              <span className="font-mono tabular-nums">
                {m.width} × {m.height}
                {format !== "svg" ? ` · ${m.width * scale} × ${m.height * scale}` : " · vector"}
              </span>
            ) : (
              <span>Rendering…</span>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-1.5">
                <Listbox
                  compact
                  label="File format"
                  value={format}
                  options={[
                    { value: "png", label: "PNG", hint: "Lossless, with transparency" },
                    { value: "svg", label: "SVG, vector", hint: "Sharp at any size; the text stays text" },
                    { value: "jpeg", label: "JPEG", hint: "Smaller, no transparency" },
                    { value: "webp", label: "WebP", hint: "Smaller than PNG, same quality" },
                  ]}
                  onChange={(v) => setFormat(v as typeof format)}
                />

                {format !== "svg" ? (
                  <Listbox
                    compact
                    label="Pixel scale"
                    value={String(scale)}
                    options={[1, 2, 3, 4, 6].map((v) => ({
                      value: String(v),
                      label: `${v}\u00d7`,
                      hint: v === 2 ? "Retina" : v === 1 ? "Actual size" : undefined,
                    }))}
                    onChange={(v) => setScale(Number(v))}
                  />
                ) : null}
              </div>

              <FooterButton onClick={doCopyImage}>Copy image</FooterButton>
              <FooterButton onClick={doCopyLink}>Copy link</FooterButton>
              <FooterButton onClick={doCopyEmbed}>Copy embed</FooterButton>
              <FooterButton onClick={doCopyCode}>Copy code</FooterButton>
              <FooterButton onClick={reset}>Start over</FooterButton>
            </div>
          </footer>
        </main>
      </div>

      {/* Status messages. Polite, so a screen reader finishes its sentence. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-16 flex justify-center px-4 lg:bottom-14">
        {note ? (
          <p
            className={`pointer-events-auto max-w-md rounded-lg px-3.5 py-2.5 text-[13px] shadow-lg ${
              note.tone === "warn" ? "bg-mark text-white" : "bg-stage-ink text-stage"
            }`}
          >
            {note.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function FooterButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer text-[12px] text-stage-graphite underline-offset-3 transition-colors hover:text-stage-ink hover:underline"
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={shortcut ? `${label} (${shortcut})` : label}
      className="cursor-pointer rounded-md p-1.5 text-stage-graphite transition-colors hover:bg-stage-raised hover:text-stage-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <span className="sr-only">{label}</span>
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
