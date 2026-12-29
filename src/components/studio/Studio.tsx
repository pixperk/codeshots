"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type CanvasState, SnippetCanvas } from "@/components/SnippetCanvas";
import { Wordmark } from "@/components/Wordmark";
import { intoColumns, suggestedColumns } from "@/lib/columns";
import { detectLanguage } from "@/lib/detect";
import { PROJECT_EXTENSION, projectBlob, readProject } from "@/lib/drafts";
import { formatCode, formatterFor, toolNameFor } from "@/lib/format";
import { SHELLS, device } from "@/lib/frames";
import { languageLabel } from "@/lib/languages";
import { compose } from "@/lib/render/compose";
import { copyImageToClipboard, copyText, exportSnippet, saveImage } from "@/lib/render/export";
import { type Pane, forLanguage, hasShot, isShotOnly, newPane, panesHiddenBy, shotPane } from "@/lib/snippet";
import { embedSnippetHtml, encodeSnippet, fits, studioUrl } from "@/lib/state";
import { imageFrom, shotFromFile, shotProblem } from "@/lib/shot";
import { isCustomTheme } from "@/lib/themes";
import { useSnippet } from "@/lib/useSnippet";
import { Listbox } from "./Listbox";
import { FirstRun } from "./FirstRun";
import { ImageEditor } from "./ImageEditor";
import { PhoneBar } from "./PhoneBar";
import { Rail } from "./Rail";

type Note = { id: number; text: string; tone: "ok" | "warn" } | null;

type ExportFormat = "png" | "jpeg" | "webp" | "svg";
const EXPORT_FORMATS: ExportFormat[] = ["png", "jpeg", "webp", "svg"];
const SCALES = [1, 2, 3, 4, 6];


/**
 * The export settings outlive the tab.
 *
 * They are not part of the snippet — they describe how to write the file out,
 * not what the picture is, so they have no business in a share link — but they
 * are still a decision somebody made, and a tool that forgets it on every
 * reload makes them make it again every time. Anyone exporting SVG is
 * exporting SVG repeatedly; that is rather the point of choosing it.
 *
 * Read through `useSyncExternalStore` rather than in an effect, because this
 * page is prerendered: an effect would render PNG, then correct itself to SVG
 * a frame later, which is both a visible flicker and a hydration mismatch.
 * `getServerSnapshot` gives the build the default, the browser gets the stored
 * value on its first client render, and React is told how the two differ.
 */
const EXPORT_KEY = "codeshots:export";

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function readSettings(): Record<string, unknown> {
  try {
    return JSON.parse(window.localStorage.getItem(EXPORT_KEY) ?? "{}") as Record<string, unknown>;
  } catch {
    // A corrupt or blocked store is not worth a broken editor.
    return {};
  }
}

/** Cached so `getSnapshot` returns the same object until something writes. */
let cache: Record<string, unknown> | null = null;

function snapshot(): Record<string, unknown> {
  if (cache === null) cache = readSettings();
  return cache;
}

function writeSetting(key: string, value: unknown) {
  cache = { ...snapshot(), [key]: value };
  try {
    window.localStorage.setItem(EXPORT_KEY, JSON.stringify(cache));
  } catch {
    // Private browsing, a full quota: the export still works either way.
  }
  for (const fn of listeners) fn();
}

const EMPTY: Record<string, unknown> = {};

function useExportSetting<T extends string | number>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): [T, (v: T) => void] {
  const stored = useSyncExternalStore(subscribe, snapshot, () => EMPTY)[key];
  const value = allowed.includes(stored as T) ? (stored as T) : fallback;
  return [value, (v: T) => writeSetting(key, v)];
}

export function Studio() {
  const s = useSnippet();
  const { snippet, update, updatePane, addPane, removePane, undo, redo, reset, hydrated, canUndo, canRedo } = s;

  const [canvas, setCanvas] = useState<CanvasState>({ metrics: null, error: null, loading: true });
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<string | null>(null);

  /**
   * Whether to offer columns for a very tall picture.
   *
   * Set by a long paste and cleared by taking the offer or waving it away.
   * Two gates rather than one: a paste says *when* to look, and the measured
   * composition says *whether* there is anything to say. A line count alone
   * would nag at somebody pasting sixty lines of CSS at eight points, whose
   * picture is a perfectly good shape already.
   */
  const [offerColumns, setOfferColumns] = useState(false);
  const [format, setFormat] = useExportSetting("format", "png", EXPORT_FORMATS);
  const [scale, setScale] = useExportSetting("scale", 2, SCALES);
  const [activePaneId, setActivePaneId] = useState<string>(snippet.panes[0]?.id ?? "p0");

  // Driven by the "Replace" button on the canvas and by the first-run screen.
  const fileInput = useRef<HTMLInputElement>(null);
  const noteId = useRef(0);
  const say = useCallback((text: string, tone: "ok" | "warn" = "ok") => {
    noteId.current += 1;
    setNote({ id: noteId.current, text, tone });
  }, []);

  useEffect(() => {
    if (!note) return;
    // Long enough to read the sentence, short enough not to sit in the picture.
    // It was four and a half seconds, which is most of the time anybody spends
    // judging the change they just made, and all of a short recording.
    const t = setTimeout(() => setNote((n) => (n?.id === note.id ? null : n)), note.tone === "warn" ? 4500 : 3200);
    return () => clearTimeout(t);
  }, [note]);

  /**
   * Say so when the device is hiding a file.
   *
   * A phone screen cannot honestly show two files side by side, so the
   * renderer shows the first and leaves the rest out. That is the right call
   * and the wrong silence: the pane is still listed in the rail, still has a
   * name and code in it, and simply does not appear, which looks like the
   * export dropped it. Nothing is lost — switch the device back and both files
   * return — so this reports what is hidden rather than apologising for it.
   */
  const hidden = panesHiddenBy(snippet);
  const hiddenNames = hidden.map((p) => p.title).join(", ");
  const toldAbout = useRef("");
  useEffect(() => {
    if (toldAbout.current === hiddenNames) return;
    toldAbout.current = hiddenNames;
    if (!hiddenNames) return;
    say(
      hidden.length === 1
        ? `A phone shows one file, so ${hiddenNames} is hidden. It comes back with the device.`
        : `A phone shows one file, so ${hiddenNames} are hidden. They come back with the device.`,
    );
  }, [hiddenNames, hidden.length, say]);

  /*
   * The rail points at a pane that still exists, worked out rather than stored.
   *
   * There used to be an effect here that corrected `activePaneId` whenever the
   * pane it named was removed. It was doing nothing: the fallback on the next
   * line already answers the same question, and every consumer is handed
   * `activePane.id` rather than the raw state. So the effect only ever wrote
   * a value nobody read, one render after it stopped mattering.
   */
  const activePane: Pane = snippet.panes.find((p) => p.id === activePaneId) ?? snippet.panes[0];
  const customTheme = isCustomTheme(snippet.theme) ? s.customThemeFor(snippet.theme) : undefined;

  /**
   * A paste over a whole pane is somebody starting again. That is the one
   * moment where guessing the language is welcome rather than presumptuous, so
   * it happens there and nowhere else — a guess that overrides a deliberate
   * choice mid-edit is worse than no guess at all.
   *
   * It has to be wired to every box the code can be pasted into. It once hung
   * off the canvas alone, so pasting Go into the editor underneath left the
   * language on TypeScript, and the first thing anybody did after pasting —
   * press Format — failed with a parse error about their own correct code.
   */
  const onPaste = useCallback(
    (text: string, paneId: string) => {
      const pane = snippet.panes.find((p) => p.id === paneId);
      if (!pane) return;

      const patch: Partial<Pane> = {};

      /*
       * Line marks belong to the code that was there, so they go with it.
       *
       * They are keyed by line number, which means a focus on line 9 survives
       * pasting a four-line snippet — and then every line of the new code is
       * dimmed out of deference to a line that no longer exists. The renderer
       * now refuses to dim for a mark past the end of the file, which stops
       * the picture going blank, but the marks themselves are still wrong:
       * they annotate lines of a file that has been replaced. A paste over a
       * whole pane is a new file, so it starts unannotated.
       */
      if (Object.keys(pane.marks).length > 0) patch.marks = {};

      const d = detectLanguage(text);
      /*
       * The bar is 0.25, not the 0.45 it was.
       *
       * The detector was getting the answer right and being ignored. Measured
       * across short, unambiguous snippets — the only kind anybody pastes into
       * a screenshot tool — the correct language came back at 0.25 (Python),
       * 0.34 (Go), 0.60 (Rust), 0.67 (SQL, Java), 0.87 (Ruby). Confidence
       * blends absolute evidence with the margin over second place, and three
       * lines of Python never accumulate much absolute evidence however
       * obviously Python they are. At 0.45 the gate threw away a correct
       * answer every time, which is how pasting Python into a Rust pane left
       * it saying Rust.
       *
       * Measured on the other side: prose scores 0.20, a shell one-liner 0.17,
       * an error message 0.07, and anything genuinely unclassifiable comes
       * back as `text` at 0. So 0.25 separates the two populations with the
       * evidence to hand, and `text` is refused outright — it is the
       * detector's way of saying it has no idea, not a language to switch to.
       */
      const switching =
        text.trim().length >= 12 && d.confidence >= 0.25 && d.lang !== "text" && d.lang !== pane.lang;
      if (switching) Object.assign(patch, forLanguage(pane, d.lang, { fresh: true }));

      /*
       * Long enough to be worth saying something about.
       *
       * Sixty lines is where one column starts to lose: at the default type
       * size that is already about three times taller than it is wide, and it
       * only gets worse from there. The offer is not made on this alone —
       * the picture's real shape decides, once it has been measured — but a
       * paste is the moment to look, because it is the only moment somebody
       * acquires four hundred lines at once.
       */
      if (text.split("\n").length >= 60) setOfferColumns(true);

      if (Object.keys(patch).length === 0) return;
      updatePane(paneId, patch);

      if (!switching) return;
      const tool = toolNameFor(d.lang);
      say(tool ? `Detected ${languageLabel(d.lang)}. Press ⌘⇧F to run ${tool}.` : `Detected ${languageLabel(d.lang)}.`);
    },
    [snippet.panes, updatePane, say],
  );

  /*
   * The detector, kept current for the window listener without making that
   * listener re-subscribe on every keystroke — which it would, since `onPaste`
   * closes over the panes.
   */
  const onPasteRef = useRef(onPaste);
  useEffect(() => {
    onPasteRef.current = onPaste;
  }, [onPaste]);

  /**
   * Command-V works without clicking anything first.
   *
   * The first thirty seconds are meant to be: arrive, paste, copy. Requiring
   * somebody to find and click the code before pasting puts a step in the
   * middle of that which has nothing to do with what they came for, and it is
   * an invisible step, so the failure is silent. You press paste on a page
   * that plainly expects it and nothing happens.
   *
   * Anything already focused in a field keeps its own paste; this only takes
   * the ones that would otherwise fall on the floor.
   */
  /**
   * Code arriving from outside the editor, by whatever route.
   *
   * ⌘V on the window is one; a phone tapping "Paste from clipboard" on the
   * first-run screen is another, and it has no clipboard *event* at all — it
   * reads the text itself and hands it over. They do the same three things
   * afterwards, so they share them rather than each remembering to.
   */
  const acceptCode = useCallback(
    (text: string) => {
      const pane = activePane;
      if (!pane) return;
      // Code arriving is the first visit ending, whichever screen it lands on.
      s.leaveFirstRun();
      /*
       * The trailing newline goes.
       *
       * Nearly every file on disk ends with one, and the picture now draws a
       * final empty line when the code has one — which is right while you are
       * typing, and wrong the instant you paste. Pasting a file would add a
       * blank row to the bottom of every export for a character nobody can
       * see. Trailing blank lines are a property of files, not of snippets.
       */
      updatePane(pane.id, { code: text.replace(/\n+$/, "") }, { coalesce: false });
      // The same second step as a paste into the box: detect the language, and
      // drop the line marks that belonged to the code just replaced.
      queueMicrotask(() => onPasteRef.current(text, pane.id));
    },
    [activePane, updatePane, s.leaveFirstRun],
  );

  /**
   * A pasted or dropped image becomes the subject.
   *
   * The same gesture as pasting code, because to the person doing it it is the
   * same gesture: they have something on the clipboard and they want a picture
   * of it. Which half of the product runs is decided by what is on the
   * clipboard, not by a mode they had to choose first.
   */
  /**
   * What the next file off the picker is for.
   *
   * A picture is a pane now, so the same picker serves three errands: start
   * again with this one, add it beside what is there, and swap the one in this
   * pane. A ref rather than state because nothing renders from it, and it is
   * read inside the picker's own change handler.
   */
  const shotErrand = useRef<{ kind: "new" | "add" | "swap"; paneId?: string }>({ kind: "new" });

  const openPicker = useCallback((errand: { kind: "new" | "add" | "swap"; paneId?: string }) => {
    shotErrand.current = errand;
    fileInput.current?.click();
  }, []);

  const acceptShot = useCallback(
    async (file: File) => {
      setBusy("Reading");
      const shot = await shotFromFile(file);
      setBusy(null);
      if (typeof shot === "string") {
        say(shotProblem(shot), "warn");
        return;
      }
      s.leaveFirstRun();

      const errand = shotErrand.current;
      shotErrand.current = { kind: "new" };

      if (errand.kind === "swap" && errand.paneId) {
        updatePane(errand.paneId, { shot, title: shot.alt });
        say("Screenshot replaced.");
        return;
      }

      if (errand.kind === "add" && snippet.panes.length < 4) {
        const made = shotPane(shot);
        // Two panes need a direction, and side by side is the one that reads
        // as a comparison rather than as a scroll.
        const split = snippet.split === "none" ? "row" : snippet.split;
        update({ panes: [...snippet.panes, made], split });
        setActivePaneId(made.id);
        // Where it actually went. It said "beside" whichever way the panes
        // were arranged, which is wrong half the time and wrong in the half
        // where somebody has just chosen Stacked on purpose.
        say(`Screenshot added ${split === "column" ? "below" : "beside"} your code.`);
        return;
      }

      update({ panes: [shotPane(shot)], split: "none", title: "" });
      say("Screenshot loaded. Every canvas, shadow and frame works on it.");
    },
    [update, updatePane, say, s.leaveFirstRun, snippet.panes, snippet.split],
  );

  /**
   * The whole composition, written to a file and read back.
   *
   * The link cannot carry a screenshot — the picture would have to fit in the
   * URL — so a composition holding one had no way of leaving the tab it was
   * made in except as a flat image. This is that way out: a file holding
   * everything, written by the browser, opened by the browser, and never sent
   * anywhere. Sharing one means sending the file, which is the same promise
   * the rest of the product makes about pasted code.
   */
  const projectInput = useRef<HTMLInputElement>(null);

  const saveProject = useCallback(() => {
    const stem =
      (snippet.panes[0]?.shot?.alt || snippet.panes[0]?.title || "codeshots")
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "codeshots";
    const url = URL.createObjectURL(projectBlob(snippet));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${stem}${PROJECT_EXTENSION}`;
    a.click();
    /*
     * Freed on a timer, not immediately. Revoking the URL in the same turn as
     * the click races the download in WebKit, which has not necessarily read
     * the blob by the time `click()` returns.
     */
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    say(`Saved ${stem}${PROJECT_EXTENSION}. It holds everything, pictures included.`);
  }, [snippet, say]);

  const openProject = useCallback(
    async (file: File) => {
      setBusy("Opening");
      const result = await readProject(file);
      setBusy(null);
      if (typeof result === "string") {
        say(result, "warn");
        return;
      }
      s.replace(result);
      s.leaveFirstRun();
      setActivePaneId(result.panes[0]?.id ?? "");
      say("Project opened.");
    },
    [s.replace, s.leaveFirstRun, say],
  );

  /**
   * Open while the image itself is being edited.
   *
   * Editing is a place rather than a mode layered over the canvas, for the
   * reason written at the top of `ImageEditor`: a crop judged through a device
   * shell, a lean and a reflection is a crop judged through three things that
   * are not the image, and the rectangle did not even name the right pixels.
   */
  const [wantsEditor, setWantsEditor] = useState(false);

  /*
   * Derived, not synchronised. There is no image to edit when there is no
   * image, and an effect that closed the editor after the fact would render
   * the editor once with nothing in it.
   */
  /**
   * The picture being worked on: the pane you are pointed at, if it holds one,
   * and otherwise the first that does.
   *
   * A composition can hold several now, so "the screenshot" is no longer a
   * thing the studio can name on its own. Following the active pane is what
   * makes a strip above a two-pane picture act on the half you clicked.
   */
  const shotTarget = activePane?.shot ? activePane : snippet.panes.find((pane) => pane.shot);

  const editing = wantsEditor && !!shotTarget;

  /*
   * How many columns this picture wants, or one if it is fine as it is.
   *
   * Only ever offered for a single pane of code: splitting one of several
   * panes would rearrange a layout somebody has already chosen, and a
   * screenshot has no lines to divide.
   */
  const columnOffer =
    offerColumns && canvas.metrics && snippet.panes.length === 1 && !hasShot(snippet)
      ? suggestedColumns(canvas.metrics.width, canvas.metrics.height)
      : 1;

  const splitIntoColumns = useCallback(
    (count: number) => {
      const pane = snippet.panes[0];
      if (!pane) return;
      const panes = intoColumns(pane, count);
      setOfferColumns(false);
      if (panes.length < 2) return;
      update({ panes, split: "row" });
      setActivePaneId(panes[0].id);
      say(`Split into ${panes.length} columns. The line numbers carry on across them.`);
    },
    [snippet.panes, update, say, setOfferColumns],
  );

  useEffect(() => {
    function onWindowPaste(e: ClipboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input, textarea, select, [contenteditable='true']")) return;

      // An image wins over text: a screenshot copied from a capture tool often
      // carries a filename alongside it, and that filename is not what anybody
      // meant to paste.
      const image = imageFrom(e.clipboardData);
      if (image) {
        e.preventDefault();
        void acceptShot(image);
        return;
      }

      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      if (!activePane) return;

      e.preventDefault();
      acceptCode(text);
    }

    window.addEventListener("paste", onWindowPaste);
    return () => window.removeEventListener("paste", onWindowPaste);
  }, [activePane, acceptCode, acceptShot]);

  /*
   * Dropping a file anywhere on the page does the same thing.
   *
   * Both listeners are needed: without `dragover` being cancelled the browser
   * navigates away to the file, which loses whatever was in the editor.
   */
  /**
   * Whether a file is being dragged over the window right now.
   *
   * Dropping has always worked and never looked like it would: the page sat
   * completely inert while a file hovered over it, so the only way to find out
   * whether this was a thing you could do was to let go and see. A target that
   * appears while you are still holding the file answers that before the
   * decision has to be made.
   */
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    /*
     * A depth counter, not a boolean.
     *
     * `dragenter` and `dragleave` fire for every element the pointer crosses,
     * so moving across the canvas fires a leave for the element behind and an
     * enter for the one in front, in that order. Toggling a flag on each makes
     * the target flicker on and off all the way across the page; counting the
     * pairs is the arrangement that does not.
     */
    let depth = 0;
    const holdingFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));

    const enter = (e: DragEvent) => {
      if (!holdingFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!holdingFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (!holdingFiles(e)) return;
      // Without this the browser navigates away to the file, which loses
      // whatever was in the editor.
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      const image = imageFrom(e.dataTransfer);
      if (!image) return;
      e.preventDefault();
      void acceptShot(image);
    };

    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [acceptShot]);


  /**
   * One paste handler, for every textarea the code can arrive in.
   *
   * `fallbackId` is only that. The pane that matters is the one the code
   * actually landed in, which the box itself names — with a Go file and a
   * terminal stacked, pasting TypeScript into the Go pane was changing the
   * language of whichever pane the rail happened to be pointed at, so the
   * shell session became JavaScript and the Go file stayed Go.
   */
  const pasteHandler = useCallback(
    (e: React.ClipboardEvent, fallbackId: string) => {
      const target = e.target;
      if (!(target instanceof HTMLTextAreaElement)) return;
      const paneId = target.dataset.pane ?? fallbackId;
      const text = e.clipboardData.getData("text/plain");
      const selected = target.selectionEnd - target.selectionStart;
      const replacedAll = target.value.length === 0 || selected >= target.value.length - 1;
      if (!replacedAll) return;
      // Let React apply the paste before the language changes under it.
      queueMicrotask(() => onPaste(text, paneId));
    },
    [onPaste],
  );

  // --- Formatting ----------------------------------------------------------

  const runFormat = useCallback(async () => {
    const pane = activePane;
    if (!pane) return;

    /**
     * What the code in front of us looks like, when the language on file
     * cannot account for it.
     *
     * Detection on paste catches most of this, but not all: code can arrive by
     * typing, by a share link, or in a paste small enough to be an edit. When
     * the formatter then refuses to parse perfectly good code, the likeliest
     * explanation by far is that it is being shown the wrong language, and the
     * person is owed that answer rather than a parse error about their own
     * correct file.
     */
    const second = (): string[] => {
      const d = detectLanguage(pane.code);
      /*
       * A much weaker bar than the one paste detection uses, and deliberately.
       *
       * Paste detection is a guess made against no evidence, so it has to be
       * confident before it overrules you. This runs only after the formatter
       * has refused to parse the file, which is hard evidence that the
       * language on record is wrong — so the question is no longer "am I sure
       * enough to change this" but "is there anything better than the thing
       * that just failed". Almost anything is.
       *
       * The runners-up are tried too. Detection reports them precisely because
       * its first choice is not always right, and when the first choice has no
       * formatter the second one often does.
       */
      return [d.lang, ...d.alternatives].filter((lang) => lang !== pane.lang && formatterFor(lang));
    };

    /**
     * Try each candidate until one parses, and say nothing unless one does.
     *
     * A retry that announces its own failure is worse than no retry: the
     * person asked to format TypeScript and would be told that Go could not
     * be parsed either, about a language they never chose. So a failed guess
     * is discarded in silence and the original complaint stands.
     */
    const retry = async (): Promise<boolean> => {
      for (const lang of second()) {
        const attempt = await formatCode(pane.code, lang, { indent: snippet.tabSize });
        if (!attempt.ok) {
          // A formatter this browser cannot run is not a wrong guess about the
          // language — it is the right guess and a missing engine, and the
          // person needs to hear that rather than the next language along.
          if (attempt.reason === "no-wasm") {
            say(
              `${attempt.tool} needs WebAssembly, which this browser has turned off. Open Codeshots in Chrome, Brave or Firefox to format — everything else here still works.`,
              "warn",
            );
            return true;
          }
          continue;
        }

        const patch: Partial<Pane> = { ...forLanguage(pane, lang, { fresh: true }) };
        if (attempt.changed) patch.code = attempt.code;
        updatePane(pane.id, patch, { coalesce: false });
        say(
          attempt.changed
            ? `That is ${languageLabel(lang)}, not ${languageLabel(pane.lang)}. Switched, and reprinted with ${attempt.tool}.`
            : `That is ${languageLabel(lang)}, not ${languageLabel(pane.lang)}. Switched; ${attempt.tool} found nothing to change.`,
        );
        return true;
      }
      return false;
    };

    if (!formatterFor(pane.lang)) {
      setBusy("Formatting");
      const rescued = await retry();
      setBusy(null);
      if (!rescued) {
        say(`No formatter parses ${languageLabel(pane.lang)}, so the code is left as you pasted it.`, "warn");
      }
      return;
    }

    setBusy("Formatting");
    const result = await formatCode(pane.code, pane.lang, { indent: snippet.tabSize });
    setBusy(null);

    if (!result.ok) {
      setBusy("Formatting");
      const rescued = await retry();
      setBusy(null);
      if (rescued) return;

      /*
       * Nothing could parse it, so say which of the two reasons it is.
       *
       * When detection is confident about a language that simply has no
       * formatter here — Rust, Swift, Kotlin — complaining that the *current*
       * language could not be parsed sends people to change a setting that
       * will not help. Naming the language it actually looks like, and saying
       * there is no formatter for it, is the end of the matter.
       */
      const looksLike = detectLanguage(pane.code);
      if (looksLike.confidence >= 0.45 && looksLike.lang !== pane.lang && !formatterFor(looksLike.lang)) {
        say(
          `This looks like ${languageLabel(looksLike.lang)}, and no formatter here parses it. The code is left as you wrote it.`,
          "warn",
        );
        return;
      }

      say(
        result.reason === "no-wasm"
          ? // Not a wrong language: a browser that cannot run the tool. Safari
            // in Lockdown Mode removes WebAssembly, and most of these
            // formatters are the upstream binary compiled to it.
            `${result.tool} needs WebAssembly, which this browser has turned off. Open Codeshots in Chrome, Brave or Firefox to format — everything else here still works.`
          : result.reason === "unsupported"
            ? `No formatter parses ${languageLabel(pane.lang)}.`
            : // Naming the language is the whole point of the message. "'(' expected"
              // tells you nothing on its own; "could not parse this as TypeScript"
              // tells you to go and change the language, which is the fix.
              `${result.tool} could not parse this as ${languageLabel(pane.lang)}. If it is not ${languageLabel(
                pane.lang,
              )}, set the language under Panes.`,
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
      const where = await saveImage(result.blob, result.filename);
      if (where === "cancelled") return;
      say(
        where === "shared"
          ? `${result.filename}, ${result.width}×${result.height}. Choose Save Image to keep it.`
          : `Saved ${result.filename}, ${result.width}×${result.height}.`,
      );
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
        ? hasShot(snippet)
          ? "Link copied, but not the screenshot: it never leaves this tab, and no URL could carry it. Save the image instead."
          : snippet.backgroundImage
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
    if (hasShot(snippet)) {
      // An embed is a link, and a link cannot carry the image.
      say("A screenshot cannot be embedded by link. Save the image instead.", "warn");
      return;
    }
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
      {/* One row, always. It used to wrap, so on a phone the logo, the
          formatter and the primary action each took a line of their own and
          the header was a third of the screen. */}
      <header className="flex shrink-0 items-center gap-x-2 border-stage-rule border-b px-3 py-2.5 sm:px-4">
        <Link href="/" className="shrink-0" aria-label="Codeshots home">
          <Wordmark className="h-4 w-auto" tone="light" />
        </Link>

        {/*
         * The formatter, and only where there is something to format.
         *
         * With a screenshot on the canvas there is no code, no language and
         * no formatter, so a Format button and the name of a formatter beside
         * it are two claims about a file that does not exist. The same reason
         * the gutter, the tab strip and the status bar stand down.
         */}
        {!isShotOnly(snippet) ? (
          <>
            <div className="mx-1 hidden h-5 w-px bg-stage-rule sm:block" aria-hidden />

            <button
              type="button"
              onClick={runFormat}
              disabled={!tool || busy !== null}
              title={tool ? `Reprint with ${tool} (⌘⇧F)` : `No formatter parses ${activePane?.lang}`}
              className="hidden shrink-0 cursor-pointer rounded-md border border-stage-rule px-3 py-1.5 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/40 hover:bg-stage-raised disabled:cursor-not-allowed disabled:opacity-40 sm:block"
            >
              {busy === "Formatting" ? "Formatting…" : "Format"}
            </button>
            {tool ? (
              <span className="hidden shrink-0 text-[12px] text-stage-graphite lg:inline">{tool}</span>
            ) : (
              <span
                className="hidden shrink-0 text-[12px] text-stage-graphite/70 lg:inline"
                title="No formatter parses this language, so the code is left exactly as pasted"
              >
                highlight only
              </span>
            )}
          </>
        ) : null}

        <div className="ml-auto flex items-center justify-end gap-1.5">
          {/*
           * A way in that is not a keyboard shortcut.
           *
           * Pasting is the fastest route and it is invisible: nothing on the
           * screen says an image would be accepted, so the only people who
           * find it are the ones already told. A named button is how the
           * feature stops being a secret.
           *
           * It sits before the divider with Undo and Redo because it is an
           * input, like them, rather than an output like Copy and Save.
           */}
          <button
            type="button"
            onClick={() => openPicker({ kind: "new" })}
            title="Use a screenshot instead of code"
            className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-stage-graphite transition-colors hover:bg-stage-raised hover:text-stage-ink"
          >
            <svg viewBox="0 0 20 20" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="2.5" y="4" width="15" height="12" rx="2" />
              <path d="m2.5 13 4-3.5 3.5 3 3-2.5 4 3.5" />
              <circle cx="7" cy="7.75" r="1.1" />
            </svg>
            <span className="hidden sm:inline">Screenshot</span>
          </button>

          <div className="mx-1 hidden h-5 w-px bg-stage-rule sm:block" aria-hidden />

          <span className="hidden items-center gap-1.5 sm:flex">
          <IconButton label="Undo" onClick={undo} disabled={!canUndo} shortcut="⌘Z">
            <path d="M3 8h8a4 4 0 0 1 0 8H7" />
            <path d="m6 5-3 3 3 3" />
          </IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!canRedo} shortcut="⌘⇧Z">
            <path d="M17 8H9a4 4 0 0 0 0 8h4" />
            <path d="m14 5 3 3-3 3" />
          </IconButton>
          </span>

          <div className="mx-1 hidden h-5 w-px bg-stage-rule sm:block" aria-hidden />

          {/* Copy is the loud one, and Save is not.
              Almost nobody wants a file on disk; they want the picture in the
              message they are already writing. Copy used to be the quiet
              outlined button — hidden altogether on a narrow screen — while
              the filled button downloaded a PNG somebody then has to go and
              find. The hierarchy was backwards. */}
          <button
            type="button"
            onClick={doCopyImage}
            disabled={busy !== null || s.firstRun}
            title="Copy as PNG (⌘⇧C)"
            className="cursor-pointer rounded-md bg-stage-ink px-3.5 py-1.5 text-[13px] font-medium text-stage transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy === "Copying" ? "Copying…" : "Copy image"}
          </button>
          <button
            type="button"
            onClick={doExport}
            disabled={busy !== null || s.firstRun}
            title="Save (⌘S)"
            className="hidden cursor-pointer rounded-md border border-stage-rule px-3 py-1.5 text-[13px] transition-colors hover:border-stage-ink/40 hover:bg-stage-raised disabled:opacity-50 sm:block"
          >
            {busy === "Exporting" ? "Saving…" : "Save"}
          </button>


        </div>
      </header>

      {/* ---------------------------------------------------------------- */}
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        {/* Desktop only. On a phone the rail covered half the screen with
            controls too small to aim at, and hid the picture you were
            changing; `PhoneBar` below the canvas replaces it. */}
        <aside className="hidden w-full shrink-0 flex-col border-stage-rule lg:flex lg:h-auto lg:w-[320px] lg:border-r">
          <Rail
            snippet={snippet}
            update={update}
            updatePane={updatePane}
            addPane={addPane}
            removePane={removePane}
            onAddShot={() => openPicker({ kind: "add" })}
            onEditShot={() => setWantsEditor(true)}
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
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 sm:p-6 lg:p-10"
            onPaste={(e) => pasteHandler(e, activePane?.id ?? "")}
          >
            {/*
             * The offer, where the problem is visible.
             *
             * Four hundred lines in one column is a picture fifteen times
             * taller than it is wide. It exports, and every platform it is
             * posted to shrinks it to fit, at which size the code is a grey
             * texture. Columns are what print has always done about this, and
             * the thing that makes it read as one listing rather than four
             * snippets is that the line numbers carry on across the break.
             *
             * It is an offer and not a rule: it says what it would do, does
             * nothing until asked, and goes away for good if waved off. Undo
             * takes it back like any other change.
             */}
            {hydrated && columnOffer > 1 ? (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-3">
                <div className="pointer-events-auto flex max-w-[min(92vw,620px)] items-center gap-3 rounded-full border border-stage-rule bg-stage/90 py-1.5 pr-1.5 pl-4 text-[12.5px] backdrop-blur">
                  <span className="min-w-0 truncate text-stage-graphite">
                    <span className="text-stage-ink">That is a very tall picture.</span> Run it in columns?
                  </span>
                  <button
                    type="button"
                    onClick={() => splitIntoColumns(columnOffer)}
                    className="shrink-0 cursor-pointer rounded-full bg-stage-ink px-3 py-1 font-medium text-stage transition-opacity hover:opacity-85"
                  >
                    {columnOffer} columns
                  </button>
                  <button
                    type="button"
                    aria-label="Leave it as one column"
                    onClick={() => setOfferColumns(false)}
                    className="shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-stage-graphite transition-colors hover:text-stage-ink"
                  >
                    No thanks
                  </button>
                </div>
              </div>
            ) : null}

            {hydrated && shotTarget?.shot && !editing ? (
              /*
               * What is on the canvas, and the way back.
               *
               * Without this a pasted screenshot is a trap: the picture
               * changes completely, the editor controls stop appearing to do
               * anything, and nothing on screen says why or how to undo it.
               * One line above the canvas answers both.
               *
               * Three controls, not six, and one of them is the obvious one.
               * The row this replaced offered Crop, Trim edges, Undo crop,
               * Replace and Back to code at identical weight, as underlined
               * text, which asked somebody to read five options to do the one
               * thing they came to do. The rest live inside the editor, where
               * the picture they act on is actually visible.
               */
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-3">
                <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-stage-rule bg-stage/90 py-1.5 pr-1.5 pl-3.5 text-[12.5px] backdrop-blur">
                  <span className="max-w-[22ch] truncate text-stage-ink">{shotTarget.shot.alt}</span>
                  <span className="text-stage-graphite tabular-nums">
                    {shotTarget.shot.w} × {shotTarget.shot.h}
                  </span>
                  <button
                    type="button"
                    onClick={() => setWantsEditor(true)}
                    className="ml-1 cursor-pointer rounded-full bg-stage-ink px-3 py-1 font-medium text-stage transition-opacity hover:opacity-85"
                  >
                    Edit image
                  </button>
                  <button
                    type="button"
                    /*
                     * Swaps the picture in *this* pane, and nothing else.
                     *
                     * It asked for a whole new composition, which is what the
                     * Screenshot button in the header does and emphatically
                     * not what a button labelled Replace sitting next to one
                     * picture's name should do: replacing the screenshot in a
                     * two pane composition threw the code pane away.
                     */
                    onClick={() => openPicker({ kind: "swap", paneId: shotTarget.id })}
                    className="cursor-pointer rounded-full px-2.5 py-1 text-stage-graphite transition-colors hover:text-stage-ink"
                  >
                    Replace
                  </button>
                  {/*
                   * No "add code" here, deliberately.
                   *
                   * A screenshot on its own is drawn with the editor chrome
                   * stood down: no tab strip, no gutter, no status bar, just
                   * the picture. Putting a code pane beside it brings all of
                   * that back at once — and brings it back carrying defaults
                   * nobody chose, a sample file name and two ghost tabs, which
                   * is a worse picture than the one that was on screen a
                   * moment earlier.
                   *
                   * Mixing is still there and runs the other way: start from
                   * code, where the chrome is already yours, and add the
                   * picture to it from the Panes tab. That ordering produces
                   * the composition people actually want, and this one mostly
                   * produced an undo.
                   */}
                  <button
                    type="button"
                    onClick={() => {
                      // The last picture leaves an empty editor rather than an
                      // empty composition; one of several just closes.
                      const rest = snippet.panes.filter((pane) => pane.id !== shotTarget.id);
                      const panes = rest.length ? rest : [newPane({ lang: "typescript" })];
                      update({ panes, split: panes.length > 1 ? snippet.split : "none" });
                      setActivePaneId(panes[0].id);
                      say(rest.length ? "Screenshot closed." : "Back to code.");
                    }}
                    className="cursor-pointer rounded-full px-2.5 py-1 text-stage-graphite transition-colors hover:text-stage-ink"
                  >
                    {snippet.panes.length > 1 ? "Close it" : "Back to code"}
                  </button>
                </div>
              </div>
            ) : null}

            {hydrated && editing && shotTarget?.shot ? (
              <ImageEditor
                shot={shotTarget.shot}
                /*
                 * The device, as the layout computed it for this very
                 * composition. Absent with no device, where the window is
                 * whatever the picture needs and there is nothing to fit into.
                 */
                /*
                 * What the picture has to fit into, as the layout computed it
                 * for this very composition: the device if there is one, the
                 * other panes if there are any, and the window either way.
                 *
                 * Left out only when there is nothing to fit into — one pane,
                 * no device — because then the window was measured from the
                 * picture and an outline drawn exactly on its own edges tells
                 * nobody anything.
                 */
                frame={
                  canvas.metrics && (snippet.device !== "none" || snippet.panes.length > 1)
                    ? {
                        metrics: canvas.metrics,
                        device: snippet.device === "none" ? null : device(snippet.device),
                        shell: SHELLS[snippet.shell],
                        paneId: shotTarget.id,
                      }
                    : null
                }
                /*
                 * The fit the renderer will actually use.
                 *
                 * `shotFit` governs a picture that owns the window, where the
                 * screen has a shape of its own. A picture sharing the window
                 * with code is always fitted, so previewing it any other way
                 * would be the editor showing a layout that is never going to
                 * be exported.
                 */
                fit={isShotOnly(snippet) ? snippet.shotFit : "fit"}
                onFit={isShotOnly(snippet) ? (shotFit) => update({ shotFit }) : undefined}
                onChange={(shot) => updatePane(shotTarget.id, { shot })}
                onClose={() => setWantsEditor(false)}
                onBusy={setBusy}
                say={say}
              />
            ) : null}

            {hydrated && s.firstRun ? (
              /* The first visit gets an invitation, not somebody else's file.
                 It is shown in place of the canvas rather than over it, so
                 there is nothing behind it to clear out or wonder about. */
              <FirstRun
                onPick={(picked) => {
                  s.replace(picked);
                  s.leaveFirstRun();
                }}
                onText={acceptCode}
                onPickImage={() => openPicker({ kind: "new" })}
                onDismiss={s.leaveFirstRun}
              />
            ) : hydrated ? (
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

          {/* The phone edition: presets under the picture, nothing that needs
              a cursor. */}
          {hydrated && !s.firstRun ? (
            <PhoneBar
              snippet={snippet}
              update={update}
              updatePane={updatePane}
              onFormat={runFormat}
              onSave={doExport}
              tool={tool}
              busy={busy}
            />
          ) : null}

          {/*
           * A code pane for the cases the overlay cannot serve: a tilted
           * window, or anyone who simply prefers a box.
           *
           * Never for a screenshot. The overlay is hidden when the window is
           * turned because a transparent textarea cannot follow a transform,
           * and this box is what replaces it — but a screenshot has no text to
           * type into, so leaning one made a code editor slide up from the
           * bottom of the screen holding code that is not on the canvas.
           */}
          {!hasShot(snippet) && (snippet.tilt !== "flat" || snippet.rotate !== 0) ? (
            <div className="shrink-0 border-stage-rule border-t px-4 py-3">
              <label htmlFor="codepane" className="label mb-2 block text-stage-graphite">
                {activePane?.title || "Code"}
              </label>
              <textarea
                id="codepane"
                value={activePane?.code ?? ""}
                onChange={(e) => updatePane(activePane.id, { code: e.target.value }, { coalesce: true })}
                onPaste={(e) => pasteHandler(e, activePane?.id ?? "")}
                spellCheck={false}
                rows={6}
                // Ligatures are a property of the picture, not of the box you
                // edit in. JetBrains Mono turns `<-` into a single arrow
                // glyph, which is handsome in an exported image and a menace
                // in a text field: the caret steps through characters that are
                // no longer separately visible, and `!=` and `=>` stop looking
                // like what you typed.
                style={{ fontVariantLigatures: "none", fontFeatureSettings: '"liga" 0, "calt" 0' }}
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
            ) : s.firstRun ? (
              // Nothing is being rendered yet, and saying otherwise is a lie
              // that never resolves.
              <span>Waiting for your code</span>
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
                  onChange={(v) => setFormat(v as ExportFormat)}
                />

                {format !== "svg" ? (
                  <Listbox
                    compact
                    label="Pixel scale"
                    value={String(scale)}
                    options={SCALES.map((v) => ({
                      value: String(v),
                      label: `${v}\u00d7`,
                      hint: v === 2 ? "Retina" : v === 1 ? "Actual size" : undefined,
                    }))}
                    onChange={(v) => setScale(Number(v))}
                  />
                ) : null}
              </div>

              {/* Copy image is already the header's primary action, and embed
                  and code are things people do at a desk. A phone keeps the
                  link and the way out. */}
              <span className="hidden sm:contents">
                <FooterButton onClick={doCopyImage}>Copy image</FooterButton>
              </span>
              <FooterButton onClick={doCopyLink}>Copy link</FooterButton>
              <span className="hidden sm:contents">
                <FooterButton onClick={doCopyEmbed}>Copy embed</FooterButton>
                <FooterButton onClick={doCopyCode}>Copy code</FooterButton>
              </span>
              <span className="hidden sm:contents">
                {/* A composition holding a screenshot cannot be shared by a
                    link, so this is how it leaves the tab. */}
                <FooterButton onClick={saveProject}>Save project</FooterButton>
                <FooterButton onClick={() => projectInput.current?.click()}>Open project</FooterButton>
              </span>
              <FooterButton onClick={reset}>Start over</FooterButton>
            </div>
          </footer>
        </main>
      </div>

      {/*
       * The drop target, while a file is still in the air.
       *
       * Over everything and through to nothing: `pointer-events-none` matters
       * more than it looks, because an overlay that takes the pointer eats the
       * drag events the window is listening for and the drop lands on this
       * instead of on the page.
       *
       * It says what will happen, not just that something will. Dropping a
       * picture replaces what is on the canvas, which is the right behaviour
       * and a nasty surprise when a two pane composition vanishes, so the
       * target says so while there is still time to not let go.
       */}
      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-6 sm:p-10">
          <div className="absolute inset-0 bg-void/55 backdrop-blur-[2px]" />
          <div className="drop-target relative flex flex-col items-center gap-3 rounded-2xl border-2 border-stage-ink/35 border-dashed bg-stage/85 px-10 py-9 text-center">
            <svg viewBox="0 0 24 24" className="size-7 text-stage-ink" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <title>A picture</title>
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <path d="M3.5 16.5 9 11l4 4 2.5-2.5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="15.5" cy="8.5" r="1.4" />
            </svg>
            <p className="font-display text-[19px] tracking-[-0.02em] text-stage-ink">Drop it anywhere</p>
            <p className="max-w-[34ch] text-[13px] leading-relaxed text-stage-graphite">
              {hydrated && (snippet.panes.length > 1 || snippet.panes[0]?.code.trim() || snippet.panes[0]?.shot)
                ? "It becomes the subject, replacing what is on the canvas. \u2318Z brings that back."
                : "It becomes the subject. Nothing is uploaded: the picture is read in this tab."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Projects are JSON rather than pictures, so they get their own. */}
      <input
        ref={projectInput}
        type="file"
        accept={`${PROJECT_EXTENSION},application/json`}
        aria-label="Open a Codeshots project"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void openProject(file);
        }}
      />

      {/* The file picker both "Replace" and the first-run screen open. */}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        /*
         * Named, and out of the tab order.
         *
         * It is never operated directly: the "Replace" and "Choose an image"
         * buttons click it. Leaving it in the tab order would put a control in
         * the sequence that looks like nothing and announces nothing, which is
         * exactly what the accessibility check caught. The name is still here
         * because it is what a screen reader reads when the picker opens.
         */
        aria-label="Choose a screenshot"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so choosing the same file twice still fires a change.
          e.target.value = "";
          if (file) void acceptShot(file);
        }}
      />

      {/* Status messages. Polite, so a screen reader finishes its sentence. */}
      {/* Pushed into the corner rather than across the middle. A message
          centred under the canvas lands on the picture itself, which is the
          one thing on this screen that has to be seen clearly. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-16 flex justify-center px-4 lg:bottom-14 lg:justify-end lg:pr-5"
      >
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
