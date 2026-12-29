import type { MetadataRoute } from "next";
import { SAMPLE_LANGUAGES } from "@/lib/samples";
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
    /*
     * No trailing slash, because that is what the page's own canonical says.
     *
     * A slash was added here to "match the canonical" — but the canonical is
     * `alternates: { canonical: "/" }` resolved against `metadataBase`, and
     * Next renders that as `https://codeshots.app` with no slash. Adding one
     * to the sitemap alone created the very mismatch it was meant to remove.
     * Google normalises the two to the same URL either way; the thing worth
     * having is one spelling everywhere, and `SITE.url` is it.
     */
    { url: SITE.url, lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE.url}/studio`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    /*
     * The hub, which used to 404.
     *
     * Every leaf under it was listed here and the parent was not, so a crawler
     * following the obvious path up from `/languages/go` found nothing, and so
     * did anybody who trimmed the URL by hand.
     */
    { url: `${SITE.url}/languages`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    /*
     * The two pages somebody checks before trusting a tool with their code.
     * Both were 404s that real visitors were asking for.
     */
    /*
     * "Carbon alternative" is a search somebody makes having already decided
     * to look elsewhere, which is the highest intent this site gets.
     */
    { url: `${SITE.url}/carbon-alternative`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE.url}/about`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE.url}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    /*
     * The same list `generateStaticParams` builds pages from, and for a
     * reason that cost this site its first crawl.
     *
     * This used to map over `FEATURED`, which is the picker's language list —
     * 59 entries — while the pages are generated from `SAMPLES`, which is the
     * 24 languages that have a code sample to show. So the sitemap advertised
     * 35 URLs that have never existed, and a sitemap that is more than half
     * 404s is read by a crawler as a site that does not know what it has.
     *
     * Two lists that must agree, maintained separately, will not agree. There
     * is one list now, and it is the one the build itself uses, so a page and
     * its sitemap entry are the same fact.
     */
    ...SAMPLE_LANGUAGES.map((id) => ({
      url: `${SITE.url}/languages/${id}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
