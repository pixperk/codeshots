import type { Metadata } from "next";
import Link from "next/link";
import { bundledLanguagesInfo, bundledThemesInfo } from "shiki";
import { BrandMark, LanguageMark } from "@/components/BrandMark";
import { Wordmark } from "@/components/Wordmark";
import { BuildStage } from "@/components/landing/BuildStage";
import { CanvasGallery } from "@/components/landing/CanvasGallery";
import { FormatScroll } from "@/components/landing/FormatScroll";
import { GuidedDemo } from "@/components/landing/GuidedDemo";
import { Hero } from "@/components/landing/Hero";
import { Showcase } from "@/components/landing/Showcase";
import { languageLabel } from "@/lib/languages";
import { formatStars, stars } from "@/lib/stars";
import { TOOL_NAMES } from "@/lib/format";
import { SITE } from "./layout";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * Every number on this page is counted at build time from the thing it
 * describes, not typed in. A claim that cannot go stale is worth more than one
 * that sounds bigger.
 */
const GRAMMARS = bundledLanguagesInfo.length;
const THEME_COUNT = bundledThemesInfo.length;
const FORMATTERS = [...new Set(Object.values(TOOL_NAMES))];

export default async function Home() {
  const starCount = await stars();

  return (
    <>
      <JsonLd />

      {/* The reading rule. One pixel, the only accent on the page. */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-px" aria-hidden>
        <div className="scroll-rule h-full w-full bg-mark" />
      </div>

      <Header starCount={starCount} />

      {/* --- Opening. The destination, visible before a word is read. ----- */}
      <Hero languages={GRAMMARS} formatters={FORMATTERS.length} />

      {/* --- The stage: the product building itself. ---------------------- */}
      <BuildStage />

      {/* --- Live demo, immediately after watching it get built. ---------- */}
      <section className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-16">
          <div className="reveal-soft min-w-0">
            <h2 className="font-display text-title">Now do it yourself</h2>
            <p className="mt-5 max-w-[42ch] text-body text-graphite">
              Four steps, each one the real operation. By the end you are holding an actual export rather than
              having watched a tour of one.
            </p>
            {/*
             * Said here rather than in the hero, and deliberately.
             *
             * The hero has one job, which is the formatter claim, and a second
             * claim beside it makes neither land. This is the first moment the
             * reader has seen what the product does, so it is the first moment
             * "it does that too" means anything to them.
             */}
            <p className="mt-4 max-w-[42ch] text-body text-graphite">
              Got a screenshot rather than code?{" "}
              <span className="text-chalk">Paste that instead.</span> Every canvas, shadow, frame and device
              here works on any picture, not only on code.
            </p>
            <dl className="mt-10 grid max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-3 border-rule border-t pt-6 text-support">
              <Spec term="Languages">{GRAMMARS} grammars</Spec>
              <Spec term="Themes">{THEME_COUNT}, plus your own</Spec>
              <Spec term="Formatters">{FORMATTERS.length} real ones</Spec>
              <Spec term="Editors">6, drawn properly</Spec>
              <Spec term="Screenshots">Paste or drop any image</Spec>
              <Spec term="Export">PNG, WebP, JPEG, SVG</Spec>
            </dl>
          </div>
          <GuidedDemo />
        </div>
      </section>

      {/* --- Formatting. ---------------------------------------------------- */}
      <section className="border-rule border-t bg-ink">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center lg:gap-16">
            <div className="reveal-soft min-w-0">
              <h2 className="font-display text-title">It formats before it draws</h2>
              <p className="mt-5 max-w-[48ch] text-body text-graphite">
                Other tools photograph whatever you paste. If it arrived minified, that is what your audience sees.
                Codeshots reaches for the formatter the language actually uses: the real tool, compiled to
                WebAssembly, run here.
              </p>
              <ul className="mt-8 flex flex-wrap gap-2">
                {FORMATTERS.map((name) => (
                  <li
                    key={name}
                    className="rounded-full border border-rule-strong px-3 py-1.5 font-mono text-[0.8125rem] text-chalk"
                  >
                    {name}
                  </li>
                ))}
              </ul>
              <p className="mt-6 max-w-[48ch] text-support text-graphite">
                A language with no formatter that parses it is marked{" "}
                <span className="font-mono text-chalk">highlight only</span> and left exactly as pasted. Guessing at
                indentation would put something wrong in front of your readers.
              </p>
            </div>

            <FormatScroll />
          </div>
        </div>
      </section>

      {/* --- Six editors. The page's one light break. --------------------- */}
      <section className="bg-paper text-void">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
          <h2 className="reveal-soft max-w-[22ch] font-display text-title">
            Six editors, and they differ where editors actually differ
          </h2>
          <p className="reveal-soft mt-5 max-w-[60ch] text-body text-slate">
            Not six tab shapes. Xcode has no tab bar and no icon rail: a navigator row sits across the top of its
            panel and a jump bar names the file. Neovim counts lines from the cursor, fills the rest of the buffer
            with tildes and puts the mode in its statusline. Each one was checked against its own interface.
          </p>

          <div className="stagger mt-14 grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            <EditorTile id="ed-vscode" title="VS Code" note="Activity rail, EXPLORER, accent above the active tab." />
            <EditorTile id="ed-jetbrains" title="JetBrains" note="A navigation bar, and a tree root that shows its path." />
            <EditorTile id="ed-xcode" title="Xcode" note="No rail, no tabs. A navigator row and a jump bar." />
            <EditorTile id="ed-zed" title="Zed" note="No rail. Plain text tabs over the file's path." />
            <EditorTile id="ed-sublime" title="Sublime Text" note="FOLDERS, no file icons, the minimap always on." />
            <EditorTile id="ed-neovim" title="Neovim" note="Relative numbers, tildes, a powerline statusline." />
          </div>
        </div>
      </section>

      {/* --- Line marks. -----------------------------------------------------
          The feature that changes what a picture is *for*, and the one the
          page had no example of: every other render here shows a nice-looking
          file, which is a picture of some code rather than a picture of a
          point. Two tiles, because a diff and a focus are the two things
          people are actually arguing with.
          ------------------------------------------------------------------- */}
      <section className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-16">
          <div className="reveal-soft min-w-0">
            <h2 className="font-display text-title">Mark the line you are arguing about</h2>
            <p className="mt-5 text-body text-graphite">
              Click the gutter to focus a line and everything else dims, or mark one added, removed or warned. Two
              panes side by side, each with a caption, make a before and an after one picture instead of two that
              somebody has to staple together in their head.
            </p>
            <p className="mt-5 text-body text-graphite">
              This is the difference between a picture of some code and a picture of the point you are making.
            </p>
          </div>

          <div className="stagger grid min-w-0 gap-7 sm:grid-cols-2">
            <Tile
              id="split"
              title="Before and after"
              body="Two panes, two captions, the removed lines marked in one and the added lines in the other."
            />
            <Tile
              id="focus"
              title="One line focused"
              body="The rest dims. A warned line keeps its mark, so the caveat travels with the claim."
            />
          </div>
        </div>
      </section>

      {/* --- Canvases. ------------------------------------------------------ */}
      <section className="border-rule border-y py-20 lg:py-24">
        <div className="mx-auto mb-10 w-full max-w-[1180px] px-5 sm:px-8">
          <h2 className="reveal-soft font-display text-title">Canvases, generated</h2>
          <p className="reveal-soft mt-4 max-w-[56ch] text-body text-graphite">
            Every background is vector art made in the browser, so a 6&times; export has no pixels to run out of.
            Apple owns its wallpapers, so these are drawn from scratch in the same spirit. Bring your own if you
            prefer; the file is read in your tab and never uploaded.
          </p>
        </div>
        <CanvasGallery />
      </section>

      {/* --- Screenshots. ----------------------------------------------------
          The other half of the product, paid off.

          The demo section promises it in one line and nothing on the page
          backed that up, so anybody who came here with a screenshot rather
          than a snippet had to take it on trust. One section, two pictures:
          enough to be believed, not so much that the page becomes about it.
          ------------------------------------------------------------------- */}
      <section className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-16">
          <div className="reveal-soft min-w-0">
            <h2 className="font-display text-title">A screenshot gets the same treatment</h2>
            <p className="mt-5 text-body text-graphite">
              Paste or drop any image and it becomes the subject. Every canvas, shadow, frame, lean and device here
              works on it, because none of them ever asked what was inside the window.
            </p>
            <p className="mt-5 text-body text-graphite">
              Crop it, trim its edges, turn it, stretch it to the shape of the screen it is going into. Mark it up
              with boxes, arrows and labels, which stay vector in the export and stay movable afterwards.
            </p>
            <p className="mt-5 text-body text-graphite">
              Redaction is the one thing that is not reversible, deliberately. It destroys those pixels rather than
              covering them, because a black rectangle drawn over an image leaves the image underneath it in the
              file.
            </p>
          </div>

          <div className="stagger grid min-w-0 gap-7 sm:grid-cols-2">
            <Tile
              id="marked"
              title="Marked up"
              body="A box, an arrow and a label, on a display with a reflection under it."
            />
            <Tile
              id="mixed"
              title="Beside your code"
              body="A pane can hold a picture, so the command and what it printed are one image."
            />
          </div>
        </div>
      </section>

      {/* --- Vector. -------------------------------------------------------- */}
      <section className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-16">
          <div className="reveal-soft min-w-0">
            <h2 className="font-display text-title">The export is a vector</h2>
            <p className="mt-5 text-body text-graphite">
              There is no screenshot step anywhere in this product. The picture is built as SVG from the start, so
              the words in it are real text: it scales to any size without softening, opens in Figma as editable
              type, and a 6&times; PNG has no pixels to run out of.
            </p>
            <p className="mt-5 text-body text-graphite">
              It is also why the preview and the download can never disagree here. They are the same file.
            </p>
          </div>

          <div className="stagger grid min-w-0 gap-7 sm:grid-cols-2">
            <Tile
              id="laptop"
              title="On a laptop"
              body="A shell ported from devices.css, in five finishes, with a reflection under it."
            />
            <Tile
              id="terminal"
              title="Terminal panes"
              body="Half of what developers post is output, not source. Stack a shell session under the code."
            />
          </div>
        </div>
      </section>

      {/* --- The objection. ------------------------------------------------- */}
      <section className="border-rule border-t bg-ink">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-24 sm:px-8 lg:py-32">
          <h2 className="reveal-soft max-w-[24ch] font-display text-title">
            When you should not post an image at all
          </h2>
          <div className="reveal-soft mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
            <p className="text-body text-graphite">
              An image of code cannot be copied, searched, translated or read aloud by a screen reader. In a README,
              a blog post or documentation you control, a plain text code block beats anything on this page, and you
              should use one.
            </p>
            <p className="text-body text-graphite">
              Where an image genuinely is the right answer, such as a feed, a slide or a message to somebody without
              your repo, Codeshots also gives you an embed. Same picture, but the code inside stays real text with a
              copy button.
            </p>
          </div>
        </div>
      </section>

      {/* --- Last action. ----------------------------------------------------
          The words on the left, one finished export on the right.

          This was the words alone, which left half the last screen of the page
          empty — the final thing anybody saw before deciding whether to click.
          The picture is a real render, the same as every other one here, and
          it is doing the arguing: the page has just spent several thousand
          words claiming the output is worth posting, and this is the output.
          --------------------------------------------------------------- */}
      <section className="mx-auto flex min-h-[70vh] w-full max-w-[1180px] flex-col justify-center px-5 py-24 sm:px-8">
        <div className="reveal-soft grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
          <div>
            <h2 className="max-w-[16ch] font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.95] tracking-[-0.04em]">
              Paste a snippet and see.
            </h2>
            <p className="mt-6 max-w-[48ch] text-body text-graphite">
              No account, no upload, nothing stored. A shared link carries the whole snippet inside itself.
            </p>
            <Link
              href="/studio"
              className="mt-10 inline-block rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
            >
              Open the studio
            </Link>
          </div>

          <Showcase
            id="hero"
            label="A finished Codeshots export"
            className="hidden h-[clamp(260px,30vw,380px)] overflow-hidden rounded-2xl lg:flex"
          />
        </div>
      </section>

      <Footer />
    </>
  );
}

// ---------------------------------------------------------------------------

function Header({ starCount }: { starCount: number | null }) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-rule border-b bg-void/70 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" aria-label="Codeshots home">
          <Wordmark className="h-5 w-auto" tone="light" />
        </Link>
        <nav className="flex items-center gap-4 text-support sm:gap-6">
          <GitHubStars count={starCount} />
          <Link
            href="/languages/typescript"
            className="hidden text-graphite underline-offset-4 transition-colors hover:text-chalk sm:inline"
          >
            Languages
          </Link>
          <Link
            href="/studio"
            className="rounded-full border border-rule-strong px-4 py-1.5 text-chalk transition-colors hover:bg-ink"
          >
            Studio
          </Link>
        </nav>
      </div>
    </header>
  );
}

/**
 * The repository, and its stars once it has any.
 *
 * A count of nought is worse than no count. It is the one number that says
 * something about the project rather than about the link — "nobody has starred
 * this" — and printing it is paying for a decoration with the opposite of what
 * it was meant to buy. So below one, the link is just the mark.
 *
 * `null` lands in the same branch for a different reason: the build could not
 * reach GitHub. See `stars()`.
 *
 * The count sits in the same pill as the mark rather than beside it, because
 * two separate shapes read as two links, and this is one.
 */
function GitHubStars({ count }: { count: number | null }) {
  const show = count !== null && count > 0;

  return (
    <a
      href="https://github.com/pixperk/codeshots"
      target="_blank"
      rel="noreferrer"
      aria-label={show ? `Codeshots on GitHub, ${count.toLocaleString("en-US")} stars` : "Codeshots on GitHub"}
      className={`group inline-flex items-center text-graphite transition-colors hover:text-chalk ${
        show ? "gap-2 rounded-full border border-rule-strong py-1 pr-3 pl-2.5" : ""
      }`}
    >
      <BrandMark name="github" className="size-[18px] shrink-0" />
      {show ? (
        <span className="inline-flex items-center gap-1">
          {/* A plain glyph, not a brand mark: the star means "stars", and
              drawing it keeps it in step with the text colour. */}
          <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="currentColor" aria-hidden focusable="false">
            <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5L2.6 9.3l6.5-.9z" />
          </svg>
          <span className="tabular-nums">{formatStars(count)}</span>
        </span>
      ) : null}
    </a>
  );
}

/**
 * The footer: what the thing is, where to go next, and who made it.
 *
 * It was a wordmark and one sentence on a single row — which is not a footer,
 * it is the bottom border of the page with a caption. A footer is the last
 * thing anyone reads and the only part of the page present on every route, so
 * it is where the two questions a reader still has get answered: is there more
 * of this, and who is behind it.
 *
 * Four columns, and the first is twice the width of the others, because the
 * claim about privacy is the one that carries weight and the link lists are
 * there to be scanned. Headings are the label style the rest of the product
 * uses, so the column tops read as labels rather than as competing titles.
 */
function Footer() {
  return (
    <footer className="mt-24 border-rule border-t">
      <div className="mx-auto w-full max-w-[1180px] px-5 py-14 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div>
            <Wordmark className="h-5 w-auto" tone="light" />
            <p className="mt-4 max-w-[42ch] text-support text-graphite leading-relaxed">
              Pictures of code, drawn as vector and typeset by the same engine your editor uses.
              Backgrounds are generated, not bundled. Fonts are open source.{" "}
              <span className="text-chalk">Your code never leaves your browser.</span>
            </p>
          </div>

          <FooterColumn title="Product">
            <FooterLink href="/studio">Studio</FooterLink>
            {/* The hub, not one of its leaves. This pointed at
                `/languages/typescript`, which is a fine page and the wrong
                one: every other language was reachable only by landing on
                TypeScript first and reading to the bottom. */}
            <FooterLink href="/languages">Languages</FooterLink>
            <FooterLink href="/about">About</FooterLink>
            <FooterLink href="/privacy">Privacy</FooterLink>
          </FooterColumn>

          <FooterColumn title="Popular">
            {["typescript", "python", "go", "rust"].map((lang) => (
              <FooterLink key={lang} href={`/languages/${lang}`} mark={<LanguageMark lang={lang} />}>
                {languageLabel(lang)}
              </FooterLink>
            ))}
          </FooterColumn>

          <FooterColumn title="Elsewhere">
            {/*
             * `rel="me"` is the one piece of markup that turns a link like
             * this into a verifiable claim of authorship rather than a
             * decoration, so both of these carry it.
             */}
            {/*
             * The site's own favicon, vendored rather than hotlinked for the
             * same reason the avatar is. It is a real mark — the one that
             * appears in the tab when you get there — so it belongs here more
             * than any stand-in glyph would, and it is a different mark from
             * the avatar below on purpose: that one stands for the person,
             * this one for the site.
             */}
            <FooterLink
              href="https://pixperk.tech"
              external
              rel="me noreferrer"
              mark={
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="/brand/pixperk-site.png"
                  alt=""
                  width={16}
                  height={16}
                  loading="lazy"
                  decoding="async"
                  className="size-4"
                />
              }
            >
              pixperk.tech
            </FooterLink>
            <FooterLink href="https://x.com/pixperk" external rel="me noreferrer" mark={<BrandMark name="x" />}>
              @pixperk
            </FooterLink>
            <FooterLink
              href="https://github.com/pixperk"
              external
              rel="me noreferrer"
              mark={<BrandMark name="github" />}
            >
              pixperk
            </FooterLink>
          </FooterColumn>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-rule border-t pt-6 text-support text-graphite">
          <a
            href="https://pixperk.tech"
            target="_blank"
            rel="me noreferrer"
            className="group inline-flex items-center gap-3 transition-colors hover:text-chalk"
          >
            {/*
             * Served from here, not hotlinked from pixperk.tech.
             *
             * A face loaded across origins is a request this page does not
             * control: it can be slow, it can be blocked by a tracker blocker
             * that cannot tell an avatar from a pixel, and it breaks for good
             * the day the other site reorganises its assets. Twenty kilobytes
             * is a cheap price for a footer that cannot be broken from
             * elsewhere.
             */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/pixperk.jpg"
              alt=""
              width={28}
              height={28}
              loading="lazy"
              decoding="async"
              className="size-7 shrink-0 rounded-full ring-1 ring-rule-strong transition-transform group-hover:-rotate-6"
            />
            {/*
             * Not "made with love".
             *
             * Every footer says that, which is how you can tell it is costing
             * nobody anything to say. This one states the one fact that makes
             * this product different from a screenshot tool — nothing here is
             * captured, it is drawn — and it is funnier for being true.
             */}
            <span>
              Drawn, never screenshotted{" "}
              <span className="text-chalk underline-offset-4 group-hover:underline">by @pixperk</span>
            </span>
          </a>

          {/*
           * The one ask on the page, and deliberately the quietest thing on
           * it: colophon size, no accent, no filled button. A free tool may
           * say once where its author is; saying it loudly is how a free tool
           * starts to feel like a trial.
           */}
          <a
            href="https://www.buymeacoffee.com/pixperk"
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-2 transition-colors hover:text-chalk"
          >
            <BrandMark name="buymeacoffee" className="size-4 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
            <span className="underline-offset-4 group-hover:underline">Buy me a coffee</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="label text-graphite">{title}</h2>
      <ul className="mt-3.5 flex list-none flex-col gap-2.5 p-0 text-support">{children}</ul>
    </div>
  );
}

function FooterLink({
  href,
  children,
  external,
  rel,
  mark,
}: {
  href: string;
  children: React.ReactNode;
  external?: boolean;
  rel?: string;
  /** The brand's or language's own mark, shown before the label. */
  mark?: React.ReactNode;
}) {
  // The mark is `shrink-0` and the underline is on the label alone: a rule
  // dragged under a logo looks like a mistake rather than a hover state.
  const className =
    "group inline-flex items-center gap-2 text-graphite transition-colors hover:text-chalk";
  const body = (
    <>
      {mark ? <span className="shrink-0 opacity-80 transition-opacity group-hover:opacity-100">{mark}</span> : null}
      <span className="underline-offset-4 group-hover:underline">{children}</span>
    </>
  );
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel={rel} className={className}>
          {body}
        </a>
      ) : (
        <Link href={href} className={className}>
          {body}
        </Link>
      )}
    </li>
  );
}

function Spec({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="label text-graphite-soft">{term}</dt>
      <dd className="text-chalk">{children}</dd>
    </>
  );
}

function EditorTile({ id, title, note }: { id: Parameters<typeof Showcase>[0]["id"]; title: string; note: string }) {
  return (
    /*
     * A fixed height for the picture, so the captions line up.
     *
     * Each of these is a real render of a different editor, and they are
     * genuinely different heights — JetBrains puts its path along the bottom,
     * Xcode carries a jump bar on top. Left to size themselves, the six
     * captions sat at six different heights and the row read as six unrelated
     * things rather than one comparison. The box is fixed and the render is
     * centred and scaled to fit inside it, which is what makes them
     * comparable: the only thing varying across the row is the editor.
     */
    <figure className="m-0 flex min-w-0 flex-col">
      <Showcase
        id={id}
        label={`${title}, as Codeshots draws it`}
        className="h-[clamp(190px,22vw,260px)] overflow-hidden rounded-xl border border-rule-light"
      />
      <figcaption className="mt-3">
        <h3 className="text-section font-semibold">{title}</h3>
        <p className="mt-1 text-support text-slate">{note}</p>
      </figcaption>
    </figure>
  );
}

function Tile({ id, title, body }: { id: Parameters<typeof Showcase>[0]["id"]; title: string; body: string }) {
  return (
    /*
     * Same fixed box as the editor tiles, for the same reason and one more.
     *
     * These renders are wildly different shapes — a laptop is nearly twice as
     * wide as it is tall, a stacked terminal is nearly square — so left to
     * size themselves one tile came out a third of the height of the other.
     * The captions then sat two hundred pixels apart and the pair read as two
     * unrelated things that happened to be next to each other, rather than as
     * two features of the same product.
     *
     * The box also fixes the scale. A wide render fitted into a tall box ends
     * up tiny while a square one fills it, which is why the laptop was
     * illegible beside a terminal drawn at full size.
     */
    <figure className="m-0 flex min-w-0 flex-col">
      <Showcase
        id={id}
        label={title}
        className="h-[clamp(220px,26vw,330px)] overflow-hidden rounded-xl border border-rule bg-ink p-3"
      />
      <figcaption className="mt-3">
        <h3 className="text-section font-semibold">{title}</h3>
        <p className="mt-1 text-support text-graphite">{body}</p>
      </figcaption>
    </figure>
  );
}

function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE.name,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any browser",
    url: SITE.url,
    description:
      "Format a code snippet with its own language's formatter, set it in a real editor window, and export a vector-sharp image or a live embed.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: [
      `${GRAMMARS} languages`,
      `${THEME_COUNT} editor themes plus custom themes`,
      `${FORMATTERS.length} real code formatters`,
      "Six editor styles",
      "Multi-pane side-by-side layouts",
      "Vector SVG export",
      "Runs entirely in the browser",
    ],
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
