/**
 * One site, one hostname — decided as a string, not as a `Response`.
 *
 * This rule has to be testable, and the Worker is the one place it cannot be
 * tested. `wrangler dev` serves on 127.0.0.1, so the hostname the handler sees
 * is never the one the rule is about: a check there passes for the wrong
 * reason, and the rule's first real run is in production.
 *
 * It lived in `worker.ts` and returned a `Response`, which made it reachable
 * only from code that has the Workers runtime — so importing it into a test
 * pulled `Fetcher`, `ExecutionContext` and the rest into the app's TypeScript
 * project, where they do not exist, and the build stopped. Returning a plain
 * string has no such requirement. The Worker builds the `Response`; everything
 * else can just ask the question.
 */

export const CANONICAL_HOST = "codeshots.app";

/**
 * Where this URL should be sent, or null if it is already right.
 *
 * `www.codeshots.app` and `codeshots.app` both answered 200, which means every
 * page existed at two addresses — and roughly a quarter of early traffic
 * arrived at the `www` one. A canonical tag tells a crawler which to prefer
 * and is only ever advisory; a 301 settles it. It also keeps analytics honest,
 * since two hostnames are two rows in every report, and keeps the `/px` cookie
 * on one origin rather than split across two that cannot see each other's.
 *
 * The path and the query come along. A redirect that drops them turns a shared
 * deep link into a trip to the homepage. The fragment needs no help: it never
 * reaches the server, and the browser reattaches it to wherever it lands —
 * which matters here more than most places, because a share link carries the
 * whole snippet in it.
 */
export function canonicalRedirect(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    // Not a URL at all. Nothing to say about it.
    return null;
  }

  // Exactly this host. Anything that merely ends the same way — a look-alike
  // like `www.codeshots.app.example.test` — is a different site, and
  // redirecting it would be forwarding somebody else's traffic.
  if (url.hostname !== `www.${CANONICAL_HOST}`) return null;

  url.hostname = CANONICAL_HOST;
  return url.toString();
}
