/**
 * Counting visits, without counting people.
 *
 * Two parts, because one tool does not do both jobs.
 *
 * Cloudflare Web Analytics is the first: page views, visits, paths,
 * referrers, countries, Core Web Vitals, with a real dashboard. It sets no
 * cookie and keeps no identifier — Cloudflare's own documentation is explicit
 * that it "does not track individual end users across our customers' Internet
 * properties" — which is exactly why it cannot tell a returning visitor from a
 * new one. That is not a setting that was left off; the information required
 * to answer it is deliberately never collected.
 *
 * So the second part answers that one question and nothing else, in the
 * narrowest way it can be answered: `/px` reads a first-party flag and reports
 * "new" or "returning". The flag is the single character `1`. It is not an
 * identifier, it cannot be joined to anything, and it says nothing about who
 * you are — only that this browser has been here before. See `worker.ts`.
 *
 * Both are omitted entirely from a build with no token, so a local `next dev`
 * and a fork of this repository send nothing anywhere.
 */
const TOKEN = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;

export function Analytics() {
  if (!TOKEN) return null;
  return (
    <>
      <script
        defer
        src="https://static.cloudflareinsights.com/beacon.min.js"
        data-cf-beacon={JSON.stringify({ token: TOKEN })}
      />
      {/*
       * `keepalive` so the count survives somebody leaving immediately, which
       * is the visit most worth counting and the one a plain fetch loses.
       * It fails silently: a blocked request must never be visible on a page
       * whose whole pitch is that it does not phone home with your code.
       */}
      <script
        // biome-ignore lint: a one-line beacon costs less than a hydrated component
        dangerouslySetInnerHTML={{
          __html:
            'try{fetch("/px",{method:"POST",credentials:"same-origin",keepalive:true}).catch(function(){})}catch(e){}',
        }}
      />
    </>
  );
}
