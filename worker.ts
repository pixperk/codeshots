/**
 * The one thing Cloudflare Web Analytics cannot tell you.
 *
 * Web Analytics is cookieless by design and keeps no identifier at all, so it
 * reports visits and page views and has no way to say whether a browser has
 * been here before. That is a deliberate property of the product, not a
 * missing feature, and no amount of configuration changes it.
 *
 * This answers that single question. A request to `/px` looks for a
 * first-party flag; if it is absent the visit is `new` and the flag is set, and
 * if it is present the visit is `returning`. The result goes to Workers
 * Analytics Engine, which is Cloudflare's own store for custom metrics, and is
 * read back with `npm run visitors`.
 *
 * What is stored about a person: nothing. The flag is the single character
 * `1` — not a random id, not a hash, nothing that could be joined against
 * another record or another site. Two visitors are indistinguishable in it.
 * Every other field written below is already in the request Cloudflare routed,
 * and `blob4` is the path, not a trail: data points are independent rows with
 * no key linking them.
 *
 * Everything that is not `/px` is an asset, and goes straight through. The
 * handler is wrapped so that a fault here can never take the site down: if
 * anything at all throws, the request is served as though this file did not
 * exist.
 */

import { canonicalRedirect } from "./src/lib/canonical-host";

type Env = {
  ASSETS: Fetcher;
  /** Optional. Without the binding the endpoint still answers, and records nothing. */
  VISITS?: AnalyticsEngineDataset;
};

/** A year. Long enough that "returning" means something, short enough to lapse. */
const FLAG_MAX_AGE = 60 * 60 * 24 * 365;
const FLAG = "cs_seen";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);

      // One hostname. The rule itself lives in `src/lib/canonical-host.ts`,
      // where it can be tested without a Worker — see the note there.
      const canonical = canonicalRedirect(request.url);
      if (canonical) return Response.redirect(canonical, 301);

      if (url.pathname !== "/px") return env.ASSETS.fetch(request);
      return count(request, env, ctx);
    } catch {
      // A broken counter is not a reason to stop serving a static site.
      return env.ASSETS.fetch(request);
    }
  },
} satisfies ExportedHandler<Env>;

/**
 * Whether a user agent is a crawler rather than a person.
 *
 * Deliberately a short list of the ones that actually execute JavaScript and
 * therefore reach this endpoint at all, plus the tools that get pointed at it
 * by hand. A long heuristic list would catch more and mislabel more; anything
 * this misses stays in the data as `human`, which is the safer way to be
 * wrong, because an inflated count is visible and a deflated one is not.
 */
function looksLikeABot(agent: string): boolean {
  const ua = agent.toLowerCase();
  return (
    ua === "" ||
    /bot|crawler|spider|crawl|slurp|headlesschrome|lighthouse|pagespeed|preview|monitor/.test(ua) ||
    // `curl` and friends: a request somebody made on purpose, not a visit.
    /^(curl|wget|python-requests|node-fetch|go-http-client|postman)/.test(ua) ||
    // Googlebot's smartphone agent names a Nexus 5X and nothing else does now.
    ua.includes("nexus 5x build/mmb29p")
  );
}

function count(request: Request, env: Env, ctx: ExecutionContext): Response {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }

  const seen = (request.headers.get("Cookie") ?? "").split(";").some((c) => c.trim().startsWith(`${FLAG}=`));
  const kind = seen ? "returning" : "new";
  const agent = request.headers.get("User-Agent") ?? "";

  const cf = request.cf as IncomingRequestCfProperties | undefined;

  env.VISITS?.writeDataPoint({
    /*
     * `indexes` is what Analytics Engine samples and groups by, and it takes
     * exactly one value. New versus returning is the whole question this
     * endpoint exists to answer, so that is what goes in it.
     */
    indexes: [kind],
    blobs: [
      kind,
      cf?.country ?? "unknown",
      // Which page they landed on, so a spike can be traced to a link.
      new URL(request.url).searchParams.get("p")?.slice(0, 120) ?? "/",
      // Kept coarse on purpose: enough to tell a browser from a crawler,
      // not enough to be a fingerprint.
      agent.slice(0, 80),
      /*
       * Whether this was a person, as far as anything can tell.
       *
       * Recorded rather than dropped, for two reasons. A crawler hitting the
       * site is useful to know about — Googlebot executing this script is how
       * you find out the site is actually being indexed, which took a fix to
       * robots.txt to achieve. And silently discarding rows makes a counter
       * that cannot be checked against anything.
       *
       * It matters because the two counts disagreed and the reason was not
       * obvious: Cloudflare Web Analytics excludes bots and this did not, so
       * five Googlebot visits and a couple of my own curl tests were being
       * read as traffic. `npm run visitors` now leaves them out by default and
       * says how many it left.
       */
      looksLikeABot(agent) ? "bot" : "human",
    ],
    doubles: [1],
  });

  const headers = new Headers({
    "Cache-Control": "no-store",
    // Nothing is returned, so nothing needs reading cross-origin.
    "Content-Type": "text/plain",
  });

  if (!seen) {
    headers.append(
      "Set-Cookie",
      // `HttpOnly` because no script has any reason to read it, and `Lax`
      // because it is only ever needed on a request this site made.
      `${FLAG}=1; Path=/; Max-Age=${FLAG_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
    );
  }

  // `ctx` is unused today. It is named rather than dropped because the write
  // above is fire-and-forget, and the moment anything here needs to be awaited
  // it belongs in `waitUntil` — losing the reference is how that gets missed.
  void ctx;

  return new Response(null, { status: 204, headers });
}
