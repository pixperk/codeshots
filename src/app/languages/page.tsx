import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { TOOL_NAMES, toolNameFor } from "@/lib/format";
import { LANGUAGE_NOTES } from "@/lib/language-notes";
import { languageLabel } from "@/lib/languages";
import { SAMPLE_LANGUAGES } from "@/lib/samples";
import { SITE } from "../layout";

/*
 * The hub the leaf pages never had.
 *
 * `/languages/go` existed and `/languages` was a 404, which is three separate
 * problems wearing one hat. A crawler that finds a leaf tries its parent, and
 * got nothing. Somebody who reads "languages" in a URL tries the same, and got
 * the same. And the twenty-four leaves had no page linking to all of them, so
 * each one was reachable only from whichever other leaf happened to list it.
 *
 * It is also the only page on the site aimed at the plain head term rather
 * than at a language, which is the search the leaves cannot compete for.
 */

const FORMATTERS = [...new Set(Object.values(TOOL_NAMES))];

export const metadata: Metadata = {
  title: `Code screenshot generator for ${SAMPLE_LANGUAGES.length} languages`,
  description: `Make a code screenshot in your browser, in any of ${SAMPLE_LANGUAGES.length} languages. Codeshots runs each language's real formatter first, colours the result with VS Code's own engine, and exports a vector-sharp PNG or SVG. Free, no account, nothing uploaded.`,
  alternates: { canonical: "/languages" },
  openGraph: {
    title: `Code screenshot generator for ${SAMPLE_LANGUAGES.length} languages — Codeshots`,
    description: `One page per language, each with the formatter that runs on it. Free, in the browser, nothing uploaded.`,
    url: `${SITE.url}/languages`,
  },
};

export default function LanguagesIndex() {
  const formatted = SAMPLE_LANGUAGES.filter((id) => toolNameFor(id));

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `Code screenshot generator for ${SAMPLE_LANGUAGES.length} languages`,
            url: `${SITE.url}/languages`,
            hasPart: SAMPLE_LANGUAGES.map((id) => ({
              "@type": "WebPage",
              name: `${languageLabel(id)} code screenshot generator`,
              url: `${SITE.url}/languages/${id}`,
            })),
          }),
        }}
      />

      <header className="flex items-center justify-between py-5">
        <Link href="/" aria-label="Codeshots home">
          <Wordmark className="h-5 w-auto" tone="light" />
        </Link>
        <Link href="/studio" className="text-support text-graphite underline-offset-4 hover:text-chalk hover:underline">
          Studio
        </Link>
      </header>

      <section className="pt-8 pb-14 lg:pt-14">
        <h1 className="max-w-[20ch] font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
          A code screenshot generator <span className="marked">per language</span>.
        </h1>
        <p className="mt-6 max-w-[62ch] text-body text-graphite">
          Codeshots turns a snippet into a picture worth posting. What makes it different from the rest is what
          happens before the picture: {formatted.length} of these {SAMPLE_LANGUAGES.length} languages are reprinted
          by their own real formatter first, compiled to WebAssembly and run in your browser rather than
          approximated by a reindenting heuristic.
        </p>
        <p className="mt-5 max-w-[62ch] text-body text-graphite">
          Nothing is uploaded. The formatter, the highlighter and the renderer all run in the tab, which is why
          there is no account and no limit. The export is SVG from the first pixel, so the words in it stay real
          text.
        </p>
        <div className="mt-8">
          <Link
            href="/studio"
            className="inline-block rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
          >
            Open the studio
          </Link>
        </div>
      </section>

      <hr className="border-rule" />

      {/*
       * One row per language, each naming its own formatter.
       *
       * The anchor text is the language and the row says what runs on it,
       * which is both the useful thing to read and the honest version of what
       * a crawler wants here: a link whose words describe the page it leads
       * to, next to a sentence that is true.
       */}
      <section className="py-14">
        <h2 className="font-display text-title">Every language with a page</h2>
        <ul className="mt-8 grid list-none grid-cols-1 gap-x-10 gap-y-0 p-0 sm:grid-cols-2">
          {SAMPLE_LANGUAGES.map((id) => {
            const tool = toolNameFor(id);
            return (
              <li key={id} className="border-rule border-b">
                <Link
                  href={`/languages/${id}`}
                  className="group flex items-baseline justify-between gap-6 py-4 transition-colors hover:text-chalk"
                >
                  <span className="text-[1.0625rem] text-chalk underline-offset-4 group-hover:underline">
                    {languageLabel(id)} code screenshots
                  </span>
                  <span className="shrink-0 text-support text-graphite">{tool ?? "highlight only"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-8 max-w-[62ch] text-support text-graphite">
          A language marked <em>highlight only</em> has no formatter that can run in a browser, so its code is set
          exactly as you pasted it rather than rewritten by guesswork. The studio itself highlights 242 languages
          and will take anything Shiki knows about, with or without a page here.
        </p>
      </section>

      <hr className="border-rule" />

      <section className="py-14">
        <h2 className="font-display text-title">The formatters</h2>
        <p className="mt-5 max-w-[62ch] text-body text-graphite">
          {FORMATTERS.length} of them, each the real tool rather than a reimplementation of its style:{" "}
          {FORMATTERS.join(", ")}. They run in the tab, so formatting a snippet here produces the same output as
          running the same tool on the same file in your own repository.
        </p>
        <p className="mt-5 max-w-[62ch] text-body text-graphite">
          {LANGUAGE_NOTES.go}
        </p>
      </section>
    </div>
  );
}
