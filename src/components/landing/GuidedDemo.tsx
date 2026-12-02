"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { formatCode } from "@/lib/format";
import { DEFAULT_SNIPPET, type Pane, type Snippet, newPane } from "@/lib/snippet";
import { encodeSnippet } from "@/lib/state";

/**
 * The demo, as four steps rather than a box of controls.
 *
 * The earlier version put the whole rail in front of somebody who had been on
 * the page for four seconds, with a wall of minified code in the middle of it.
 * That is not a demonstration, it is a cockpit. This walks the same ground one
 * decision at a time: format it, choose how it reads, decide how much editor
 * you want, take it away. One action is live at a time; the rest wait.
 *
 * Each step is the real operation — Format genuinely runs Prettier here — so
 * finishing the walkthrough leaves somebody holding a real export rather than
 * having watched a tour of one.
 */

/** Short enough to read at a glance, ugly enough that formatting is visibly worth it. */
const MESSY = `const toSlug=(s)=>s.toLowerCase().trim().replace(/[^\\w\\s-]/g,'').replace(/[\\s_-]+/g,'-').replace(/^-+|-+$/g,'')`;

const THEMES = ["vitesse-dark", "github-dark-default", "tokyo-night", "catppuccin-mocha", "vitesse-light"];
const THEME_NAMES = ["Vitesse Dark", "GitHub Dark", "Tokyo Night", "Catppuccin", "Vitesse Light"];
const CANVASES = ["ribbon-night", "horizon-deep", "aurora", "bloom-violet", "quartz"];
const CANVAS_NAMES = ["Ribbon", "Horizon", "Aurora", "Bloom", "Quartz"];

type Step = {
  title: string;
  body: string;
  /** The label on the one live action. */
  action: string;
  done: string;
};

const STEPS: Step[] = [
  {
    title: "Format it",
    body: "This came out of a bundle on one line. Prettier runs here, in this tab, and reprints it properly.",
    action: "Format with Prettier",
    done: "Reprinted. That was the real Prettier, not a canned result.",
  },
  {
    title: "Choose how it reads",
    body: "Any VS Code theme, on any generated canvas. The chrome takes its colours from the theme too.",
    action: "Try another look",
    done: "Keep going if you like, or move on.",
  },
  {
    title: "Decide how much editor",
    body: "Tabs, an explorer, a status bar, a minimap drawn from your own tokens. All of it optional.",
    action: "Show the whole editor",
    done: "That is the full capture. Turn parts off whenever you want less.",
  },
  {
    title: "Take it with you",
    body: "PNG up to 6×, or SVG, which stays sharp at any size and keeps the words as real text.",
    action: "Open this in the studio",
    done: "",
  },
];

export function GuidedDemo() {
  const [step, setStep] = useState(0);
  const [snippet, setSnippet] = useState<Snippet>(() => ({
    ...DEFAULT_SNIPPET,
    theme: "vitesse-dark",
    background: "ribbon-night",
    fontSize: 14,
    padding: 32,
    frame: "mac",
    tabs: false,
    lineNumbers: false,
    indentGuides: false,
    sidebar: false,
    activityBar: false,
    statusBar: false,
    breadcrumbs: false,
    minimap: false,
    panes: [newPane({ lang: "javascript", title: "slug.js", ghostTabs: [], code: MESSY, wrapAt: 46 })],
  }));

  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((text: string | null) => {
    setNote(text);
    if (timer.current) clearTimeout(timer.current);
    if (text) timer.current = setTimeout(() => setNote(null), 6000);
  }, []);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const updatePane = useCallback((_id: string, patch: Partial<Pane>) => {
    setSnippet((s) => ({ ...s, panes: [{ ...s.panes[0], ...patch }] }));
  }, []);

  const advance = useCallback(
    async (index: number) => {
      if (index === 0) {
        setBusy(true);
        const result = await formatCode(snippet.panes[0].code, "javascript", { indent: 2, printWidth: 46 });
        setBusy(false);
        if (result.ok) {
          setSnippet((s) => ({
            ...s,
            panes: [{ ...s.panes[0], code: result.code, wrapAt: 0 }],
            tabs: true,
            lineNumbers: true,
            indentGuides: true,
          }));
        }
        say(STEPS[0].done);
        setStep(1);
        return;
      }

      if (index === 1) {
        const next = (look + 1) % THEMES.length;
        setLook(next);
        setSnippet((s) => ({ ...s, theme: THEMES[next], background: CANVASES[next] }));
        say(`${THEME_NAMES[next]} on ${CANVAS_NAMES[next]}.`);
        if (next >= 1) setStep(2);
        return;
      }

      if (index === 2) {
        setSnippet((s) => ({
          ...s,
          sidebar: true,
          activityBar: true,
          statusBar: true,
          minimap: true,
          breadcrumbs: true,
          fontSize: 12,
        }));
        say(STEPS[2].done);
        setStep(3);
      }
    },
    [snippet, look, say],
  );

  const current = STEPS[step];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Where you are. Four marks, the live one in the accent. */}
      <ol className="flex list-none items-center gap-2" aria-label="Walkthrough progress">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-1 items-center gap-2">
            <span
              aria-current={i === step ? "step" : undefined}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                i < step ? "bg-chalk/55" : i === step ? "bg-mark" : "bg-rule-strong"
              }`}
            />
            <span className="sr-only">
              {`Step ${i + 1} of ${STEPS.length}: ${s.title}`}
              {i < step ? ", done" : i === step ? ", current" : ""}
            </span>
          </li>
        ))}
      </ol>

      <div className="min-h-[5.5rem]">
        <p className="label text-graphite-soft">
          Step {step + 1} of {STEPS.length}
        </p>
        <h3 className="mt-1.5 font-display text-[1.5rem] leading-tight tracking-[-0.03em]">{current.title}</h3>
        <p className="mt-2 max-w-[46ch] text-support text-graphite">{current.body}</p>
      </div>

      <div className="flex min-h-[320px] min-w-0 items-center justify-center overflow-hidden rounded-xl border border-rule bg-ink p-3 sm:min-h-[400px] sm:p-5">
        <SnippetCanvas
          snippet={snippet}
          onPaneChange={updatePane}
          editable
          scale="fit"
          maxScale={1}
          label="A snippet you can edit"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {step < 3 ? (
          <button
            type="button"
            onClick={() => void advance(step)}
            disabled={busy}
            className="cursor-pointer rounded-full bg-chalk px-5 py-2.5 text-support font-medium text-void transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {busy ? "Formatting…" : current.action}
          </button>
        ) : (
          <Link
            href={`/studio#${encodeSnippet(snippet)}`}
            className="rounded-full bg-chalk px-5 py-2.5 text-support font-medium text-void transition-opacity hover:opacity-85"
          >
            {current.action}
          </Link>
        )}

        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep(0)}
            className="cursor-pointer text-support text-graphite underline-offset-4 transition-colors hover:text-chalk hover:underline"
          >
            Start over
          </button>
        ) : (
          <span className="text-support text-graphite">or type straight onto it</span>
        )}
      </div>

      <p className="min-h-[1.4rem] text-support text-graphite" aria-live="polite">
        {note ?? ""}
      </p>
    </div>
  );
}
