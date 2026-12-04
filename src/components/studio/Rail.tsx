"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BACKGROUNDS,
  BACKGROUND_GROUPS,
  backgroundPreviewSvg,
  needsImage,
} from "@/lib/backgrounds";
import { MONO_FONTS, monoFont } from "@/lib/fonts";
import {
  DEVICES,
  type Device,
  SHELLS,
  SHELL_LABELS,
  SHELL_ORDER,
  TILTS,
} from "@/lib/frames";
import { toolNameFor } from "@/lib/format";
import { IMAGE_MARK, fileMark } from "@/lib/icons";
import { DEFAULT_LANG, TERMINAL_SHELLS, allLanguages } from "@/lib/languages";
import { EDITOR_STYLES, editorStyle } from "@/lib/editors";
import {
  DEFAULT_SNIPPET,
  PRESETS,
  type Pane,
  type Snippet,
  forLanguage,
  hasShot,
  isShotOnly,
  newPane,
} from "@/lib/snippet";
import {
  THEMES,
  THEME_GROUPS,
  type CustomTheme,
  allThemes,
  isCustomTheme,
  themeId,
  themeLabel,
  themeMeta,
} from "@/lib/themes";
import {
  Field,
  ListInput,
  Section,
  NumberField,
  Segmented,
  Slider,
  Swatch,
  SwatchGrid,
  TextInput,
  Toggle,
} from "./Controls";
import { Listbox } from "./Listbox";
import { ThemeEditor } from "./ThemeEditor";
import { SnippetCanvas } from "@/components/SnippetCanvas";

export type RailProps = {
  snippet: Snippet;
  update: (patch: Partial<Snippet>) => void;
  updatePane: (paneId: string, patch: Partial<Pane>) => void;
  addPane: () => string | null;
  removePane: (paneId: string) => void;
  /** Opens the file picker and adds whatever comes back as a pane. */
  onAddShot: () => void;
  /** Opens the image editor on whichever pane holds a picture. */
  onEditShot: () => void;
  activePaneId: string;
  setActivePaneId: (id: string) => void;
  customThemes: CustomTheme[];
  saveCustomTheme: (t: CustomTheme) => Promise<string>;
  deleteCustomTheme: (name: string) => void;
  starterTheme: CustomTheme;
  say: (text: string, tone?: "ok" | "warn") => void;
};

const TABS = [
  { id: "presets", label: "Presets" },
  { id: "look", label: "Look" },
  { id: "stage", label: "Stage" },
  { id: "editor", label: "Editor" },
  { id: "panes", label: "Panes" },
  { id: "type", label: "Type" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/**
 * The tabs that describe the picture rather than the code.
 *
 * These are the ones that still mean something when the subject is a pasted
 * screenshot: the canvas it sits on, the padding, the shadow, the frame, the
 * device, the lean. Presets belong here too, because a preset is a complete
 * look and a look applies to any rectangle.
 */
const CANVAS_TABS = new Set<TabId>(["presets", "look", "stage"]);

/**
 * Four tabs rather than one long scroll.
 *
 * A stacked rail put everything past the first section below the fold on a
 * laptop, which meant the theme picker — the control people reach for most —
 * was invisible until they scrolled. Tabs cost one click and make every
 * control reachable from a standing start.
 */
export function Rail(props: RailProps) {
  const [tab, setTab] = useState<TabId>("presets");

  /*
   * Three of the six tabs are about code, and a screenshot is not code.
   *
   * Left in place they were controls that could be clicked, scrolled and
   * changed while nothing on the canvas moved: a tab strip toggle over a
   * picture of somebody's dashboard, a font size for text that is part of an
   * image. That is worse than them being missing, because a control that does
   * nothing teaches you the product is broken rather than that the option
   * does not apply.
   *
   * They come back the moment the screenshot does.
   */
  const shot = isShotOnly(props.snippet);
  const tabs = shot ? TABS.filter((t) => CANVAS_TABS.has(t.id)) : TABS;

  // Clicking "Type", then pasting a screenshot, would otherwise leave the rail
  // on a panel that is no longer listed above it.
  const current = tabs.some((t) => t.id === tab) ? tab : "look";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="tablist"
        aria-label="Snippet settings"
        className="flex shrink-0 border-stage-rule border-b"
      >
        {tabs.map((t) => {
          const active = t.id === current;
          return (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={active}
              aria-controls={`panel-${t.id}`}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative flex-1 cursor-pointer px-2 py-2.5 text-[13px] transition-colors ${
                active
                  ? "text-stage-ink"
                  : "text-stage-graphite hover:text-stage-ink/80"
              }`}
            >
              {t.label}
              {active ? (
                <span
                  className="absolute inset-x-2 -bottom-px h-0.5 bg-mark"
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`panel-${current}`}
        aria-labelledby={`tab-${current}`}
        className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {current === "presets" ? <PresetsPanel {...props} /> : null}
        {current === "look" ? <LookPanel {...props} /> : null}
        {current === "stage" ? <StagePanel {...props} /> : null}
        {current === "editor" ? <EditorPanel {...props} /> : null}
        {current === "panes" ? <PanesPanel {...props} /> : null}
        {current === "type" ? <TypePanel {...props} /> : null}
      </div>
    </div>
  );
}

/**
 * Keep a group of swatches pointed at whatever is actually selected.
 *
 * The pills were plain local state, so they said what you last browsed to
 * rather than what is on the canvas. Anything that changes the value from
 * somewhere else — a preset, a restored link, an undo — left a group open with
 * nothing highlighted in it, which reads as "no background" or "no theme" when
 * one is plainly applied. A control that cannot show its own value is worse
 * than no control.
 *
 * Browsing still works: changing the pill by hand does not touch the value, so
 * nothing here fires, and the group stays where it was put until the value
 * itself moves somewhere this group cannot show.
 */
function useGroupOf<T extends string>(groupOfValue: T): [T, (g: T) => void] {
  const [group, setGroup] = useState<T>(groupOfValue);
  const last = useRef(groupOfValue);
  useEffect(() => {
    if (groupOfValue !== last.current) {
      last.current = groupOfValue;
      setGroup(groupOfValue);
    }
  }, [groupOfValue]);
  return [group, setGroup];
}

/** The group a background belongs to, for the pills above the swatches. */
function backgroundGroupOf(id: string): (typeof BACKGROUND_GROUPS)[number] {
  const found = BACKGROUNDS.find((b) => b.id === id);
  return (found?.group as (typeof BACKGROUND_GROUPS)[number]) ?? "Wallpaper";
}

/** The group a theme belongs to. Anything saved here is in "Yours". */
function themeGroupOf(id: string): (typeof THEME_GROUPS)[number] {
  if (isCustomTheme(id)) return "Yours";
  const found = THEMES.find((t) => t.id === id);
  return (found?.group as (typeof THEME_GROUPS)[number]) ?? "Essential";
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

/**
 * A short, ordinary piece of code, used for every thumbnail.
 *
 * Not the snippet being edited. Fifteen live previews of a forty-line file is
 * fifteen syntax highlights and fifteen renders between you and a panel you
 * opened to browse, and the thing being chosen is the look, not the content —
 * four lines show a wallpaper, a window, a gutter and a tab strip just as well
 * as forty do, and they show them at a size where you can see them.
 */
const PREVIEW_CODE = `export function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}`;

function PresetsPanel({ snippet, update, updatePane }: RailProps) {
  const [applied, setApplied] = useState<string | null>(null);

  // Fifteen renders is too much to put in front of the first paint of a panel.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const schedule =
      typeof requestIdleCallback === "function"
        ? requestIdleCallback
        : (cb: () => void) => setTimeout(cb, 120);
    const handle = schedule(() => setReady(true));
    return () => {
      if (
        typeof cancelIdleCallback === "function" &&
        typeof handle === "number"
      )
        cancelIdleCallback(handle);
    };
  }, []);

  return (
    <Section title="Presets">
      <p className="-mt-1 text-[12px] text-stage-graphite leading-snug">
        {hasShot(snippet)
          ? "A complete look in one click. Your screenshot is kept; everything around it is replaced."
          : "A complete look in one click. Your code, panes and typeface are kept; everything about the picture is replaced."}
      </p>

      <div className="grid grid-cols-2 gap-2">
        {PRESETS.map((preset) => {
          /*
           * The thumbnail previews what you actually have.
           *
           * With a screenshot loaded these showed sixteen pictures of
           * TypeScript, so choosing between them meant imagining each one
           * applied to something else and clicking to find out. The preset is
           * a look; the look is what the thumbnail should be showing, over the
           * subject that is really there.
           */
          const preview: Snippet = hasShot(snippet)
            ? { ...DEFAULT_SNIPPET, ...preset.apply, panes: snippet.panes }
            : {
                ...DEFAULT_SNIPPET,
                ...preset.apply,
                font: snippet.font,
                editor: snippet.editor,
                panes: [
                  newPane({
                    lang: "typescript",
                    title: "sum.ts",
                    ghostTabs: [],
                    code: PREVIEW_CODE,
                    ...(preset.pane ?? { kind: "code" }),
                  }),
                ],
              };

          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={applied === preset.id}
              title={preset.note}
              onClick={() => {
                update(preset.apply);
                /*
                 * A preset restyles a pane. It does not decide what kind of
                 * pane it is.
                 *
                 * Every preset used to assert the kind, so that leaving the
                 * Terminal preset put the gutter back. That made sense while
                 * the Terminal preset was the only way to get a terminal at
                 * all, and stopped making sense the moment Panes grew a
                 * Code/Terminal control. What it did instead was destroy
                 * deliberate work: stack a terminal under your code, pick
                 * Editor capture to style the pair, and the shell session
                 * silently became a code file — line numbers, minimap, and a
                 * breadcrumb path to a file that does not exist.
                 *
                 * So only a preset with an opinion applies one, and Terminal
                 * is the only preset that has one.
                 */
                // Not while a screenshot is the subject. The panes are not
                // being drawn, so changing them is an invisible edit to code
                // somebody will find waiting for them later.
                if (preset.pane && !hasShot(snippet)) {
                  for (const p of snippet.panes) updatePane(p.id, preset.pane);
                }
                setApplied(preset.id);
              }}
              className={`group cursor-pointer overflow-hidden rounded-lg border text-left transition-colors ${
                applied === preset.id
                  ? "border-stage-ink/70"
                  : "border-stage-rule hover:border-stage-ink/40"
              }`}
            >
              <span className="flex h-[88px] items-center justify-center overflow-hidden bg-stage-raised">
                {ready ? (
                  <SnippetCanvas
                    snippet={preview}
                    scale="fit"
                    maxScale={1}
                    label=""
                  />
                ) : null}
              </span>
              <span className="block border-stage-rule border-t px-2 py-1.5 text-[12px] text-stage-ink">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Look
// ---------------------------------------------------------------------------

function LookPanel({ snippet, update, say }: RailProps) {
  const [group, setGroup] = useGroupOf(backgroundGroupOf(snippet.background));
  const file = useRef<HTMLInputElement>(null);
  const shown = BACKGROUNDS.filter((b) => b.group === group);

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      say("That file is not an image.", "warn");
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      say(
        "Images over 8 MB make the page sluggish. Try a smaller one.",
        "warn",
      );
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("could not read that file"));
      reader.readAsDataURL(f);
    }).catch(() => "");

    if (!data) {
      say("Could not read that file.", "warn");
      return;
    }
    update({
      backgroundImage: data,
      background: needsImage(snippet.background)
        ? snippet.background
        : "upload",
    });
    say("Background set. The file stays in this tab and is never uploaded.");
  }

  return (
    <>
      {/*
       * Only with a screenshot, and only worth showing then.
       *
       * Without a device these two do the same thing, so the control would be
       * a switch that visibly changes nothing. It is still shown, because the
       * moment somebody picks a phone it starts mattering and a control that
       * appears and disappears is harder to find than one that is always in
       * the same place.
       */}
      {hasShot(snippet) ? (
        <Section title="Screenshot">
          <Segmented
            label="On a device screen"
            value={snippet.shotFit}
            onChange={(shotFit) => update({ shotFit })}
            options={[
              { value: "fill", label: "Fill" },
              { value: "fit", label: "Fit" },
            ]}
          />
          <p className="-mt-1.5 text-[12px] text-stage-graphite">
            {snippet.shotFit === "fill"
              ? "Covers the screen. The overflowing edges are lost."
              : "Shows all of it. The screen is visible around it."}
          </p>
        </Section>
      ) : null}

      <Section title="Canvas">
        <div className="flex flex-wrap gap-1">
          {BACKGROUND_GROUPS.map((g) => (
            <GroupPill key={g} active={g === group} onClick={() => setGroup(g)}>
              {g}
            </GroupPill>
          ))}
        </div>

        <SwatchGrid label="Background" columns={4}>
          {shown.map((bg) => (
            <Swatch
              key={bg.id}
              selected={bg.id === snippet.background}
              title={bg.label}
              onClick={() => {
                if (needsImage(bg.id) && !snippet.backgroundImage) {
                  file.current?.click();
                  return;
                }
                update({ background: bg.id });
              }}
            >
              {bg.id === "none" ? (
                <span
                  aria-hidden
                  className="block h-full w-full"
                  style={{
                    backgroundImage:
                      "linear-gradient(45deg,#2a2c33 25%,transparent 25%),linear-gradient(-45deg,#2a2c33 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#2a2c33 75%),linear-gradient(-45deg,transparent 75%,#2a2c33 75%)",
                    backgroundSize: "10px 10px",
                    backgroundPosition: "0 0,0 5px,5px -5px,-5px 0px",
                  }}
                />
              ) : (
                <span
                  aria-hidden
                  className="block h-full w-full [&>svg]:h-full [&>svg]:w-full"
                  // The swatch is the background's own SVG, so the grid is a
                  // true preview rather than a hand-kept list of approximate
                  // colours.
                  dangerouslySetInnerHTML={{
                    __html: backgroundPreviewSvg(
                      bg,
                      96,
                      72,
                      snippet.backgroundImage || undefined,
                    ),
                  }}
                />
              )}
            </Swatch>
          ))}
        </SwatchGrid>

        {group === "Yours" ? (
          <div className="space-y-2">
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="w-full cursor-pointer rounded-md border border-stage-rule border-dashed px-3 py-3 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/50 hover:bg-stage-raised"
            >
              {snippet.backgroundImage
                ? "Choose a different image"
                : "Upload an image"}
            </button>
            <p className="text-[12px] leading-snug text-stage-graphite">
              Your own wallpaper works here. The file is read in this tab and
              never uploaded, so it stays on your machine.
            </p>
            {snippet.backgroundImage ? (
              <button
                type="button"
                onClick={() =>
                  update({ backgroundImage: "", background: "ribbon-night" })
                }
                className="cursor-pointer text-[12px] text-stage-graphite underline-offset-2 hover:text-stage-ink hover:underline"
              >
                Remove the image
              </button>
            ) : null}
          </div>
        ) : null}

        <Slider
          label="Padding"
          value={snippet.padding}
          min={0}
          max={220}
          step={4}
          display={`${snippet.padding}px`}
          onChange={(padding) => update({ padding })}
        />
      </Section>

      <Divider />

      {/*
       * Light and surface.
       *
       * These are what the screenshot tools have that this did not, and
       * between them they are most of the difference between a picture that
       * looks photographed and one that looks generated. The angle is shared
       * on purpose: it places the wash on the canvas and decides which edge of
       * the window catches it, so the two cannot disagree.
       */}
      <Section
        title="Light"
        hint="A source on the canvas. The window catches the edge facing it."
      >
        <Slider
          label="Strength"
          value={snippet.light}
          min={0}
          max={1}
          step={0.05}
          display={
            snippet.light === 0 ? "Off" : `${Math.round(snippet.light * 100)}%`
          }
          onChange={(light) => update({ light })}
        />
        {snippet.light > 0 ? (
          <Slider
            label="From"
            value={snippet.lightAngle}
            min={0}
            max={350}
            step={10}
            display={bearing(snippet.lightAngle)}
            onChange={(lightAngle) => update({ lightAngle })}
          />
        ) : null}
        <Slider
          label="Grain"
          value={snippet.grain}
          min={0}
          max={1}
          step={0.05}
          display={
            snippet.grain === 0 ? "Off" : `${Math.round(snippet.grain * 100)}%`
          }
          onChange={(grain) => update({ grain })}
        />
        <Slider
          label="Vignette"
          value={snippet.vignette}
          min={0}
          max={1}
          step={0.05}
          display={
            snippet.vignette === 0
              ? "Off"
              : `${Math.round(snippet.vignette * 100)}%`
          }
          onChange={(vignette) => update({ vignette })}
        />
        <Segmented
          label="Shape"
          value={snippet.shape}
          onChange={(shape) => update({ shape })}
          options={[
            {
              value: "auto",
              label: "Fit",
              title: "As tall and wide as the code needs",
            },
            { value: "16:9", label: "16:9", title: "Slides and video" },
            {
              value: "1.91:1",
              label: "OG",
              title: "Link previews on X, LinkedIn, Slack",
            },
            { value: "1:1", label: "1:1", title: "Square feeds" },
            { value: "3:4", label: "3:4", title: "Portrait, phone first" },
          ]}
        />
        <TextInput
          label="Signature"
          value={snippet.signature}
          placeholder="@yourhandle, optional"
          maxLength={48}
          onChange={(signature) => update({ signature })}
        />

        <Toggle
          label="Codeshots mark"
          checked={snippet.credit}
          onChange={(credit) => update({ credit })}
          hint="A small mark in the bottom-left corner. It is how anyone who sees your picture finds out what made it."
        />
      </Section>
    </>
  );
}

/**
 * How the picture is staged: the shell around the window, how it is turned,
 * and what it stands on.
 *
 * This used to live at the bottom of Look, which made that one panel carry
 * presets, canvas, background, padding, light, shape, signature *and* all of
 * this — about a thousand points of scrolling to reach the last control. A
 * panel nobody can see the end of is a panel whose later controls may as well
 * not exist.
 */
/**
 * The models in each family, in the order the Model control offers them.
 *
 * Two phones listed as "Phone" and "Phone, flat edge" was a distinction nobody
 * could act on, and three monitors listed separately would be worse. A family
 * takes one line in the Device list and names its members underneath.
 */
const FAMILIES = new Map<string, Device[]>();
for (const d of DEVICES) {
  if (!d.family) continue;
  FAMILIES.set(d.family, [...(FAMILIES.get(d.family) ?? []), d]);
}

/** The member that stands for its family in the Device list. */
const HEAD_OF: Record<string, string> = Object.fromEntries(
  [...FAMILIES.values()].flatMap((members) =>
    members.map((d) => [d.id, members[0].id]),
  ),
);

/** One entry per thing you can pick: a family collapses to its first member. */
const DEVICE_CHOICES = DEVICES.filter(
  (d) => !d.family || HEAD_OF[d.id] === d.id,
);

/**
 * Which list entry a device shows as selected.
 *
 * Choosing the Pixel leaves `snippet.device` on `phone-wide`, which is not a
 * value the collapsed list has — and a listbox handed a value it does not know
 * shows nothing selected, which is how the picker came to look as though it
 * had defaulted to something nobody chose. Every member maps to the entry that
 * stands for it.
 */
const DEVICE_CHOICE: Record<string, string> = Object.fromEntries(
  DEVICES.map((d) => [d.id, HEAD_OF[d.id] ?? d.id]),
);

/** Devices with a body you can see, and so a finish worth choosing. */
const HAS_FINISH = new Set<string>([
  "laptop",
  ...DEVICES.filter((d) => d.family).map((d) => d.id),
]);

function StagePanel({ snippet, update }: RailProps) {
  // The other models of whatever family is selected, if it has one.
  const family = DEVICES.find((d) => d.id === snippet.device)?.family;
  const siblings = family ? FAMILIES.get(family) : undefined;

  return (
    <>
      <Section title="Shell">
        {/*
         * The two phones are one choice here, not two.
         *
         * They were listed separately as "Phone" and "Phone, flat edge", which
         * is a distinction nobody can act on: both are a tall screen in a dark
         * body, and the difference is a corner radius and the shape of the
         * cut-out. Picking between them meant trying one, looking, and trying
         * the other. One entry and a named model underneath answers the
         * question in the list.
         */}
        <Listbox
          label="Device"
          value={DEVICE_CHOICE[snippet.device]}
          hint={DEVICES.find((d) => d.id === snippet.device)?.note}
          options={DEVICE_CHOICES.map((d) => ({
            value: d.id,
            label: d.label,
            hint: d.note,
          }))}
          onChange={(device) => update({ device: device as Snippet["device"] })}
        />

        {siblings ? (
          <>
            <Segmented
              label="Model"
              value={snippet.device}
              onChange={(device) =>
                update({ device: device as Snippet["device"] })
              }
              options={siblings.map((p) => ({
                value: p.id,
                label: p.model ?? p.label,
              }))}
            />
            <p className="-mt-1.5 text-[12px] text-stage-graphite">
              {[
                DEVICES.find((d) => d.id === snippet.device)?.modelNote,
                "No logos, no maker's marks.",
              ]
                .filter(Boolean)
                .join(" \u00b7 ")}
            </p>
          </>
        ) : null}

        {/*
         * The status row, which only a handset has.
         *
         * It draws over whatever is on the screen, code or screenshot alike,
         * because on a real phone it does. Fixed at 9:41 with four bars and a
         * full battery it read as a showroom demo; a screenshot taken at 2am
         * says something different with 2:14 and a red battery on it.
         */}
        {family === "phone" ? (
          <>
            <TextInput
              label="Time"
              value={snippet.status.time}
              placeholder="9:41"
              maxLength={12}
              onChange={(time) =>
                update({ status: { ...snippet.status, time } })
              }
            />
            <Slider
              label="Battery"
              value={snippet.status.battery}
              min={0}
              max={100}
              step={5}
              display={`${snippet.status.battery}%`}
              onChange={(battery) =>
                update({ status: { ...snippet.status, battery } })
              }
            />
            <Slider
              label="Signal"
              value={snippet.status.signal}
              min={0}
              max={4}
              step={1}
              display={
                snippet.status.signal === 0
                  ? "No service"
                  : `${snippet.status.signal} bars`
              }
              onChange={(signal) =>
                update({ status: { ...snippet.status, signal } })
              }
            />
            <Toggle
              label="Wi-Fi"
              checked={snippet.status.wifi}
              onChange={(wifi) =>
                update({ status: { ...snippet.status, wifi } })
              }
            />
            {/* Off by default: a row carrying every symbol at once is not a
                phone anybody is holding. */}
            <Toggle
              label="Bluetooth"
              checked={snippet.status.bluetooth}
              onChange={(bluetooth) =>
                update({ status: { ...snippet.status, bluetooth } })
              }
            />
            <Toggle
              label="Playing"
              hint="The note a phone shows while something is playing."
              checked={snippet.status.music}
              onChange={(music) =>
                update({ status: { ...snippet.status, music } })
              }
            />
            <Toggle
              label="Silent"
              hint="The bell with a line through it."
              checked={snippet.status.silent}
              onChange={(silent) =>
                update({ status: { ...snippet.status, silent } })
              }
            />
          </>
        ) : null}

        {snippet.device === "browser" ? (
          <TextInput
            label="Address"
            value={snippet.url}
            placeholder="localhost:3000"
            mono
            maxLength={120}
            onChange={(url) => update({ url })}
          />
        ) : null}

        {/* Every device with a body has a finish. This was laptop-only, which
            left the two phones and the monitor permanently silver with no
            indication that the control they wanted existed at all. */}
        {HAS_FINISH.has(snippet.device) ? (
          <>
            <Field label="Finish">
              <div
                role="radiogroup"
                aria-label="Finish"
                className="flex flex-wrap gap-2"
              >
                {SHELL_ORDER.map((id) => {
                  const selected = id === snippet.shell;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      title={SHELL_LABELS[id]}
                      onClick={() => update({ shell: id })}
                      className={`size-8 cursor-pointer rounded-full transition-shadow ${
                        selected
                          ? "ring-2 ring-stage-ink ring-offset-2 ring-offset-stage"
                          : "ring-1 ring-stage-rule hover:ring-stage-ink/40"
                      }`}
                      style={{ background: SHELLS[id].chassis }}
                    >
                      <span className="sr-only">{SHELL_LABELS[id]}</span>
                    </button>
                  );
                })}
              </div>
            </Field>
            <p className="-mt-1.5 text-[12px] text-stage-graphite">
              {SHELL_LABELS[snippet.shell]}
            </p>
          </>
        ) : null}

        <Segmented
          label="Lean"
          value={snippet.tilt}
          onChange={(tilt) => update({ tilt })}
          options={TILTS.map((t) => ({ value: t.id, label: t.short }))}
        />
        <Slider
          label="Rotate"
          value={snippet.rotate}
          min={-20}
          max={20}
          display={`${snippet.rotate}°`}
          onChange={(rotate) => update({ rotate })}
        />
        <Slider
          label="Standing on"
          hint="A floor under the window: a blurred reflection and the shadow where it touches."
          value={snippet.reflection}
          min={0}
          max={1}
          step={0.05}
          display={
            snippet.reflection === 0
              ? "Nothing"
              : `${Math.round(snippet.reflection * 100)}%`
          }
          onChange={(reflection) => update({ reflection })}
        />
        <Slider
          label="Glass"
          hint="How much of the canvas shows through the window."
          value={snippet.glass}
          min={0}
          max={0.75}
          step={0.05}
          display={
            snippet.glass === 0
              ? "Solid"
              : `${Math.round(snippet.glass * 100)}%`
          }
          onChange={(glass) => update({ glass })}
        />
        <Slider
          label="Corner radius"
          value={snippet.radius}
          min={0}
          max={32}
          display={`${snippet.radius}px`}
          onChange={(radius) => update({ radius })}
        />
        <Segmented
          label="Shadow"
          value={snippet.shadow}
          onChange={(shadow) => update({ shadow })}
          options={[
            { value: 0, label: "None" },
            { value: 1, label: "Close" },
            { value: 2, label: "Lifted" },
            { value: 3, label: "Deep" },
          ]}
        />
        <Toggle
          label="Edge highlight"
          hint="A thin light ring just inside the window edge"
          checked={snippet.inset}
          onChange={(inset) => update({ inset })}
        />
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Editor chrome
// ---------------------------------------------------------------------------

function EditorPanel({ snippet, update }: RailProps) {
  const style = editorStyle(snippet.editor);

  return (
    <>
      <Section title="Editor">
        <Listbox
          label="Looks like"
          value={snippet.editor}
          hint={style.note}
          options={EDITOR_STYLES.map((e) => ({
            value: e.id,
            label: e.label,
            hint: e.note,
          }))}
          onChange={(id) => {
            // Switching editor brings the chrome that editor is known for.
            // Picking Neovim and getting no statusline would be picking
            // Neovim and getting none of Neovim.
            const editor = id as Snippet["editor"];
            const next = editorStyle(editor);
            update({
              editor,
              statusBar: next.status === "powerline" ? true : snippet.statusBar,
              minimap: next.forcesMinimap ? true : snippet.minimap,
              sidebar: next.panelHeader === "path" ? true : snippet.sidebar,
            });
          }}
        />
      </Section>

      <Divider />

      <Section title="Window">
        <Segmented
          label="Controls"
          value={snippet.frame}
          onChange={(frame) => update({ frame })}
          options={[
            { value: "mac", label: "macOS" },
            { value: "win", label: "Windows" },
            { value: "none", label: "None" },
          ]}
        />
        {snippet.frame !== "none" ? (
          <TextInput
            label="Title"
            value={snippet.title}
            placeholder={`${snippet.panes[0]?.title ?? "file"} — ${snippet.folder}`}
            maxLength={120}
            onChange={(title) => update({ title })}
          />
        ) : null}
      </Section>

      <Divider />

      <Section
        title="Chrome"
        hint="Turn on what a real capture of your editor would have shown."
      >
        <Toggle
          label="Tab bar"
          checked={snippet.tabs}
          onChange={(tabs) => update({ tabs })}
        />
        <Toggle
          label="File explorer"
          checked={snippet.sidebar}
          onChange={(sidebar) => update({ sidebar })}
        />
        <Toggle
          label="Activity bar"
          hint="The icon strip down the far left"
          checked={snippet.activityBar}
          onChange={(activityBar) => update({ activityBar })}
        />
        <Toggle
          label="Breadcrumbs"
          checked={snippet.breadcrumbs}
          onChange={(breadcrumbs) => update({ breadcrumbs })}
        />
        <Toggle
          label="Minimap"
          hint="Drawn from your real tokens, not faked"
          checked={snippet.minimap}
          onChange={(minimap) => update({ minimap })}
        />
        <Toggle
          label="Status bar"
          checked={snippet.statusBar}
          onChange={(statusBar) => update({ statusBar })}
        />
        <Toggle
          label="Line numbers"
          checked={snippet.lineNumbers}
          onChange={(lineNumbers) => update({ lineNumbers })}
        />
        <Toggle
          label="Indent guides"
          checked={snippet.indentGuides}
          onChange={(indentGuides) => update({ indentGuides })}
        />
        <Toggle
          label="Language in the corner"
          checked={snippet.langBadge}
          onChange={(langBadge) => update({ langBadge })}
        />
      </Section>

      {snippet.sidebar ||
      snippet.statusBar ||
      snippet.breadcrumbs ||
      snippet.frame !== "none" ? (
        <>
          <Divider />
          <Section title="Project">
            <TextInput
              label="Folder"
              value={snippet.folder}
              placeholder="api"
              mono
              maxLength={48}
              onChange={(folder) => update({ folder })}
            />
            {snippet.statusBar ? (
              <TextInput
                label="Branch"
                value={snippet.branch}
                placeholder="main"
                mono
                maxLength={48}
                onChange={(branch) => update({ branch })}
              />
            ) : null}
          </Section>
        </>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Panes
// ---------------------------------------------------------------------------

/** Everything a terminal pane takes from the shell it is running. */
function shellPatch(shell: (typeof TERMINAL_SHELLS)[number]): Partial<Pane> {
  return { lang: shell.lang, title: shell.title, ghostTabs: [] };
}

function PanesPanel({
  snippet,
  update,
  updatePane,
  addPane,
  removePane,
  onAddShot,
  onEditShot,
  activePaneId,
  setActivePaneId,
}: RailProps) {
  const languages = useMemo(() => allLanguages(), []);
  const featured = languages.filter((l) => l.featured);
  const rest = languages.filter((l) => !l.featured);
  const active =
    snippet.panes.find((p) => p.id === activePaneId) ?? snippet.panes[0];

  return (
    <>
      <Section
        title="Layout"
        hint="Several files in one picture: a before beside an after, a call beside its response."
      >
        {snippet.panes.length > 1 ? (
          <Segmented
            label="Split"
            value={snippet.split}
            onChange={(split) => update({ split })}
            options={[
              { value: "row", label: "Side by side" },
              { value: "column", label: "Stacked" },
            ]}
          />
        ) : null}

        <div className="space-y-1.5">
          {snippet.panes.map((pane, i) => {
            const isActive = pane.id === active.id;
            return (
              <div
                key={pane.id}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                  isActive
                    ? "border-stage-ink/45 bg-stage-raised"
                    : "border-stage-rule"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePaneId(pane.id)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5 truncate font-mono text-[12px] text-stage-ink">
                    {pane.shot ? <Mark image /> : null}
                    <span className="truncate">{pane.title || `Pane ${i + 1}`}</span>
                  </span>
                  {/* What the pane holds, in its own terms. A picture pane
                      carries a language because every pane does, and reading
                      "plain text" under a screenshot describes nothing
                      anybody put there. */}
                  <span className="block text-[11px] text-stage-graphite">
                    {pane.shot ? "image" : pane.lang}
                  </span>
                </button>
                {snippet.panes.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      removePane(pane.id);
                      if (isActive) {
                        const next = snippet.panes.find(
                          (p) => p.id !== pane.id,
                        );
                        if (next) setActivePaneId(next.id);
                      }
                    }}
                    title={`Close ${pane.title}`}
                    className="cursor-pointer rounded p-1 text-stage-graphite transition-colors hover:bg-stage-rule hover:text-stage-ink"
                  >
                    <span className="sr-only">Close {pane.title}</span>
                    <svg
                      viewBox="0 0 16 16"
                      className="size-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {snippet.panes.length < 4 ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                // Point the panel at the pane that was just made: it is the
                // one about to be edited.
                const made = addPane();
                if (made) setActivePaneId(made);
              }}
              className="flex-1 cursor-pointer rounded-md border border-stage-rule border-dashed px-3 py-2 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/50 hover:bg-stage-raised"
            >
              Add a pane
            </button>
            {/*
             * A picture is a pane, so adding one is the same gesture as
             * adding code. That is the whole of what mixing them costs: the
             * split layout already knew how to put two panes side by side and
             * never asked what was in them.
             */}
            <button
              type="button"
              onClick={onAddShot}
              className="flex-1 cursor-pointer rounded-md border border-stage-rule border-dashed px-3 py-2 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/50 hover:bg-stage-raised"
            >
              Add a screenshot
            </button>
          </div>
        ) : (
          <p className="text-[12px] text-stage-graphite">
            Four panes is the limit. Past that nothing is readable at feed size.
          </p>
        )}
      </Section>

      <Divider />

      <Section
        title={
          snippet.panes.length > 1 ? `Editing ${active.title}` : "This pane"
        }
      >
        {/*
         * A picture pane is not a file, so none of what follows applies to it:
         * it has no kind to switch, no grammar to pick, no shell, and no
         * column to wrap at. What it does have is a tab label, a caption and
         * the image editor, which is where everything about the picture
         * itself lives.
         */}
        {active.shot ? (
          <>
            <p className="text-[12.5px] text-stage-graphite">
              A screenshot,{" "}
              <span className="tabular-nums">
                {active.shot.w} × {active.shot.h}
              </span>
              . Crop, stretch and turn it in the image editor.
            </p>
            <button
              type="button"
              onClick={onEditShot}
              className="w-full cursor-pointer rounded-md border border-stage-rule px-3 py-2 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/50 hover:bg-stage-raised"
            >
              Edit image
            </button>
          </>
        ) : null}

        {/* What this pane is, before what is in it.
            A terminal was only reachable by picking the Terminal preset, which
            meant the one pane kind that is not an editor could not be chosen
            without throwing away your whole look to get it. */}
        {active.shot ? null : (
          <>
            <Segmented
              label="Pane"
              value={active.kind}
              onChange={(kind) => {
                if (kind === active.kind) return;
                updatePane(
                  active.id,
                  kind === "terminal"
                    ? { kind, ...shellPatch(TERMINAL_SHELLS[0]) }
                    : /*
                       * Back to a file.
                       *
                       * The name goes with it, because "zsh" is not a filename and
                       * leaving it there is how a shell session's name ends up on
                       * somebody's TypeScript. So does the grammar: the language
                       * on a terminal pane was chosen by the shell picker, not by
                       * anybody, and carrying `powershell` into a code pane means
                       * the next thing pasted is highlighted as PowerShell for no
                       * reason either of us could explain.
                       */
                      {
                        kind,
                        ...forLanguage(
                          { ...active, title: "" },
                          TERMINAL_SHELLS.some((x) => x.lang === active.lang)
                            ? DEFAULT_LANG
                            : active.lang,
                        ),
                      },
                );
              }}
              options={[
                { value: "code", label: "Code" },
                { value: "terminal", label: "Terminal" },
              ]}
            />

            {active.kind === "terminal" ? (
              <Listbox
                label="Shell"
                value={
                  TERMINAL_SHELLS.find((x) =>
                    active.title.toLowerCase().includes(x.id),
                  )?.id ?? "zsh"
                }
                hint={
                  TERMINAL_SHELLS.find((x) =>
                    active.title.toLowerCase().includes(x.id),
                  )?.note
                }
                options={TERMINAL_SHELLS.map((x) => ({
                  value: x.id,
                  label: x.label,
                  hint: x.note,
                }))}
                onChange={(id) => {
                  const shell = TERMINAL_SHELLS.find((x) => x.id === id);
                  if (shell) updatePane(active.id, shellPatch(shell));
                }}
              />
            ) : (
              <Listbox
                // 242 of them. Walking that with arrow keys is not a design.
                searchable
                label="Language"
                value={active.lang}
                hint={
                  toolNameFor(active.lang)
                    ? `Format runs ${toolNameFor(active.lang)}.`
                    : "No formatter parses this, so the code stays exactly as pasted."
                }
                options={[
                  ...featured.map((l) => ({
                    value: l.id,
                    label: l.label,
                    group: "Common",
                    adornment: <Mark lang={l.id} />,
                  })),
                  ...rest.map((l) => ({
                    value: l.id,
                    label: l.label,
                    group: `Everything else (${rest.length})`,
                    adornment: <Mark lang={l.id} />,
                  })),
                ]}
                onChange={(lang) =>
                  updatePane(active.id, forLanguage(active, lang))
                }
              />
            )}
          </>
        )}

        <TextInput
          label="File name"
          value={active.title}
          placeholder="retry.ts"
          mono
          maxLength={120}
          onChange={(title) => updatePane(active.id, { title })}
        />
        <ListInput
          label="Other tabs"
          value={active.ghostTabs}
          placeholder="client.ts, index.ts"
          mono
          maxLength={200}
          onChange={(tabs) =>
            updatePane(active.id, { ghostTabs: tabs.slice(0, 6) })
          }
        />
        <TextInput
          label="Caption"
          value={active.caption}
          placeholder="Before"
          maxLength={160}
          onChange={(caption) => updatePane(active.id, { caption })}
        />

        <Slider
          label="Wrap long lines at"
          value={active.wrapAt}
          min={0}
          max={160}
          step={2}
          display={active.wrapAt === 0 ? "Off" : `${active.wrapAt} cols`}
          onChange={(wrapAt) => updatePane(active.id, { wrapAt })}
        />
        {snippet.lineNumbers ? (
          <NumberField
            label="First line is"
            value={active.startLine}
            min={0}
            max={999999}
            hint="For a snippet lifted out of the middle of a file."
            onChange={(startLine) => updatePane(active.id, { startLine })}
          />
        ) : null}

        {Object.keys(active.marks).length > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-md bg-stage-raised px-3 py-2">
            <span className="text-[13px] text-stage-ink/85">
              {Object.keys(active.marks).length} lines marked
            </span>
            <button
              type="button"
              onClick={() => updatePane(active.id, { marks: {} })}
              className="cursor-pointer text-[12px] text-stage-graphite underline-offset-2 hover:text-stage-ink hover:underline"
            >
              Clear
            </button>
          </div>
        ) : (
          <p className="text-[12px] leading-snug text-stage-graphite">
            Click a line in the preview to focus it, which dims the rest. Click
            again for added, removed, then flagged.
          </p>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------

function TypePanel({
  snippet,
  update,
  customThemes,
  saveCustomTheme,
  deleteCustomTheme,
  starterTheme,
  say,
}: RailProps) {
  const [group, setGroup] = useGroupOf(themeGroupOf(snippet.theme));
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<CustomTheme | null>(null);
  const font = monoFont(snippet.font);
  const everything = useMemo(() => allThemes(), []);

  const shown =
    group === "Yours" ? [] : THEMES.filter((t) => t.group === group);

  return (
    <>
      <Section title="Theme">
        <div className="flex flex-wrap gap-1">
          {THEME_GROUPS.map((g) => (
            <GroupPill key={g} active={g === group} onClick={() => setGroup(g)}>
              {g}
            </GroupPill>
          ))}
        </div>

        {group === "Yours" ? (
          <div className="space-y-2">
            {customThemes.length === 0 ? (
              <p className="text-[12px] leading-snug text-stage-graphite">
                Nothing here yet. Build one from twelve colours and the whole
                editor — sidebar, tabs, gutter, status bar — is derived from
                them.
              </p>
            ) : (
              <SwatchGrid label="Your themes" columns={3}>
                {customThemes.map((t) => (
                  <Swatch
                    key={t.name}
                    selected={themeId(t) === snippet.theme}
                    title={t.name}
                    onClick={() => update({ theme: themeId(t) })}
                  >
                    <span
                      aria-hidden
                      className="flex h-full w-full flex-col justify-end gap-[3px] p-2"
                      style={{ background: t.bg }}
                    >
                      <span
                        className="h-[3px] w-[70%] rounded-full"
                        style={{ background: t.keyword }}
                      />
                      <span
                        className="h-[3px] w-[90%] rounded-full"
                        style={{ background: t.fg, opacity: 0.8 }}
                      />
                      <span
                        className="h-[3px] w-[55%] rounded-full"
                        style={{ background: t.string }}
                      />
                    </span>
                  </Swatch>
                ))}
              </SwatchGrid>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setEditing(
                    customThemes.find((t) => themeId(t) === snippet.theme) ?? {
                      ...starterTheme,
                    },
                  )
                }
                className="cursor-pointer rounded-md border border-stage-rule px-3 py-2 text-[13px] text-stage-ink transition-colors hover:border-stage-ink/40 hover:bg-stage-raised"
              >
                {isCustomTheme(snippet.theme)
                  ? "Edit this theme"
                  : "Build a theme"}
              </button>
              {isCustomTheme(snippet.theme) ? (
                <button
                  type="button"
                  onClick={() => {
                    const name = snippet.theme.replace("custom:", "");
                    deleteCustomTheme(name);
                    update({ theme: "vitesse-dark" });
                    say(`Deleted ${name}.`);
                  }}
                  className="cursor-pointer text-[12px] text-stage-graphite underline-offset-2 hover:text-stage-ink hover:underline"
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        ) : showAll ? (
          <Listbox
            // Sixty-five, and the useful ones are findable by family rather
            // than by first letter: "catppuccin", "rose", "light".
            searchable
            label={`All themes (${everything.length})`}
            value={snippet.theme}
            maxHeight={360}
            options={everything.map((t) => ({
              value: t.id,
              label: t.label,
              adornment: <ThemeDot id={t.id} dark={t.dark} />,
            }))}
            onChange={(theme) => update({ theme })}
          />
        ) : (
          <SwatchGrid label="Theme" columns={3}>
            {shown.map((t) => (
              <Swatch
                key={t.id}
                selected={t.id === snippet.theme}
                title={t.label}
                onClick={() => update({ theme: t.id })}
              >
                {/* Four bars: surface, text, keyword, string. Enough to
                    recognise a theme without downloading it. */}
                <span
                  aria-hidden
                  className="flex h-full w-full flex-col justify-end gap-[3px] p-2"
                  style={{ background: t.swatch[0] }}
                >
                  <span
                    className="h-[3px] w-[70%] rounded-full"
                    style={{ background: t.swatch[2] }}
                  />
                  <span
                    className="h-[3px] w-[90%] rounded-full"
                    style={{ background: t.swatch[1], opacity: 0.8 }}
                  />
                  <span
                    className="h-[3px] w-[55%] rounded-full"
                    style={{ background: t.swatch[3] }}
                  />
                </span>
              </Swatch>
            ))}
          </SwatchGrid>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[12px] text-stage-graphite">
            {themeLabel(snippet.theme)}
          </p>
          {group !== "Yours" ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="shrink-0 cursor-pointer text-[12px] text-stage-graphite underline-offset-2 hover:text-stage-ink hover:underline"
            >
              {showAll ? "Show the shortlist" : `All ${everything.length}`}
            </button>
          ) : null}
        </div>
      </Section>

      <Divider />

      <Section title="Face">
        <Listbox
          label="Font"
          value={snippet.font}
          hint={font.note}
          options={MONO_FONTS.map((f) => ({
            value: f.id,
            label: f.label,
            hint: f.ligatures ? "Ligatures" : undefined,
            labelStyle: {
              fontFamily: `"${f.family}", ui-monospace, monospace`,
            },
          }))}
          onChange={(f) => update({ font: f })}
        />

        <Slider
          label="Size"
          value={snippet.fontSize}
          min={9}
          max={32}
          display={`${snippet.fontSize}px`}
          onChange={(fontSize) => update({ fontSize })}
        />
        <Slider
          label="Line height"
          value={snippet.lineHeight}
          min={1.1}
          max={2.4}
          step={0.02}
          display={snippet.lineHeight.toFixed(2)}
          onChange={(lineHeight) => update({ lineHeight })}
        />
        {font.ligatures ? (
          <Toggle
            label="Ligatures"
            hint="Joins => and !== into single glyphs"
            checked={snippet.ligatures}
            onChange={(ligatures) => update({ ligatures })}
          />
        ) : null}
        <Segmented
          label="Tab width"
          value={snippet.tabSize}
          onChange={(tabSize) => update({ tabSize })}
          options={[
            { value: 2, label: "2" },
            { value: 4, label: "4" },
            { value: 8, label: "8" },
          ]}
        />
      </Section>

      {editing ? (
        <ThemeEditor
          theme={editing}
          onCancel={() => setEditing(null)}
          onSave={async (t) => {
            const id = await saveCustomTheme(t);
            update({ theme: id });
            setEditing(null);
            setGroup("Yours");
            say(`Saved ${t.name}.`);
          }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------

/**
 * An angle as a direction somebody can picture.
 *
 * "20°" says nothing about where a light is. "Top right" does, and it is the
 * same information.
 */
function bearing(deg: number): string {
  const names = [
    "Top",
    "Top right",
    "Right",
    "Bottom right",
    "Bottom",
    "Bottom left",
    "Left",
    "Top left",
  ];
  return names[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function Divider() {
  return <div className="mx-4 border-stage-rule border-t" />;
}

/** A language's real mark, at list size. A picture gets the picture mark. */
function Mark({ lang, image = false }: { lang?: string; image?: boolean }) {
  const mark = image ? IMAGE_MARK : fileMark(lang ?? "text");
  if (mark.kind === "letters") {
    return (
      <span
        aria-hidden
        className="flex size-4 shrink-0 items-center justify-center rounded-[4px] text-[8px] font-bold"
        style={{ background: mark.fill, color: mark.ink }}
      >
        {mark.text}
      </span>
    );
  }
  return (
    <svg viewBox={mark.icon.viewBox} className="size-4 shrink-0" aria-hidden>
      {mark.icon.paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ?? mark.icon.color}
          opacity={p.opacity}
        />
      ))}
    </svg>
  );
}

/** A theme's surface and accent, so the list is a list of looks. */
function ThemeDot({ id, dark }: { id: string; dark: boolean }) {
  const meta = themeMeta(id);
  const [bg, fg, keyword, string] =
    meta?.swatch ??
    (dark
      ? ["#1b1b1f", "#d6d6da", "#8aa9ff", "#89d185"]
      : ["#ffffff", "#24292e", "#1976d2", "#22863a"]);
  return (
    <span
      aria-hidden
      className="flex size-4 shrink-0 flex-col justify-center gap-[1.5px] overflow-hidden rounded-[4px] px-[3px] ring-1 ring-black/25"
      style={{ background: bg }}
    >
      <span
        className="h-[1.5px] w-full rounded-full"
        style={{ background: keyword }}
      />
      <span
        className="h-[1.5px] w-[70%] rounded-full"
        style={{ background: fg, opacity: 0.75 }}
      />
      <span
        className="h-[1.5px] w-[45%] rounded-full"
        style={{ background: string }}
      />
    </span>
  );
}

function GroupPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`cursor-pointer rounded px-2 py-1 text-[12px] transition-colors ${
        active
          ? "bg-stage-ink text-stage"
          : "text-stage-graphite hover:text-stage-ink"
      }`}
    >
      {children}
    </button>
  );
}
