import type { MetadataRoute } from "next";
import { FEATURED } from "@/lib/languages";
import { SITE } from "./layout";

/*
 * Both of these are files, not responses.
 *
 * A static export asks every route to say so, because there is no server to
 * decide at request time — and for a robots file and a sitemap that is simply
 * the truth: they are written once, at build, and shipped as bytes.
 */
export const dynamic = "force-static";

/*
 * Dated when the site was built, not when the file was asked for.
 *
 * Reading the clock at request time is a dynamic API, which is the one thing
 * that was keeping this route — and therefore a server — alive. A sitemap
 * describes a build, so the build's own date is the honest answer anyway.
 */
const BUILT = new Date();

export default function sitemap(): MetadataRoute.Sitemap {
  const now = BUILT;

  return [
    { url: SITE.url, lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE.url}/studio`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    ...FEATURED.filter((l) => l.id !== "text").map((l) => ({
      url: `${SITE.url}/languages/${l.id}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
