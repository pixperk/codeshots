import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { SITE } from "../layout";

/*
 * The page a careful developer looks for before pasting anything.
 *
 * It was a 404, which is the worst possible answer: somebody weighing whether
 * to paste proprietary code into a tool went looking for the policy and found
 * out the site did not have one. The analytics show people trying — `/privacy`
 * was requested by visitors, not only by crawlers.
 *
 * It is also, unusually, a selling point rather than a disclaimer. Almost
 * everything a privacy policy normally has to admit does not apply here,
 * because there is no server to send anything to. So this says exactly what
 * happens, including the parts that are less flattering — one cookie, and a
 * row in an analytics table — because a policy that omits the awkward bits is
 * worth nothing and is the kind of thing people check.
 */

export const metadata: Metadata = {
  title: "Privacy: your code never leaves the tab",
  description:
    "Codeshots runs entirely in your browser. Your code and your images are never uploaded, there is no account, and the only cookie is a single character that tells a new visit from a returning one.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy: your code never leaves the tab — Codeshots",
    description: "No uploads, no account, and one cookie whose value is the character 1.",
    url: `${SITE.url}/privacy`,
  },
};

export default function Privacy() {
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
        <h1 className="max-w-[18ch] font-display text-[clamp(2.3rem,5.6vw,3.6rem)] leading-[0.96] tracking-[-0.034em]">
          Your code never <span className="marked">leaves the tab</span>.
        </h1>
        <p className="mt-6 max-w-[62ch] text-body text-graphite">
          Not as a promise about what is done with it after it arrives. It does not arrive. Codeshots is a static
          site: the formatter, the syntax highlighter and the renderer are all code running in your browser, and
          there is no endpoint for a snippet to be posted to.
        </p>
      </section>

      <hr className="border-rule" />

      <Section title="What never leaves your browser">
        <P>
          <B>The code you paste.</B> It is formatted, highlighted and drawn in the tab. Nothing is sent anywhere,
          and closing the tab is the end of it unless you saved something yourself.
        </P>
        <P>
          <B>Images you paste, drop or choose.</B> A screenshot is read into memory and drawn into the picture the
          same way. The same is true of a background image you upload.
        </P>
        <P>
          <B>Your drafts and your custom themes.</B> The draft is kept in your browser&rsquo;s own database so that
          closing the tab does not lose your work, and themes you build are kept in local storage. Both are on your
          machine. Clearing site data removes them, and nothing anywhere else changes.
        </P>
        <P>
          <B>Share links.</B> A link carries the whole composition compressed into the part of the URL after the{" "}
          <Code>#</Code>. Browsers never send that part to a server, which is why a shared snippet is readable by
          whoever you send the link to and by nobody else, including us. It is also why a composition containing an
          image cannot be shared this way: it would not fit.
        </P>
      </Section>

      <Section title="What is collected">
        <P>
          Two things, both about traffic rather than about people, and neither able to identify you.
        </P>
        <P>
          <B>Page views,</B> through Cloudflare Web Analytics. It is cookieless by design and Cloudflare does not
          track visitors across sites with it.
        </P>
        <P>
          <B>New against returning,</B> which Cloudflare&rsquo;s own analytics structurally cannot answer because it
          keeps no identifier at all. So one request is made to <Code>/px</Code> when a page loads, and it records
          five things: whether this browser has been here before, the country the request came from, which page was
          loaded, a shortened version of the browser&rsquo;s user agent, and whether the request looked like a
          crawler. No identifier is stored with any of it, and two visitors from the same country on the same
          browser are indistinguishable in it.
        </P>
      </Section>

      <Section title="The one cookie">
        <P>
          <Code>cs_seen</Code>, whose value is the single character <Code>1</Code>. It is first-party,{" "}
          <Code>HttpOnly</Code> so no script can read it, <Code>Secure</Code>, <Code>SameSite=Lax</Code> so it is not
          sent from other sites, and it lasts a year.
        </P>
        <P>
          It exists so that the second time you come back, the counter can say &ldquo;returning&rdquo; instead of
          &ldquo;new&rdquo;. It is not an identifier: it is the same single character in everybody&rsquo;s browser,
          it is never read by anything on the page, and it cannot be joined to anything. Refusing or deleting it
          changes nothing except that a later visit is counted as a new one.
        </P>
      </Section>

      <Section title="What there is none of">
        <P>
          No account, so no email address, no password and no profile. No payment, so no card details. No
          advertising, no advertising networks, and nothing sold or shared with anyone. No third-party scripts
          beyond Cloudflare&rsquo;s analytics. No session recording, no heatmaps, no fingerprinting.
        </P>
      </Section>

      <Section title="Checking any of this">
        <P>
          You do not have to take it on trust. Open your browser&rsquo;s network tab and use the studio: the only
          request that leaves is the one to <Code>/px</Code>, and the code you pasted is not in it. The whole thing
          is also open source under the Apache License 2.0, so the formatter dispatch, the renderer and the counter
          are all readable.
        </P>
        <P>
          <a
            href="https://github.com/pixperk/codeshots"
            className="text-chalk underline underline-offset-4 hover:text-mark"
            rel="noreferrer"
          >
            github.com/pixperk/codeshots
          </a>
        </P>
      </Section>

      <section className="border-rule border-t py-10">
        <p className="max-w-[62ch] text-support text-graphite">
          If something here is unclear or looks wrong, open an issue on the repository. This page describes the site
          as it is built today; it changes when the site does, and the git history is the record of that.
        </p>
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-rule border-b py-12 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:gap-14">
      <h2 className="font-display text-[1.5rem] leading-tight tracking-[-0.02em]">{title}</h2>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="max-w-[62ch] text-body text-graphite">{children}</p>;
}

function B({ children }: { children: React.ReactNode }) {
  return <strong className="font-medium text-chalk">{children}</strong>;
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-ink px-1.5 py-0.5 font-mono text-[0.9em] text-chalk">{children}</code>;
}
