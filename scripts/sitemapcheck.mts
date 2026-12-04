/**
 * What crawlers are told, checked against what is actually there.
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
 *
 * Three things, all of which have been wrong here at once:
 *
 *   1. Every URL the sitemap lists is a page that exists.
 *   2. No robots.txt rule contains a `#`.
 *   3. Nothing advertised in the sitemap is blocked by robots.txt.
 *
 * The second looks pedantic and is the one that did the real damage. A rule
 * read `Disallow: /studio#`, meant to keep people's snippets out of the index.
 * Google's parser says "everything after the `#` character will be ignored",
 * so it was read as `Disallow: /studio` and the studio — the product — was
 * blocked from crawling from the first deploy. Nothing in a build can notice
 * that, because the file is perfectly valid; it just means something else.
 *
 * The third is the contradiction the first two make possible: a URL listed in
 * the sitemap and disallowed in robots.txt is the site asking to be indexed
 * and refusing in the same breath.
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

// --- robots.txt ------------------------------------------------------------
const robotsPath = `${OUT}/robots.txt`;
const robots = existsSync(robotsPath) ? readFileSync(robotsPath, "utf8") : "";
const robotsProblems: string[] = [];
const disallowed: string[] = [];

if (!robots.trim()) {
  robotsProblems.push("there is no robots.txt at all");
} else {
  for (const raw of robots.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [field, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    const name = field.trim().toLowerCase();

    if ((name === "disallow" || name === "allow") && value.includes("#")) {
      robotsProblems.push(
        `"${line}" — everything from the # is a comment, so this reads as "${name}: ${value.split("#")[0]}"`,
      );
    }
    if (name === "disallow" && value && !value.includes("#")) disallowed.push(value);
  }
}

// A prefix match, which is how robots.txt rules work.
const contradictions = urls.filter((u) => {
  try {
    const path = new URL(u).pathname;
    return disallowed.some((d) => path.startsWith(d));
  } catch {
    return false;
  }
});

console.log(`\n${urls.length} URLs in the sitemap`);

if (robotsProblems.length > 0) {
  console.log(`\nrobots.txt rules that do not mean what they say: ${robotsProblems.length}`);
  for (const r of robotsProblems) console.log(`  ${r}`);
}

if (contradictions.length > 0) {
  console.log(`\nlisted in the sitemap and blocked by robots.txt: ${contradictions.length}`);
  for (const u of contradictions) console.log(`  ${u}`);
}

if (offSite.length > 0) {
  console.log(`\nnot on this site: ${offSite.length}`);
  for (const u of offSite) console.log(`  ${u}`);
}

if (robotsProblems.length > 0 || contradictions.length > 0) {
  console.log("\nA crawler reads robots.txt literally. Say what you mean.\n");
  process.exit(1);
}

if (missing.length > 0) {
  console.log(`\nno page to serve them: ${missing.length}`);
  for (const u of missing) console.log(`  ${u}`);
  console.log("\nEvery URL in a sitemap has to resolve. Fix the list or build the pages.\n");
  process.exit(1);
}

console.log("every one of them resolves to a built page.\n");

/*
 * Every language page says something only true of its own language.
 *
 * These pages exist to be found, and the way to not be found is to publish
 * twenty-four pages that differ by a noun. The notes are written by hand for
 * that reason, and a hand-written list is exactly the kind that grows a gap
 * when somebody adds a language — so the gap is an error rather than a page
 * that quietly ships with no content on it.
 *
 * Duplicates are checked too, because the failure mode when writing
 * twenty-four of anything is to copy the one above and forget to change it.
 */
const { LANGUAGE_NOTES } = await import("../src/lib/language-notes");
const { SAMPLE_LANGUAGES } = await import("../src/lib/samples");

const noNote = SAMPLE_LANGUAGES.filter((id: string) => !LANGUAGE_NOTES[id]?.trim());
const seen = new Map<string, string>();
const duplicated: string[] = [];
for (const id of SAMPLE_LANGUAGES) {
  const note = LANGUAGE_NOTES[id]?.trim();
  if (!note) continue;
  const first = seen.get(note);
  if (first) duplicated.push(`${id} repeats ${first}`);
  else seen.set(note, id);
}

const thin = SAMPLE_LANGUAGES.filter((id: string) => (LANGUAGE_NOTES[id] ?? "").split(/\s+/).length < 25);

if (noNote.length || duplicated.length || thin.length) {
  if (noNote.length) console.log(`language pages with nothing written for them: ${noNote.join(", ")}`);
  if (duplicated.length) console.log(`language pages sharing their text: ${duplicated.join("; ")}`);
  if (thin.length) console.log(`language pages with less than 25 words: ${thin.join(", ")}`);
  console.log("\nA page that says nothing of its own is a page nobody will find.\n");
  process.exit(1);
}

console.log(`all ${SAMPLE_LANGUAGES.length} language pages say something of their own.\n`);
