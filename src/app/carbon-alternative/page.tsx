import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { TOOL_NAMES } from "@/lib/format";
import { SITE } from "../layout";

/*
 * A comparison page, written to be fair enough to be believed.
 *
 * "Carbon alternative" is a real search with real intent: somebody typing it
 * has already decided to look elsewhere and is choosing where to go. The pages
 * that currently win it are thin.
 *
 * The rule followed here: every claim about Carbon is checkable in under a
 * minute by the person reading, and the section on where Carbon is better is
 * written first and left longer than it needs to be. A comparison page that
 * only flatters the thing it is selling reads as marketing and is discounted
 * as marketing; the one credible move is to be straight about the cases where
 * the answer is the other tool. Carbon's ecosystem genuinely has no answer
 * here, and saying so costs nothing and buys the rest of the page.
 *
 * Nothing on this page is a claim about Carbon's quality. Carbon is good, it
 * has been good for years, and this exists because it does one thing
 * differently rather than because it does anything badly.
 */

const FORMATTERS = [...new Set(Object.values(TOOL_NAMES))];

export const metadata: Metadata = {
  title: "Carbon alternative: a code screenshot tool that formats first",
  description: `Looking for an alternative to carbon.now.sh? Codeshots runs ${FORMATTERS.length} real formatters over your code before drawing it, takes screenshots as well as code, and needs no account. Free, open source, and runs entirely in your browser.`,
  alternates: { canonical: "/carbon-alternative" },
  openGraph: {
    title: "Carbon alternative: a code screenshot tool that formats first — Codeshots",
    description: "Real formatters, six editor styles, screenshots too, and no account. Free and open source.",
    url: `${SITE.url}/carbon-alternative`,
  },
};

/** Rows anybody can check in a minute, which is the only kind worth printing. */
const ROWS: Array<{ what: string; carbon: string; here: string }> = [
  { what: "Formats the code first", carbon: "No, it colours what you paste", here: `Yes, ${FORMATTERS.length} real formatters` },
  { what: "Syntax highlighting", carbon: "Its own themes", here: "Shiki, the engine inside VS Code" },
  { what: "Editor chrome", carbon: "A window frame", here: "Six editors, drawn from their real interfaces" },
  { what: "Device shells", carbon: "None", here: "A laptop, three displays, two handsets" },
  { what: "Screenshots and images", carbon: "Code only", here: "Any pasted or dropped image" },
  { what: "Saving a snippet", carbon: "Needs an account", here: "The link carries it; no account" },
  { what: "Export", carbon: "PNG and SVG", here: "PNG, WebP, JPEG, SVG, and an embed" },
  { what: "Editor plugins and CLI", carbon: "Many, and a CLI", here: "None" },
  { what: "Licence", carbon: "Open source", here: "Open source, Apache 2.0" },
];

export default function CarbonAlternative() {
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

      <section className="pt-8 pb-12 lg:pt-14">
        <h1 className="max-w-[20ch] font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
          A Carbon alternative that <span className="marked">formats first</span>.
        </h1>
        <p className="mt-6 max-w-[62ch] text-body text-graphite">
          Carbon is the tool that made pictures of code a thing people post, and it is still good at it. This is not
          a page about Carbon being bad. It is a page about one difference: every tool in this category starts by
          colouring your code, and Codeshots starts a step earlier by running it through the formatter that
          language&rsquo;s own community uses.
        </p>
        <p className="mt-5 max-w-[62ch] text-body text-graphite">
          A picture of badly indented code is a picture of badly indented code, however nicely it is coloured.
        </p>
        <div className="mt-8">
          <Link
            href="/studio"
            className="inline-block rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
          >
            Try it, no account
          </Link>
        </div>
      </section>

      <hr className="border-rule" />

      <section className="py-14">
        <h2 className="font-display text-title">Side by side</h2>
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-rule border-b">
                <th scope="col" className="label pb-3 pr-6 font-normal text-graphite-soft">
                  &nbsp;
                </th>
                <th scope="col" className="label pb-3 pr-6 font-normal text-graphite-soft">
                  Carbon
                </th>
                <th scope="col" className="label pb-3 font-normal text-graphite-soft">
                  Codeshots
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.what} className="border-rule border-b align-top">
                  <th scope="row" className="py-4 pr-6 text-support font-normal text-chalk">
                    {row.what}
                  </th>
                  <td className="py-4 pr-6 text-support text-graphite">{row.carbon}</td>
                  <td className="py-4 text-support text-chalk">{row.here}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-6 max-w-[62ch] text-support text-graphite">
          Every row is something you can check yourself in a minute, which is the only kind worth printing. If one
          of them is out of date or wrong, open an issue and it gets fixed: a comparison table that nobody corrects
          is a comparison table nobody should trust.
        </p>
      </section>

      <hr className="border-rule" />

      <section className="grid gap-10 py-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">When Carbon is the better choice</h2>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">You want it in your editor or your terminal.</strong> Carbon
            has plugins for VS Code, IntelliJ, Vim, Emacs, Sublime Text and Xcode, a CLI, a Slack command and a
            Telegram bot, built up over years by a lot of people. Codeshots has none of that. If your workflow is
            &ldquo;select these lines, hit a key, get an image&rdquo;, Carbon already does it and this does not.
          </p>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">You want the Carbon look.</strong> It is genuinely
            recognisable, and a picture that reads as &ldquo;a Carbon image&rdquo; is sometimes exactly the point.
          </p>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">You want the simplest possible thing.</strong> Carbon is a
            box you paste into and a download button. Codeshots has more controls, and more controls is not always
            better.
          </p>
        </div>

        <div>
          <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">When this one is</h2>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">The code is not already formatted.</strong> {FORMATTERS.length}{" "}
            real formatters, compiled to WebAssembly and run in the tab: {FORMATTERS.join(", ")}. The actual tools,
            not a reindenting heuristic, so the output is what they would produce on the same file in your
            repository.
          </p>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">You want it to look like a real editor.</strong> Six of them,
            each checked against its own interface: Xcode has a jump bar and no tab strip, Neovim counts lines from
            the cursor and fills the rest of the buffer with tildes.
          </p>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">It is not code.</strong> Paste or drop any screenshot and it
            gets the same canvases, shadows, device shells and lean, plus crop, stretch and markup.
          </p>
          <p className="mt-5 text-body text-graphite">
            <strong className="font-medium text-chalk">You would rather not sign in.</strong> There is no account
            here, because a share link carries the whole composition inside itself. Nothing is uploaded, and the{" "}
            <Link href="/privacy" className="text-chalk underline underline-offset-4 hover:text-mark">
              privacy page
            </Link>{" "}
            says exactly what that means.
          </p>
        </div>
      </section>

      <hr className="border-rule" />

      <section className="flex flex-wrap items-center justify-between gap-6 py-14">
        <div>
          <h2 className="font-display text-title">Paste something and see</h2>
          <p className="mt-4 max-w-[52ch] text-body text-graphite">
            It takes about ten seconds and there is nothing to sign up for. If it is not better for what you are
            doing, Carbon is still there.
          </p>
        </div>
        <Link
          href="/studio"
          className="inline-block rounded-full bg-chalk px-6 py-3.5 text-[0.9375rem] font-medium text-void transition-opacity hover:opacity-85"
        >
          Open the studio
        </Link>
      </section>
    </div>
  );
}
