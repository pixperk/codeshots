import Link from "next/link";
import { Deck } from "./Deck";

/**
 * The opening.
 *
 * Built after looking at how Linear, Clerk and Resend open their pages, and
 * taking one thing from each:
 *
 *   - Linear and Clerk both put the copy at the top and let the product shot
 *     run off the bottom of the viewport. That is not a decorative choice: it
 *     is what stops a hero having a dead half. The version this replaces laid
 *     the copy and the shot side by side and finished two thirds of the way
 *     down the screen, which left four hundred pixels of black under a
 *     finished-looking composition — the page read as broken rather than as
 *     continuing.
 *
 *   - Clerk layers copies behind the sharp one. For a product whose whole
 *     output is pictures, a pile says what a single shot cannot: there are a
 *     lot of these and they all look good. Five real exports, fanned — a
 *     different language, theme, editor and canvas in each.
 *
 *   - Resend lights its subject instead of framing it. Its object sits in the
 *     same black as the page with no container and no seam, and a single
 *     diffuse source gives the frame tonal variation. Flat black with one
 *     bright rectangle on it is the tell that nobody lit the scene.
 *
 * What is deliberately not here is a marked word in the headline. None of the
 * three references decorate their headline, and this page already spends its
 * one accent on the reading rule at the top of the window.
 */
export function Hero({ languages, formatters }: { languages: number; formatters: number }) {
  return (
    // `overflow-x: clip` so the full-width shot inside cannot put a
    // horizontal scrollbar on the page, and `clip` rather than `hidden` so it
    // does not trap the sticky reading rule that runs above it.
    <section className="relative [overflow-x:clip]">
      {/* Tighter than it was. Every point the copy takes is a point of the
          shot that falls below the fold, and the shot is the argument. */}
      <div className="relative mx-auto w-full max-w-[1180px] px-5 pt-20 sm:px-8 lg:pt-28">
        <h1 className="max-w-[18ch] font-display text-[clamp(2.4rem,5vw,3.6rem)] leading-[1] tracking-[-0.035em] text-balance">
          Paste a snippet. Get one worth posting.
        </h1>

        <p className="mt-4 max-w-[64ch] text-[1.0625rem] leading-[1.55] text-graphite">
          Codeshots runs your code through the formatter its own community uses, colours it with the engine
          inside VS Code, and draws a real editor around it. What comes out is a vector.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link
            href="/studio"
            className="rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
          >
            Open the studio
          </Link>
          <span className="text-support text-graphite">Free. No account.</span>
        </div>

        {/* On its own line. Beside the button these three things read as one
            crowded row of equals; the spacing is what says the button is the
            thing to do and this is the small print under it. */}
        {/*
         * The second half of the product, above the fold.
         *
         * It was mentioned once, most of a page down, and nobody scrolling
         * past the hero found out it existed. Somebody with a screenshot and
         * no code has no reason to read further than this paragraph, so this
         * is where they have to be told.
         *
         * Under the button rather than beside it: the hero has one headline
         * claim, and a second claim at equal weight means neither lands.
         */}
        <p className="mt-5 max-w-[52ch] text-[0.9375rem] leading-relaxed text-graphite">
          Got a screenshot rather than code?{" "}
          <Link href="/studio" className="text-chalk underline-offset-4 hover:underline">
            Paste that instead.
          </Link>{" "}
          Every background, shadow, frame and device here works on any picture.
        </p>

        <p className="mt-5 text-support text-graphite-soft">
          {languages} languages · {formatters} formatters · 6 editors · screenshots · PNG and SVG
        </p>
      </div>

      {/* The pile. Its bottom edge is the section's bottom edge, so the
          viewport is what crops it and the page reads as continuing past the
          fold rather than stopping at it. */}
      <div className="relative mt-8 w-full px-4 sm:px-8 lg:mt-10 lg:px-14">
        <div className="hero-glow" aria-hidden />
        <Deck />
      </div>
    </section>
  );
}
