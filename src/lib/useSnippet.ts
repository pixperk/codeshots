"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { registerCustomTheme } from "./highlight";
import { SAMPLES } from "./samples";
import { DEFAULT_SNIPPET, type Pane, type Snippet, newPane } from "./snippet";
import { clearDraft, loadDraft, saveDraft } from "./drafts";
import { decodeSnippet } from "./state";
import { type CustomTheme, STARTER_CUSTOM, themeId } from "./themes";

const STORAGE_KEY = "codeshots:snippet:v2";
const THEMES_KEY = "codeshots:themes:v1";
const HISTORY_LIMIT = 80;

/**
 * The studio's state: the composition, undo, a saved draft, and the themes
 * somebody has built.
 *
 * Where a composition comes from, in order: the link they opened, then the
 * draft their own browser kept, then the sample. Nothing is uploaded at any
 * point — the draft lives in the browser's own database and a shared link
 * carries everything inside itself, so pasted code never reaches a server.
 */
export function useSnippet() {
  const [snippet, setSnippet] = useState<Snippet>(DEFAULT_SNIPPET);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  /**
   * Nothing was restored: no share link, no `?lang`, no saved draft.
   *
   * Which means this is somebody's first look at the studio, and the editor
   * is showing them a file they did not write. `dirty` nearly answers this
   * already, but not quite — arriving from a share link restores a snippet
   * without marking anything dirty, and that visitor is emphatically not
   * being shown an empty studio.
   */
  const [firstRun, setFirstRun] = useState(false);
  const [, forceHistory] = useState(0);

  const past = useRef<Snippet[]>([]);
  const future = useRef<Snippet[]>([]);
  // Typing should undo in words, not keystrokes; other edits undo one at a time.
  const lastPush = useRef(0);
  /** What the last committed change was, so only like joins like. */
  const lastKind = useRef<false | string>(false);

  // --- Load ----------------------------------------------------------------
  useEffect(() => {
    let saved: CustomTheme[] = [];
    try {
      const raw = window.localStorage.getItem(THEMES_KEY);
      if (raw) saved = JSON.parse(raw) as CustomTheme[];
    } catch {
      saved = [];
    }

    const fromHash = window.location.hash.length > 1 ? decodeSnippet(window.location.hash.slice(1)) : null;

    if (fromHash?.customTheme) {
      // A theme that arrived in a link is kept for the session but not written
      // to their library unless they save it: a link should not quietly add
      // things to somebody's own collection.
      saved = [fromHash.customTheme, ...saved.filter((t) => t.name !== fromHash.customTheme!.name)];
    }

    // Reading the browser's own storage is exactly the "subscribe to an
    // external system" case effects are for, and this runs once on mount. It
    // cannot be a lazy `useState` initialiser because this page is prerendered
    // — the server has no localStorage, so the first client render has to
    // match the server's and the restore has to happen after it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomThemes(saved);
    void Promise.all(saved.map((t) => registerCustomTheme(t).catch(() => {})));

    if (fromHash) {
      setSnippet(fromHash.snippet);
      setHydrated(true);
      return;
    }

    // A language page links here with ?lang=, which should win over a draft:
    // somebody arriving from the Go page wants Go, not yesterday's TypeScript.
    const wanted = new URLSearchParams(window.location.search).get("lang");
    const sample = wanted ? SAMPLES[wanted] : undefined;
    if (sample) {
      setSnippet({
        ...DEFAULT_SNIPPET,
        panes: [newPane({ lang: wanted!, title: sample.file, code: sample.code, ghostTabs: [] })],
      });
      setHydrated(true);
      return;
    }

    /*
     * The draft, from the database, and from the old place once.
     *
     * It used to be the URL encoding in localStorage, which is a format built
     * to fit in a link and therefore one that throws the pictures away. So a
     * composition holding a screenshot did not survive a reload at all: the
     * code came back and the picture did not. Anyone who still has one of
     * those drafts gets it restored here, the once, and from then on it is
     * kept whole.
     */
    void (async () => {
      let restored = await loadDraft();

      if (!restored) {
        try {
          const old = window.localStorage.getItem(STORAGE_KEY);
          const decoded = old ? decodeSnippet(old) : null;
          if (decoded) restored = decoded.snippet;
        } catch {
          // A browser with storage switched off still gets a working editor.
        }
      }

      if (restored) {
        setSnippet(restored);
        setDirty(true);
      } else {
        setFirstRun(true);
      }
      setHydrated(true);
    })();
  }, []);

  // --- Save ----------------------------------------------------------------
  useEffect(() => {
    if (!hydrated || !dirty) return;
    // Later than it was, because a draft holding a screenshot is megabytes
    // rather than kilobytes and there is no sense writing it on every
    // keystroke. The write itself is off the main thread.
    const t = setTimeout(() => {
      void saveDraft(snippet).catch(() => {
        // Over quota, or private mode. The editor keeps working regardless.
      });
    }, 800);
    return () => clearTimeout(t);
  }, [snippet, hydrated, dirty]);

  const bump = useCallback(() => forceHistory((v) => v + 1), []);

  /**
   * Fold this change into the previous history entry, or start a new one.
   *
   * Coalescing used to be decided on time alone: anything marked coalescable
   * within 700ms of the last change joined it. That is right for the case it
   * was written for — a run of keystrokes should undo as one edit, not forty —
   * but it says nothing about *what* changed, so a theme picked just before
   * typing resumed got swallowed into the same entry as the typing. One undo
   * then took back an edit and a theme together, which is not a thing the
   * person ever did, and the rail was left showing the filter for a theme that
   * was no longer applied.
   *
   * So a change now also has to be the *same kind* of change to join the one
   * before it. Keystrokes in one pane share a kind and still collapse; a theme
   * and a keystroke never do, however close together they land.
   */
  const commit = useCallback(
    (next: (current: Snippet) => Snippet, coalesce: false | string = false) => {
      setSnippet((current) => {
        const now = Date.now();
        const sameKind = coalesce !== false && coalesce === lastKind.current;
        if (!(sameKind && now - lastPush.current < 700)) {
          past.current = [...past.current.slice(-HISTORY_LIMIT), current];
          future.current = [];
        }
        lastPush.current = now;
        lastKind.current = coalesce;
        return next(current);
      });
      setDirty(true);
      bump();
    },
    [bump],
  );

  const update = useCallback(
    (patch: Partial<Snippet>, options?: { coalesce?: boolean }) => {
      // Dragging one slider is one change; dragging two is two. The keys of
      // the patch name the kind, so a run of `padding` updates collapses and a
      // `padding` followed by a `theme` does not.
      const kind = options?.coalesce ? `snippet:${Object.keys(patch).sort().join(",")}` : false;
      commit((current) => ({ ...current, ...patch }), kind);
    },
    [commit],
  );

  const updatePane = useCallback(
    (paneId: string, patch: Partial<Pane>, options?: { coalesce?: boolean }) => {
      const wants = options?.coalesce ?? "code" in patch;
      const kind = wants ? `pane:${paneId}:${Object.keys(patch).sort().join(",")}` : false;
      commit(
        (current) => ({
          ...current,
          panes: current.panes.map((p) => (p.id === paneId ? { ...p, ...patch } : p)),
        }),
        kind,
      );
    },
    [commit],
  );

  /**
   * Takes no argument on purpose.
   *
   * It used to accept an optional source pane, which meant wiring it straight
   * to `onClick` handed it a MouseEvent as the pane and crashed the whole
   * editor. A function that is only ever called one way should only be
   * callable one way.
   */
  /**
   * Add a pane, and say which one was added.
   *
   * The id has to come back so the rail can point at the new pane: adding one
   * and leaving the panel on the old one means the next thing you type goes
   * into the file you were already editing.
   *
   * The pane is also built outside the updater rather than inside it. An
   * updater has to be callable twice without consequence, and this one was
   * minting an id from a counter — so under StrictMode it burned two. Building
   * it here makes the updater a pure function of its argument, which is what
   * React asks for, and is the only way the id can be returned at all.
   */
  const addPane = useCallback((): string | null => {
    if (snippet.panes.length >= 4) return null;
    const source = snippet.panes[snippet.panes.length - 1];
    if (!source) return null;

    const copy = newPane({
      lang: source.lang,
      title: nextName(source.title, snippet.panes.map((p) => p.title)),
      code: source.code,
      kind: source.kind,
      startLine: 1,
    });

    commit((current) => ({
      ...current,
      panes: [...current.panes, copy],
      split: current.split === "none" ? "row" : current.split,
    }));

    return copy.id;
  }, [commit, snippet.panes]);

  const removePane = useCallback(
    (paneId: string) => {
      commit((current) => {
        if (current.panes.length <= 1) return current;
        const panes = current.panes.filter((p) => p.id !== paneId);
        return { ...current, panes, split: panes.length === 1 ? "none" : current.split };
      });
    },
    [commit],
  );

  const replace = useCallback((next: Snippet) => commit(() => next), [commit]);

  const undo = useCallback(() => {
    setSnippet((current) => {
      const prev = past.current.pop();
      if (!prev) return current;
      future.current = [current, ...future.current.slice(0, HISTORY_LIMIT)];
      return prev;
    });
    bump();
  }, [bump]);

  const redo = useCallback(() => {
    setSnippet((current) => {
      const [next, ...rest] = future.current;
      if (!next) return current;
      future.current = rest;
      past.current = [...past.current, current];
      return next;
    });
    bump();
  }, [bump]);

  const reset = useCallback(() => {
    replace(DEFAULT_SNIPPET);
    void clearDraft();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      history.replaceState(null, "", window.location.pathname);
    } catch {
      /* nothing to clear */
    }
    setDirty(false);
  }, [replace]);

  // --- Custom themes --------------------------------------------------------
  const saveCustomTheme = useCallback(async (theme: CustomTheme) => {
    await registerCustomTheme(theme);
    setCustomThemes((list) => {
      const next = [theme, ...list.filter((t) => t.name !== theme.name)].slice(0, 24);
      try {
        window.localStorage.setItem(THEMES_KEY, JSON.stringify(next));
      } catch {
        /* a theme that cannot be saved still works for this session */
      }
      return next;
    });
    return themeId(theme);
  }, []);

  const deleteCustomTheme = useCallback((name: string) => {
    setCustomThemes((list) => {
      const next = list.filter((t) => t.name !== name);
      try {
        window.localStorage.setItem(THEMES_KEY, JSON.stringify(next));
      } catch {
        /* nothing to persist */
      }
      return next;
    });
  }, []);

  const customThemeFor = useCallback(
    (id: string) => customThemes.find((t) => themeId(t) === id),
    [customThemes],
  );

  const leaveFirstRun = useCallback(() => setFirstRun(false), []);

  return {
    snippet,
    /** False until the first change of any kind. Used for first-run hints. */
    dirty,
    /** True only on a genuinely empty-handed first visit. */
    firstRun,
    leaveFirstRun,
    update,
    updatePane,
    addPane,
    removePane,
    replace,
    undo,
    redo,
    reset,
    hydrated,
    /*
     * Read from the refs during render, deliberately.
     *
     * The two stacks are refs because they are not what the screen is drawn
     * from — the snippet is — and putting forty history entries into state
     * would re-render the editor every time one was pushed. `bump` forces the
     * render in which these are read, so by the time this runs the stacks are
     * current.
     *
     * The lint rule is right that this is fragile, and the way out is to stop
     * mutating the stacks inside the `setSnippet` updater: under StrictMode
     * that updater runs twice in development, which pushes the same entry
     * twice. Production is unaffected, so this is a tidy-up rather than a bug.
     */
    // eslint-disable-next-line react-hooks/refs
    canUndo: past.current.length > 0,
    // eslint-disable-next-line react-hooks/refs
    canRedo: future.current.length > 0,
    customThemes,
    saveCustomTheme,
    deleteCustomTheme,
    customThemeFor,
    starterTheme: STARTER_CUSTOM,
  };
}

/** `api.ts` beside `api.ts` becomes `api-2.ts`, which is what a person means. */
function nextName(name: string | undefined, taken: string[]): string {
  if (!name) return "untitled.txt";
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 2; i < 20; i++) {
    const candidate = `${stem}-${i}${ext}`;
    if (!taken.includes(candidate)) return candidate;
  }
  return `${stem}-copy${ext}`;
}
