import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/Wordmark";
import { LanguageExample } from "@/components/landing/LanguageExample";
import { toolNameFor } from "@/lib/format";
import { LANGUAGE_NOTES } from "@/lib/language-notes";
import { languageLabel } from "@/lib/languages";
import { SAMPLES, SAMPLE_LANGUAGES } from "@/lib/samples";
import { THEMES } from "@/lib/themes";
import { SITE } from "../../layout";

/*
 * The listed languages are the only pages that exist.
 *
 * There is no `dynamicParams = false` here: Cache Components rejects that
 * config, and a static export already implies it — a build with nobody at
 * home cannot render a page for a language nobody listed, so an unlisted one
 * is simply a 404.
 */
export function generateStaticParams() {
  return SAMPLE_LANGUAGES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: PageProps<"/languages/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!SAMPLES[lang]) return {};

  const label = languageLabel(lang);
  const tool = toolNameFor(lang);

  /*
   * Named for the thing people type into a search box.
   *
   * It was "{Language} code snippet images", which describes the product
   * accurately and matches nothing anybody searches for. The pages that win
   * these searches are called "{Language} code screenshot generator", and that
   * is also a fair description of what this is, so there is no trade here
   * between being findable and being honest.
   *
   * The formatter is in the title where there is one, because "formatted with
   * gofmt" is the part no competitor can write, and because somebody looking
   * for exactly that is the visitor most likely to stay.
   */
  const title = tool
    ? `${label} code screenshot generator, formatted with ${tool}`
    : `${label} code screenshot generator`;

  const description = tool
    ? `Make a ${label} code screenshot in your browser. Codeshots runs ${tool} over your ${label} first, colours it with VS Code's own engine, and exports a vector-sharp PNG or SVG. Free, no account, and your code never leaves the tab.`
    : `Make a ${label} code screenshot in your browser. Codeshots sets your ${label} in a real editor window, colours it with VS Code's own engine, and exports a vector-sharp PNG or SVG. Free, no account, and your code never leaves the tab.`;

  return {
    title,
    description,
    alternates: { canonical: `/languages/${lang}` },
    openGraph: { title: `${title} — Codeshots`, description, url: `${SITE.url}/languages/${lang}` },
  };
}

export default async function LanguagePage({ params }: PageProps<"/languages/[lang]">) {
  const { lang } = await params;
  const sample = SAMPLES[lang];
  if (!sample) notFound();

  const label = languageLabel(lang);
  const tool = toolNameFor(lang);
  const note = LANGUAGE_NOTES[lang];

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
      <JsonLd lang={lang} label={label} tool={tool} />
      <header className="flex items-center justify-between py-5">
        <Link href="/" aria-label="Codeshots home">
          <Wordmark className="h-5 w-auto" tone="light" />
        </Link>
        <Link href="/studio" className="text-support text-graphite underline-offset-4 hover:text-chalk hover:underline">
          Studio
        </Link>
      </header>

      <section className="grid gap-10 pt-8 pb-16 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-14 lg:pt-14">
        <div className="flex min-w-0 flex-col justify-center">
          {/*
           * The heading says what the page is, in the words it would be
           * looked for in. "Turn Go into an image worth posting" has more
           * personality and tells a search engine nothing, and the two can be
           * had together: the phrase is in the sentence and the sentence still
           * sounds like us.
           */}
          <h1 className="font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
            {label} code screenshots, <span className="marked">{tool ? "formatted first" : "worth posting"}</span>.
          </h1>

          <p className="mt-6 max-w-[40ch] text-[1.0625rem] leading-[1.55] text-graphite">
            {tool ? (
              <>
                Paste it, press Format, and Codeshots reprints your {label} with {tool} — the real tool, compiled to
                WebAssembly and run here in your browser. Then it sets the result in an editor window and exports a
                vector.
              </>
            ) : (
              <>
                Paste it and Codeshots sets your {label} in a real editor window, coloured by VS Code&rsquo;s own
                engine, and exports a vector that stays sharp at any size. No formatter parses {label}, so the code
                is left exactly as you pasted it.
              </>
            )}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={`/studio?lang=${lang}`}
              className="rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
            >
              Open the studio
            </Link>
          </div>

          <dl className="mt-10 grid max-w-sm grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-rule border-t pt-5 text-support">
            <dt className="label text-graphite-soft">Grammar</dt>
            <dd className="text-chalk">Shiki, the engine inside VS Code</dd>
            <dt className="label text-graphite-soft">Formatter</dt>
            <dd className="text-chalk">{tool ?? "None parses this, so nothing is rewritten"}</dd>
            <dt className="label text-graphite-soft">Themes</dt>
            <dd className="text-chalk">{THEMES.length} curated, 65 in total, plus your own</dd>
            <dt className="label text-graphite-soft">Export</dt>
            <dd className="text-chalk">PNG, WebP, JPEG, and true SVG</dd>
          </dl>
        </div>

        <LanguageExample lang={lang} file={sample.file} code={sample.code} />
      </section>

      <hr className="border-rule" />

      {/*
       * The part of the page that is actually about this language.
       *
       * Everything above it is the product, dressed in a language's name, and
       * that is all these pages used to be: a heading, a sentence and a
       * picture, which is thin enough that a search engine has nothing to rank
       * and a reader has nothing to learn. What follows is specific to the
       * language in the URL — which formatter runs and how it behaves, or the
       * particular reason none does — and it is written per language rather
       * than generated from a template, because a template with the name
       * swapped in is recognisable as one from the second page you read.
       */}
      <section className="grid gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          <h2 className="font-display text-title">
            {tool ? `What ${tool} does to your ${label}` : `${label}, exactly as you wrote it`}
          </h2>
          <p className="mt-5 max-w-[62ch] text-body text-graphite">{note}</p>
          <p className="mt-5 max-w-[62ch] text-body text-graphite">
            Nothing is uploaded at any point. The formatter, the highlighter and the renderer all run in this tab,
            which is why there is no account and no limit: there is no server to put one on.
          </p>
        </div>

        <div>
          <h2 className="font-display text-title">Making one</h2>
          <ol className="mt-5 flex list-none flex-col gap-4 p-0 text-body text-graphite">
            <li>
              <strong className="text-chalk">Paste your {label}.</strong> The language is detected from the code
              itself, so there is nothing to pick from a menu first.
            </li>
            <li>
              <strong className="text-chalk">{tool ? `Press Format.` : `Choose a look.`}</strong>{" "}
              {tool
                ? `${tool} reprints it, then pick a theme, an editor and a canvas.`
                : `Sixty-five editor themes, six editor styles, and a canvas generated in the browser.`}
            </li>
            <li>
              <strong className="text-chalk">Export it.</strong> PNG, WebP or JPEG at up to six times size, or a
              true SVG whose text is still selectable and still searchable.
            </li>
          </ol>
        </div>
      </section>

      <hr className="border-rule" />

      <section className="py-14">
        <h2 className="font-display text-title">Other languages</h2>
        <ul className="mt-6 flex flex-wrap gap-2">
          {SAMPLE_LANGUAGES.filter((id) => id !== lang).map((id) => (
            <li key={id}>
              <Link
                href={`/languages/${id}`}
                className="inline-block rounded-full border border-rule-strong px-4 py-1.5 text-support text-chalk transition-colors hover:bg-ink"
              >
                {languageLabel(id)}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[60ch] text-support text-graphite">
          These are the languages with a worked example. The studio itself highlights 242 and will take anything
          Shiki knows about.
        </p>
      </section>
    </div>
  );
}

/**
 * What this page is, for a machine.
 *
 * Two things, and only two. The breadcrumb is the one that still earns a
 * visible result: Google draws the trail under the link rather than the bare
 * URL, which is the difference between a result that looks like a page of a
 * site and one that looks like a stray file. The application record says what
 * the thing is, costs and runs on, which is the same claim the page makes in
 * words.
 *
 * Deliberately not a FAQ block. Those stopped producing rich results for
 * ordinary sites in 2023, and marking up questions nobody asked, purely in
 * hope of a snippet, is the kind of thing that works until it is penalised.
 */
function JsonLd({ lang, label, tool }: { lang: string; label: string; tool?: string }) {
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Codeshots", item: SITE.url },
        { "@type": "ListItem", position: 2, name: "Languages", item: `${SITE.url}/languages/${lang}` },
        { "@type": "ListItem", position: 3, name: label },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: `${label} code screenshot generator`,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Any browser",
      url: `${SITE.url}/languages/${lang}`,
      description: tool
        ? `Format ${label} with ${tool} and export it as a vector-sharp code screenshot, entirely in the browser.`
        : `Set ${label} in a real editor window and export it as a vector-sharp code screenshot, entirely in the browser.`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
  ];

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
