import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";

/**
 * The 404, written out rather than left to the default.
 *
 * Next's built-in one is a bare line of text on a white page, which on a site
 * this dark reads as a crash rather than a missing page. That alone would be
 * worth replacing. The reason it had to be replaced is worse: with no
 * `not-found` of its own, the exported `404.html` inherited the root layout's
 * metadata wholesale — so every missing URL on the site served the homepage's
 * title *and* `<link rel="canonical" href="https://codeshots.app">`.
 *
 * A canonical tag is not a hint, it is a claim of identity: it told every
 * crawler that each of those 404s *was* the homepage. With 35 dead URLs
 * advertised in the sitemap at the same time, that is the homepage asserting
 * itself under three dozen addresses that return 404 — close to the worst
 * first impression a new site can give a crawler.
 *
 * `alternates: { canonical: null }` removes the inherited one rather than
 * replacing it, because a page that should not be indexed has no canonical
 * URL to give. Next adds `noindex` to 404s by itself.
 */
export const metadata: Metadata = {
  title: "Page not found",
  description: "That page does not exist.",
  alternates: { canonical: null },
  /*
   * Stated here as well, even though Next injects `noindex` into 404s.
   *
   * It injects that tag; it does not remove the root layout's
   * `index, follow`, so without this the page served two robots tags that
   * contradict each other. Crawlers resolve that in favour of the stricter
   * one, so the outcome was right by luck rather than by instruction — and a
   * page that gives a crawler two opposite orders is a page nobody can reason
   * about later.
   */
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Link href="/" aria-label="Codeshots home">
        <Wordmark className="h-5 w-auto" tone="light" />
      </Link>

      <p className="label mt-12 text-graphite">404</p>
      <h1 className="mt-3 font-display text-[clamp(1.8rem,5vw,2.6rem)] leading-tight tracking-[-0.03em]">
        That page does not exist
      </h1>
      <p className="mx-auto mt-3 max-w-[46ch] text-support text-graphite leading-relaxed">
        It may have been a language page that was never written, or a link that was mistyped. Nothing is lost —
        the studio is where everything happens.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/studio"
          className="rounded-full bg-chalk px-5 py-2 text-support font-medium text-void transition-opacity hover:opacity-90"
        >
          Open the studio
        </Link>
        <Link
          href="/"
          className="rounded-full border border-rule-strong px-5 py-2 text-support transition-colors hover:bg-ink"
        >
          Back home
        </Link>
      </div>
    </main>
  );
}
