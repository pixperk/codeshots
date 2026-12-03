import type { MetadataRoute } from "next";
import { SITE } from "./layout";

/*
 * Both of these are files, not responses.
 *
 * A static export asks every route to say so, because there is no server to
 * decide at request time — and for a robots file and a sitemap that is simply
 * the truth: they are written once, at build, and shipped as bytes.
 */
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // An embed is somebody else's page furniture; it does not belong in a
        // search index.
        //
        // There used to be a "/studio#" rule here, meant to keep people's
        // snippets out. It did the opposite of nothing: robots.txt treats `#`
        // as the start of a comment, so crawlers read it as "Disallow: /studio"
        // and Search Console refused to index the studio at all. It was never
        // needed either — a snippet lives in the URL fragment, which is not
        // sent to the server and is never part of what a crawler indexes.
        disallow: ["/embed"],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
