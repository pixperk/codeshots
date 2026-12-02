"use client";

import { useEffect, useRef, useState } from "react";
import { type CustomTheme } from "@/lib/themes";

/**
 * Build a theme from twelve colours.
 *
 * A real VS Code theme defines a couple of hundred keys, almost all of which
 * are UI surfaces nobody wants to pick by hand. These twelve are the ones that
 * decide how code reads; everything else — sidebar, tab strip, gutter, status
 * bar, indent guides — is derived from them, so a theme built in two minutes
 * still gets the full editor treatment.
 */

const FIELDS: Array<{ key: keyof CustomTheme; label: string; hint: string }> = [
  { key: "bg", label: "Background", hint: "The editor surface" },
  { key: "fg", label: "Text", hint: "Anything the grammar does not colour" },
  { key: "comment", label: "Comment", hint: "Set in italic" },
  { key: "keyword", label: "Keyword", hint: "if, return, const, class" },
  { key: "string", label: "String", hint: "Quoted text and templates" },
  { key: "number", label: "Number", hint: "Numeric literals" },
  { key: "func", label: "Function", hint: "Names being defined or called" },
  { key: "type", label: "Type", hint: "Classes, interfaces, type names" },
  { key: "variable", label: "Variable", hint: "Identifiers and properties" },
  { key: "constant", label: "Constant", hint: "true, false, null, enum members" },
  { key: "operator", label: "Operator", hint: "+, =>, ===" },
  { key: "punctuation", label: "Punctuation", hint: "Brackets, commas, semicolons" },
];

export function ThemeEditor({
  theme,
  onSave,
  onCancel,
}: {
  theme: CustomTheme;
  onSave: (t: CustomTheme) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<CustomTheme>(theme);
  const dialog = useRef<HTMLDivElement>(null);
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstField.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  // Focus stays inside while the dialog is open: tabbing out of a modal and
  // landing on the page behind it leaves a keyboard user stranded.
  function trap(e: React.KeyboardEvent) {
    if (e.key !== "Tab" || !dialog.current) return;
    const focusable = dialog.current.querySelectorAll<HTMLElement>(
      'input, button, select, [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const set = (key: keyof CustomTheme, value: string | boolean) =>
    setDraft((d) => ({ ...d, [key]: value }) as CustomTheme);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onKeyDown={trap}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Build a theme"
        className="stage-scroll max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-xl border border-stage-rule bg-stage p-5 text-stage-ink shadow-2xl"
      >
        <h2 className="mb-1 text-section font-semibold">Build a theme</h2>
        <p className="mb-4 text-[13px] text-stage-graphite">
          Twelve colours. The sidebar, tabs, gutter and status bar are worked out from them.
        </p>

        <div className="mb-4 flex items-center gap-3">
          <label htmlFor="theme-name" className="text-[13px] text-stage-ink/85">
            Name
          </label>
          <input
            id="theme-name"
            ref={firstField}
            value={draft.name}
            maxLength={40}
            onChange={(e) => set("name", e.target.value)}
            className="flex-1 rounded-md border border-stage-rule bg-stage-raised px-2.5 py-1.5 text-[13px] outline-none focus-visible:border-stage-ink/40"
          />
          <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-stage-ink/85">
            <input type="checkbox" checked={draft.dark} onChange={(e) => set("dark", e.target.checked)} className="size-4 cursor-pointer accent-stage-ink" />
            Dark
          </label>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          {FIELDS.map((f) => {
            const value = draft[f.key] as string;
            return (
              <div key={f.key} className="flex items-center gap-2.5">
                {/* A real colour input: the platform picker beats any wheel
                    that could be built here, and it already knows about
                    keyboard entry and eyedroppers. */}
                <input
                  type="color"
                  value={value}
                  aria-label={f.label}
                  onChange={(e) => set(f.key, e.target.value)}
                  className="size-8 shrink-0 cursor-pointer rounded border border-stage-rule bg-transparent p-0.5"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] text-stage-ink" title={f.hint}>
                    {f.label}
                  </span>
                  <input
                    value={value}
                    aria-label={`${f.label} hex value`}
                    onChange={(e) => {
                      const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
                      if (/^#[0-9a-fA-F]{0,6}$/.test(v)) set(f.key, v.length === 7 ? v : v);
                    }}
                    onBlur={(e) => {
                      if (!/^#[0-9a-fA-F]{6}$/.test(e.target.value)) set(f.key, theme[f.key] as string);
                    }}
                    className="w-full rounded border-0 bg-transparent p-0 font-mono text-[11px] text-stage-graphite outline-none focus-visible:text-stage-ink"
                  />
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-md px-3 py-2 text-[13px] text-stage-graphite transition-colors hover:text-stage-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void onSave({ ...draft, name: draft.name.trim() || "My theme" })}
            className="cursor-pointer rounded-md bg-stage-ink px-3.5 py-2 text-[13px] font-medium text-stage transition-opacity hover:opacity-90"
          >
            Save theme
          </button>
        </div>
      </div>
    </div>
  );
}
