import type { MetadataRoute } from "next";
import { FEATURED } from "@/lib/languages";
import { SITE } from "./layout";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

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
