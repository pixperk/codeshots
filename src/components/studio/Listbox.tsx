"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/**
 * A select, rebuilt.
 *
 * Replacing a native control is usually a downgrade: `<select>` already knows
 * about keyboard interaction, screen readers, touch targets and the platform's
 * own habits, and a hand-rolled copy normally loses some of that while
 * gaining only rounded corners.
 *
 * It earns its place here because the options carry things a native select
 * cannot render: a language's real icon, a theme's four colours, a font set in
 * its own face. Picking a theme from a list of names when the product is about
 * how things look is a worse experience than picking it from a list of looks.
 *
 * So everything the native control gave away is paid back explicitly:
 *
 *   - the ARIA combobox pattern, with `aria-activedescendant` rather than
 *     roving focus, so the trigger keeps focus and a screen reader announces
 *     each option as it is walked
 *   - Up, Down, Home, End, Enter, Space, Escape and Tab all behave
 *   - typeahead: typing jumps to the next option starting with those letters,
 *     the way a native select does
 *   - the popup lives in the top layer via the popover API, so a rail with
 *     `overflow: auto` cannot clip it
 *   - the active option is scrolled into view as it moves
 *
 * If any of that is missing, use a `<select>`.
 */

export type ListboxOption<T extends string> = {
  value: T;
  label: string;
  /** A second line under the label. */
  hint?: string;
  /** Drawn at the start of the row: a swatch, an icon, a specimen. */
  adornment?: React.ReactNode;
  /** Rows under a heading. */
  group?: string;
  /** Applied to the label, for a font shown in its own face. */
  labelStyle?: React.CSSProperties;
};

type Props<T extends string> = {
  label: string;
  value: T;
  options: Array<ListboxOption<T>>;
  onChange: (value: T) => void;
  /** Shown under the trigger. */
  hint?: string;
  /** How tall the popup may get before it scrolls. */
  maxHeight?: number;
  /**
   * For a control in a dense bar, where a stacked label would not fit. The
   * label becomes the accessible name instead of visible text — it is still
   * announced, it is just not drawn.
   */
  compact?: boolean;
  /**
   * Puts a filter box at the top of the popup.
   *
   * For the two lists that are too long to walk: 242 languages and 65 themes.
   * Type-ahead alone does not cover those — it only matches the start of a
   * label, so finding "Catppuccin Mocha" means knowing it is filed under C,
   * and there is no way to search for "mocha" at all. A filter box also shows
   * you how many things match, which arrow keys cannot.
   */
  searchable?: boolean;
};

export function Listbox<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  maxHeight = 320,
  compact = false,
  searchable = false,
}: Props<T>) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const listId = `${id}-list`;

  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  /**
   * Where the pointer last genuinely was.
   *
   * Scrolling the active option into view slides rows under a stationary
   * cursor, and the browser then fires pointer events for a mouse that never
   * moved — so hover was taking the active option back off the keyboard
   * mid-arrow. The first pointer event after opening only records where the
   * cursor is; activation waits until it has actually travelled from there.
   */
  const pointer = useRef({ x: -1, y: -1, primed: false });

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  /**
   * The options the list is currently showing.
   *
   * Matched anywhere in the label and in the group, not just at the start, so
   * "mocha" finds Catppuccin Mocha and "light" finds every light theme. The
   * value is matched too, because a language's id is often what somebody
   * actually knows it by.
   */
  const shown = (() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.group ?? "").toLowerCase().includes(q),
    );
  })();

  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));

  const selected = options.find((o) => o.value === value);

  // --- Opening and closing --------------------------------------------------
  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery("");
    popup.current?.hidePopover?.();
    if (refocus) trigger.current?.focus();
  }, []);

  const openList = useCallback(() => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    pointer.current = { x: -1, y: -1, primed: false };
    typed.current = { text: "", at: 0 };
    setQuery("");
    setOpen(true);
  }, [options, value]);

  /**
   * Position the popup under its trigger, flipping above when that is roomier.
   * Laid out before paint so it never appears in the wrong place first.
   */
  useLayoutEffect(() => {
    if (!open || !popup.current || !trigger.current) return;

    const el = popup.current;
    el.showPopover?.();

    const GAP = 6;
    const EDGE = 12;

    const place = () => {
      const rect = trigger.current!.getBoundingClientRect();

      // How much room each side actually has, with the screen edge kept clear.
      // On a phone, a control near the bottom of a scrolling sheet has almost
      // nothing below it and most of the screen above, so "below unless it
      // does not fit" put the list flush against the edge of the display with
      // its last row half drawn. It goes wherever there is more room.
      const below = window.innerHeight - rect.bottom - GAP - EDGE;
      const above = rect.top - GAP - EDGE;

      // `max-height` is a border-box measurement here and `scrollHeight` is a
      // content-box one, so setting the first from the second leaves the list
      // exactly its own border too short and it scrolls by two pixels. Every
      // short list grew a scrollbar it had no use for, which is both ugly and
      // a lie about there being more to see.
      const cs = getComputedStyle(el);
      const border = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const full = el.scrollHeight + border;

      const wanted = Math.min(maxHeight, full);
      const flip = wanted > below && above > below;
      const room = Math.max(96, flip ? above : below);
      const height = Math.ceil(Math.min(wanted, room));

      // Only a list that genuinely overflows is allowed to scroll. Left on
      // `auto`, a sub-pixel rounding error anywhere is enough to put a bar
      // down the side of a four-item menu.
      el.style.overflowY = height < full - 0.5 ? "auto" : "hidden";

      el.style.minWidth = `${rect.width}px`;
      el.style.left = `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - rect.width - EDGE))}px`;
      el.style.top = flip
        ? `${Math.max(EDGE, rect.top - GAP - height)}px`
        : `${Math.min(rect.bottom + GAP, window.innerHeight - EDGE - height)}px`;
      el.style.maxHeight = `${height}px`;
    };

    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, maxHeight, shown.length]);

  /**
   * Put focus somewhere the keyboard handler can hear it.
   *
   * On a long list that is the filter box, so you can simply start typing.
   * On a short one it is the trigger itself — which sounds redundant, because
   * clicking a button focuses it. It does in Chrome and Firefox. It does not
   * in Safari: WebKit follows the macOS convention that clicking a button does
   * not move focus to it, so focus stayed on `<body>` and every key handler
   * hanging off this trigger was dead. Open a picker with the mouse in Safari
   * and Escape did nothing, the arrows did nothing, Enter did nothing.
   *
   * The ARIA combobox pattern says focus belongs on the combobox while its
   * list is open, so this is not a workaround for Safari — it is the thing the
   * other two engines were doing for us by accident.
   */
  useEffect(() => {
    if (!open) return;
    if (searchable) search.current?.focus();
    else trigger.current?.focus();
  }, [open, searchable]);

  // Dismissing by clicking elsewhere.
  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      const t = e.target as Node;
      if (popup.current?.contains(t) || trigger.current?.contains(t)) return;
      close(false);
    }
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open, close]);

  // Keep the active option in view as it moves.
  useEffect(() => {
    if (!open) return;
    popup.current?.querySelector(`#${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  // --- Keyboard -------------------------------------------------------------
  const move = useCallback(
    (to: number) => setActive(Math.max(0, Math.min(shown.length - 1, to))),
    [shown.length],
  );

  function onKeyDown(e: React.KeyboardEvent) {
    const key = e.key;

    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }

    switch (key) {
      case "ArrowDown":
        e.preventDefault();
        move(active + 1);
        return;
      case "ArrowUp":
        e.preventDefault();
        move(active - 1);
        return;
      case "Home":
        e.preventDefault();
        move(0);
        return;
      case "End":
        e.preventDefault();
        move(shown.length - 1);
        return;
      case "Enter":
        e.preventDefault();
        if (shown[active]) {
          onChange(shown[active].value);
          close();
        }
        return;
      case " ":
        // A space is a character while there is a filter box to type it into.
        if (searchable) return;
        e.preventDefault();
        if (shown[active]) {
          onChange(shown[active].value);
          close();
        }
        return;
      case "Escape":
        e.preventDefault();
        close();
        return;
      case "Tab":
        // Tab commits and moves on, as a native select does.
        if (shown[active]) onChange(shown[active].value);
        close(false);
        return;
    }

    // Typeahead, for the lists with no filter box. With one, the keystroke
    // belongs to the box and matching the start of a label as well would mean
    // two different searches running off the same key.
    if (!searchable && key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const now = Date.now();
      typed.current.text = now - typed.current.at > 900 ? key : typed.current.text + key;
      typed.current.at = now;

      const needle = typed.current.text.toLowerCase();
      const from = typed.current.text.length === 1 ? active + 1 : active;
      const order = [...options.slice(from), ...options.slice(0, from)];
      const hit = order.find((o) => o.label.toLowerCase().startsWith(needle));
      if (hit) move(options.indexOf(hit));
    }
  }

  // --- Rows, with group headings --------------------------------------------
  const rows: React.ReactNode[] = [];
  let lastGroup: string | undefined;

  shown.forEach((option, i) => {
    if (option.group && option.group !== lastGroup) {
      lastGroup = option.group;
      rows.push(
        <li key={`g-${option.group}`} role="presentation" className="label px-3 pt-3 pb-1.5 text-stage-graphite">
          {option.group}
        </li>,
      );
    }

    const isActive = i === active;
    const isSelected = option.value === value;

    rows.push(
      <li
        key={option.value}
        id={`${id}-opt-${i}`}
        role="option"
        aria-selected={isSelected}
        onPointerMove={(e) => {
          const moved = e.clientX !== pointer.current.x || e.clientY !== pointer.current.y;
          const primed = pointer.current.primed;
          pointer.current = { x: e.clientX, y: e.clientY, primed: true };
          if (primed && moved) setActive(i);
        }}
        onClick={() => {
          onChange(option.value);
          close();
        }}
        className={`mx-1 flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors ${
          isActive ? "bg-stage-ink/10 text-stage-ink" : "text-stage-ink/85"
        }`}
      >
        {option.adornment ? <span className="flex shrink-0 items-center">{option.adornment}</span> : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate" style={option.labelStyle}>
            {option.label}
          </span>
          {option.hint ? <span className="block truncate text-[11px] text-stage-graphite">{option.hint}</span> : null}
        </span>
        {isSelected ? (
          <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 8.5l3.5 3.5L13 4.5" />
          </svg>
        ) : null}
      </li>,
    );
  });

  return (
    <div className={compact ? "contents" : undefined}>
      {compact ? null : (
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span id={`${id}-label`} className="text-[13px] text-stage-ink/85">
            {label}
          </span>
        </div>
      )}

      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={compact ? label : undefined}
        aria-labelledby={compact ? undefined : `${id}-label`}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        className={`flex cursor-pointer items-center text-left text-stage-ink outline-none transition-colors hover:border-stage-ink/30 focus-visible:border-stage-ink/50 ${
          compact
            ? "gap-1.5 rounded border border-stage-rule bg-stage-raised px-2 py-1 text-[12px]"
            : "w-full gap-2.5 rounded-md border border-stage-rule bg-stage-raised px-2.5 py-2 text-[13px]"
        }`}
      >
        {selected?.adornment ? <span className="flex shrink-0 items-center">{selected.adornment}</span> : null}
        <span className={`min-w-0 truncate ${compact ? "" : "flex-1"}`} style={selected?.labelStyle}>
          {selected?.label ?? "Choose"}
        </span>
        <svg
          viewBox="0 0 16 16"
          className={`size-3.5 shrink-0 text-stage-graphite transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {hint && !compact ? (
        <p className="mt-1.5 text-[12px] leading-snug text-stage-graphite">{hint}</p>
      ) : null}

      {/* In the top layer, so a scrolling rail cannot clip it. */}
      <div
        ref={popup}
        popover="manual"
        id={listId}
        className="listbox-popup stage-scroll m-0 overscroll-contain rounded-lg border border-stage-rule bg-stage-raised p-0 shadow-2xl backdrop-blur-xl"
      >
        {searchable ? (
          /*
           * Sticky, so it stays reachable while the list scrolls under it —
           * a filter you have to scroll back up to is a filter nobody uses
           * twice. The arrow keys, Enter and Escape are handled by the same
           * handler as the trigger, so the box types and the list is driven
           * from it without the focus ever moving between the two.
           */
          <div className="sticky top-0 z-10 border-stage-rule border-b bg-stage-raised/95 p-1.5 backdrop-blur-xl">
            <input
              ref={search}
              type="text"
              role="searchbox"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              aria-controls={listId}
              aria-activedescendant={`${id}-opt-${active}`}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded border border-stage-rule bg-stage px-2 py-1.5 text-[13px] text-stage-ink outline-none placeholder:text-stage-graphite focus-visible:border-stage-ink/50"
            />
          </div>
        ) : null}

        <ul
          role="listbox"
          aria-label={compact ? label : undefined}
          aria-labelledby={compact ? undefined : `${id}-label`}
          className="stage-scroll list-none py-1"
        >
          {rows}
        </ul>

        {searchable && shown.length === 0 ? (
          <p className="px-3 py-4 text-center text-[13px] text-stage-graphite">
            Nothing matches “{query.trim()}”.
          </p>
        ) : null}
      </div>
    </div>
  );
}
