/**
 * Counting visits, without counting people.
 *
 * Two halves, because one tool does not do both jobs — and only one of them
 * is in this file.
 *
 * **Page views and visits** are Cloudflare Web Analytics, and nothing here
 * installs it. codeshots.app runs through the account that serves it, so
 * Cloudflare injects its own beacon at the edge, into the HTML on the way out.
 * That is worth stating plainly because the obvious-looking thing to do here
 * is add the `<script>` tag from the dashboard, and doing that **counts every
 * visit twice** — the edge's copy and ours would both fire. There is no token
 * to paste for the same reason: a token only exists in the JS-snippet mode,
 * and choosing that mode turns the automatic injection off.
 *
 * It is invisible from the terminal, which is a good way to waste an hour:
 * Cloudflare skips the injection for non-browser User-Agents, so `curl` sees
 * no beacon on a page that demonstrably has one. Ask with a browser's UA and
 * it is there.
 *
 * **New versus returning** is the half that lives here, because Web Analytics
 * structurally cannot answer it. It is cookieless by design and keeps no
 * identifier at all — Cloudflare's own documentation says it "does not track
 * individual end users across our customers' Internet properties" — so it has
 * no way to tell a browser it has seen before from one it has not. That is a
 * deliberate property, not a missing feature.
 *
 * So `/px` answers that one question in the narrowest way it can be answered:
 * it reads a first-party flag and reports "new" or "returning". The flag is
 * the single character `1`. It is not an identifier, it cannot be joined to
 * anything, and two visitors are indistinguishable in it. See `worker.ts`.
 */

/**
 * The only host that has a `/px` to talk to.
 *
 * Everywhere else — `next dev`, a local build served statically, the test
 * suites — there is no Worker behind the path, so the POST would 404. That is
 * harmless in itself and not harmless in aggregate: a 404 is a console error
 * in Chrome, and two of the suites fail a page that logs one. Naming the host
 * keeps the counter off every surface that is not the site.
 */
const HOST = "codeshots.app";

export function Analytics() {
  return (
    <script
      // One line of inline script, rather than a client component that would
      // have to hydrate before it could count a visit that may already be over.
      dangerouslySetInnerHTML={{
        __html:
          `if(location.hostname.endsWith(${JSON.stringify(HOST)})){` +
          // `keepalive` so the count survives somebody leaving immediately,
          // which is the visit most worth counting and the one a plain fetch
          // loses. It fails silently: a blocked request must never be visible
          // on a page whose whole pitch is that it does not phone home.
          /*
           * The path, and *only* the path.
           *
           * `location.pathname`, never `location.href` and never
           * `location.search` or `location.hash`. The hash on /studio holds
           * the entire composition — somebody's code, compressed — and
           * sending that to a counter would be the one thing this product
           * promises it never does. The pathname is `/studio`, which is all
           * the counter wants to know.
           *
           * It was missing, which made the field useless rather than
           * dangerous: the Worker defaults it to "/", so every row recorded
           * the same value and nobody could tell a landing visit from a
           * studio one.
           */
          `try{fetch("/px?p="+encodeURIComponent(location.pathname.slice(0,120)),` +
          `{method:"POST",credentials:"same-origin",keepalive:true}).catch(function(){})}catch(e){}}`,
      }}
    />
  );
}
