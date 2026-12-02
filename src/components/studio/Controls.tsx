"use client";

import { useId, useState } from "react";

/**
 * The studio's control vocabulary.
 *
 * `input[type=range]` and `input[type=checkbox]` stay native: they already
 * know about keyboard interaction, screen readers, touch targets and the
 * platform's own habits, and a hand-rolled replacement is a downgrade dressed
 * as a flourish. A slider's thumb and a checkbox's tick carry no information
 * that a style cannot already reach.
 *
 * Choice lists are the exception, and they live in `Listbox`: a theme's four
 * colours, a language's mark and a font set in its own face are things a
 * native `option` cannot draw, and in a product about how code looks, picking
 * a theme from a list of names is the worse control. The cost of that is paid
 * in full there.
 *
 * The rest — a segmented choice, a grid of swatches — has no native
 * equivalent at all.
 */

export function Section({
  title,
  children,
  hint,
}: {
  title?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="px-4 py-4">
      {title ? <h3 className="label mb-2 text-stage-graphite">{title}</h3> : null}
      {hint ? <p className="mb-3 text-[12px] leading-snug text-stage-graphite">{hint}</p> : null}
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function Field({
  label,
  htmlFor,
  value,
  children,
}: {
  label: string;
  htmlFor?: string;
  /** Shown flush right against the label, for the current slider reading. */
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-[13px] text-stage-ink/85">
          {label}
        </label>
        {value ? <span className="font-mono text-[12px] text-stage-graphite tabular-nums">{value}</span> : null}
      </div>
      {children}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  /** A line under the track, for a control whose name is not self-evident. */
  hint?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <Field label={label} htmlFor={id} value={display ?? String(value)}>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-5 w-full cursor-pointer accent-stage-ink"
        />
      </Field>
      {hint ? <p className="mt-1 text-[12px] leading-snug text-stage-graphite">{hint}</p> : null}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-stage-ink"
      />
      <label htmlFor={id} className="cursor-pointer text-[13px] leading-snug text-stage-ink/85">
        {label}
        {hint ? <span className="block text-[12px] text-stage-graphite">{hint}</span> : null}
      </label>
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  mono = false,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border border-stage-rule bg-stage-raised px-2.5 py-2 text-[13px] text-stage-ink outline-none placeholder:text-stage-graphite/70 focus-visible:border-stage-ink/40 ${
          mono ? "font-mono" : ""
        }`}
      />
    </Field>
  );
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; title?: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <Field label={label}>
      <div role="group" aria-label={label} className="flex gap-1 rounded-md bg-stage-raised p-1">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              title={o.title}
              aria-pressed={active}
              onClick={() => onChange(o.value)}
              className={`flex-1 cursor-pointer rounded px-1.5 py-1.5 text-[12px] whitespace-nowrap transition-colors ${
                active ? "bg-stage-ink text-stage" : "text-stage-graphite hover:text-stage-ink"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/** A grid of pickable tiles: themes and backgrounds both use it. */
export function SwatchGrid({
  label,
  children,
  columns = 4,
}: {
  label: string;
  children: React.ReactNode;
  columns?: number;
}) {
  return (
    <div>
      <p className="mb-2 text-[13px] text-stage-ink/85">{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {children}
      </div>
    </div>
  );
}

export function Swatch({
  selected,
  title,
  onClick,
  children,
}: {
  selected: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      title={title}
      onClick={onClick}
      className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-md transition-shadow ${
        selected ? "ring-2 ring-stage-ink ring-offset-2 ring-offset-stage" : "ring-1 ring-stage-rule hover:ring-stage-ink/40"
      }`}
    >
      <span className="sr-only">{title}</span>
      {children}
    </button>
  );
}

/**
 * A text field holding a comma-separated list.
 *
 * It has to keep what you typed, not what the list currently parses to.
 * Rendering `value.join(", ")` straight back into the input meant the comma
 * was eaten the instant it was typed: "main.go," parses to one item, which
 * joins back to "main.go", and the next keystroke landed against that —
 * "main.go, job.go" came out as "main.gojob.go".
 *
 * So the field owns the raw text while you are editing it and reports the
 * parsed list as it goes. The text is only re-seeded from outside when the
 * list genuinely changed somewhere else — a preset, an undo, a language swap
 * that rewrote every extension — and not when the change is the echo of your
 * own keystroke coming back.
 */
export function ListInput({
  label,
  value,
  onChange,
  placeholder,
  mono = false,
  maxLength,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  mono?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => value.join(", "));
  const [seen, setSeen] = useState(value);

  // Adjusting state when a prop changes, done during render as React
  // documents, rather than in an effect that would paint the stale text first.
  if (seen !== value) {
    setSeen(value);
    if (parseList(draft).join("\u0000") !== value.join("\u0000")) setDraft(value.join(", "));
  }

  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={draft}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(parseList(e.target.value));
        }}
        onBlur={() => setDraft(parseList(draft).join(", "))}
        className={`w-full rounded-md border border-stage-rule bg-stage-raised px-2.5 py-2 text-[13px] text-stage-ink outline-none placeholder:text-stage-graphite/70 focus-visible:border-stage-ink/40 ${
          mono ? "font-mono" : ""
        }`}
      />
    </Field>
  );
}

function parseList(text: string): string[] {
  return text
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}
