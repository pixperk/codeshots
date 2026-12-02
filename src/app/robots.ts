import type { MetadataRoute } from "next";
import { SITE } from "./layout";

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
