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

      const canonical = redirectToApex(url);
      if (canonical) return canonical;

      if (url.pathname !== "/px") return env.ASSETS.fetch(request);
      return count(request, env, ctx);
    } catch {
      // A broken counter is not a reason to stop serving a static site.
      return env.ASSETS.fetch(request);
    }
  },
} satisfies ExportedHandler<Env>;

/**
 * One site, one hostname.
 *
 * `www.codeshots.app` and `codeshots.app` both answered 200, which means every
 * page existed at two addresses — and roughly a quarter of early traffic
 * arrived at the `www` one. The canonical tag tells a crawler which to prefer
 * and is only ever advisory; a 301 settles it. It also keeps analytics honest,
 * since two hostnames are two rows in every report, and keeps the `/px` cookie
 * on one origin rather than split across two that cannot see each other's.
 *
 * 301 rather than 302 because this is permanent, and the permanent one is what
 * passes ranking on and what browsers will cache.
 *
 * The path and the query come along. A redirect that drops them turns a shared
 * deep link into a trip to the homepage, and a share link here carries the
 * whole snippet in its fragment — which never reaches the server, and survives
 * because the browser reattaches it to whatever it is redirected to.
 */
export function redirectToApex(url: URL): Response | null {
  if (url.hostname !== "www.codeshots.app") return null;
  const to = new URL(url);
  to.hostname = "codeshots.app";
  return Response.redirect(to.toString(), 301);
}

function count(request: Request, env: Env, ctx: ExecutionContext): Response {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }

  const seen = (request.headers.get("Cookie") ?? "").split(";").some((c) => c.trim().startsWith(`${FLAG}=`));
  const kind = seen ? "returning" : "new";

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
      (request.headers.get("User-Agent") ?? "").slice(0, 80),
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
