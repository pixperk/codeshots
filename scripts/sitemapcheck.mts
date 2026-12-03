/**
 * Every URL in the sitemap is a page that exists.
 *
 * This is checked rather than assumed because it was wrong, silently, from the
 * first deploy: the sitemap was built from the language *picker's* list and the
 * pages from the language *samples* list, so 35 of its 61 URLs had never
 * existed. Nothing failed. The build was green, the pages that did exist were
 * fine, and the only symptom was a crawler quietly deciding the site did not
 * know what it had.
 *
 * It reads the built `out/` directory rather than the source, so it checks the
 * bytes that ship: a sitemap entry passes only if a file is actually there to
 * serve it.
 *
 * Run: `npm run sitemapcheck`, after a build.
 */
import { existsSync, readFileSync } from "node:fs";

const OUT = "out";
const sitemapPath = `${OUT}/sitemap.xml`;

if (!existsSync(sitemapPath)) {
  console.error(`No ${sitemapPath}. Run \`npm run build\` first.`);
  process.exit(1);
}

const xml = readFileSync(sitemapPath, "utf8");
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

if (urls.length === 0) {
  console.error("The sitemap lists no URLs at all.");
  process.exit(1);
}

/**
 * Where a URL's bytes would be on disk.
 *
 * The export writes `/studio` as `studio.html` and `/` as `index.html`, which
 * is what the Worker's `html_handling` then serves without the extension.
 */
function fileFor(pathname: string): string[] {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  if (clean === "") return [`${OUT}/index.html`];
  return [`${OUT}/${clean}.html`, `${OUT}/${clean}/index.html`];
}

const missing: string[] = [];
const offSite: string[] = [];

for (const url of urls) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    offSite.push(`${url} (not a URL)`);
    continue;
  }
  // A sitemap may only list URLs on the site it belongs to.
  if (parsed.hostname !== "codeshots.app") {
    offSite.push(url);
    continue;
  }
  if (!fileFor(parsed.pathname).some((f) => existsSync(f))) missing.push(url);
}

console.log(`\n${urls.length} URLs in the sitemap`);

if (offSite.length > 0) {
  console.log(`\nnot on this site: ${offSite.length}`);
  for (const u of offSite) console.log(`  ${u}`);
}

if (missing.length > 0) {
  console.log(`\nno page to serve them: ${missing.length}`);
  for (const u of missing) console.log(`  ${u}`);
  console.log("\nEvery URL in a sitemap has to resolve. Fix the list or build the pages.\n");
  process.exit(1);
}

console.log("every one of them resolves to a built page.\n");
