import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/Wordmark";
import { LanguageExample } from "@/components/landing/LanguageExample";
import { toolNameFor } from "@/lib/format";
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
  const title = `${label} code snippet images`;
  const description = tool
    ? `Paste ${label}, run ${tool} over it, and export a vector-sharp image or a live embed. Free, no account, and your code never leaves the browser.`
    : `Paste ${label}, set it in a real editor window, and export a vector-sharp image or a live embed. Free, no account, and your code never leaves the browser.`;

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

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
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
          <h1 className="font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
            Turn {label} into an image <span className="marked">worth posting</span>.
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
