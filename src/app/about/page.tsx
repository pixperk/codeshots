import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { Wordmark } from "@/components/Wordmark";
import { TOOL_NAMES } from "@/lib/format";
import { SAMPLE_LANGUAGES } from "@/lib/samples";
import { SITE } from "../layout";

/*
 * Who made this and why, for the people who check before they trust a tool.
 *
 * Also a 404 until now, and also requested by real visitors. It is a short
 * page on purpose: the product's own pages already explain what it does, and
 * an about page that restates them is a page nobody finishes.
 */

const FORMATTERS = [...new Set(Object.values(TOOL_NAMES))];

export const metadata: Metadata = {
  title: "About Codeshots",
  description: `A free, open-source code screenshot tool that runs entirely in your browser. ${FORMATTERS.length} real formatters, VS Code's own highlighting, and a vector export. No account, nothing uploaded.`,
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Codeshots",
    description: "Free, open source, and running entirely in your browser.",
    url: `${SITE.url}/about`,
  },
};

export default function About() {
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

      <section className="grid gap-10 pt-8 pb-14 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-16 lg:pt-14">
        <div>
          <h1 className="max-w-[16ch] font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
            Pictures of code, <span className="marked">made properly</span>.
          </h1>
          <p className="mt-6 max-w-[52ch] text-body text-graphite">
            Every tool that makes an image of a snippet starts by colouring it. Codeshots starts a step earlier, by
            running the code through the formatter that language&rsquo;s own community uses, because a picture of
            badly indented code is a picture of badly indented code however nicely it is coloured.
          </p>
          <div className="mt-8">
            <Link
              href="/studio"
              className="inline-block rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
            >
              Open the studio
            </Link>
          </div>
        </div>

        <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-3 self-center border-rule border-t pt-6 text-support">
          <dt className="label text-graphite-soft">Formatters</dt>
          <dd className="text-chalk">{FORMATTERS.length}, each the real tool</dd>
          <dt className="label text-graphite-soft">Languages</dt>
          <dd className="text-chalk">242 highlighted, {SAMPLE_LANGUAGES.length} with a page</dd>
          <dt className="label text-graphite-soft">Runs</dt>
          <dd className="text-chalk">Entirely in your browser</dd>
          <dt className="label text-graphite-soft">Costs</dt>
          <dd className="text-chalk">Nothing, and there is no account</dd>
          <dt className="label text-graphite-soft">Licence</dt>
          <dd className="text-chalk">Apache 2.0, source on GitHub</dd>
        </dl>
      </section>

      <hr className="border-rule" />

      <section className="grid gap-10 py-14 lg:grid-cols-3 lg:gap-14">
        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">It formats first</h2>
          <p className="mt-4 text-body text-graphite">
            {FORMATTERS.length} real formatters, compiled to WebAssembly and run in the tab: {FORMATTERS.join(", ")}.
            Not a reindenting heuristic. A language with no formatter that can parse it is marked{" "}
            <em>highlight only</em> and left exactly as pasted, because reformatting by guesswork puts something
            wrong in front of an audience.
          </p>
        </div>
        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">It exports a vector</h2>
          <p className="mt-4 text-body text-graphite">
            The picture is SVG from the first pixel, so there is no screenshot step anywhere in it. It stays sharp
            at any size, opens in Figma as editable type, and the preview you are looking at is the file you
            download. The embed is the same picture with the code still selectable.
          </p>
        </div>
        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">It stays in your browser</h2>
          <p className="mt-4 text-body text-graphite">
            There is no server to send a snippet to. No account, no limit, nothing uploaded, and one cookie whose
            value is the character 1. The{" "}
            <Link href="/privacy" className="text-chalk underline underline-offset-4 hover:text-mark">
              privacy page
            </Link>{" "}
            says exactly what that means, including the parts that are less flattering.
          </p>
        </div>
      </section>

      <hr className="border-rule" />

      <section className="flex flex-wrap items-center justify-between gap-6 py-12">
        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">Made by Yashaswi Mishra</h2>
          <p className="mt-3 max-w-[48ch] text-body text-graphite">
            Built in the open. Issues and pull requests are welcome, and the things that help most are listed in the
            contributing guide.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-support">
          <a
            href="https://github.com/pixperk/codeshots"
            rel="noreferrer"
            className="group inline-flex items-center gap-2 text-graphite transition-colors hover:text-chalk"
          >
            <BrandMark name="github" className="size-4 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
            <span className="underline-offset-4 group-hover:underline">GitHub</span>
          </a>
          <a
            href="https://x.com/pixperk"
            rel="noreferrer"
            className="group inline-flex items-center gap-2 text-graphite transition-colors hover:text-chalk"
          >
            <BrandMark name="x" className="size-4 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
            <span className="underline-offset-4 group-hover:underline">@pixperk</span>
          </a>
          <a
            href="https://pixperk.tech"
            rel="noreferrer"
            className="text-graphite underline-offset-4 transition-colors hover:text-chalk hover:underline"
          >
            pixperk.tech
          </a>
        </div>
      </section>
    </div>
  );
}
