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
        // An embed is somebody else's page furniture, and a studio URL is one
        // person's snippet. Neither belongs in a search index.
        disallow: ["/embed", "/studio#"],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
