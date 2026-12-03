/**
 * How many people have been here, and how many came back.
 *
 * Cloudflare Web Analytics answers everything else — page views, visits,
 * paths, referrers, countries, Core Web Vitals — and has a dashboard for it.
 * It cannot answer this one, because it is cookieless by design and keeps no
 * identifier at all, so it has no way to tell a browser it has seen before
 * from one it has not.
 *
 * `/px` records that, and this reads it back. Analytics Engine has no UI of
 * its own: it is queried with SQL over an HTTP endpoint, which is what this
 * does, so the answer is one command rather than a dashboard tab.
 *
 * Needs two values, read from `.env.local` if it is there:
 *
 *   CLOUDFLARE_ACCOUNT_ID=...
 *   CLOUDFLARE_API_TOKEN=...
 *
 * The token is *not* the one the deploy uses. That one is scoped to editing
 * Workers and cannot read analytics; this one needs Account Analytics: Read
 * and nothing else, which is the least it can be given and still answer.
 *
 * `.env.local` is covered by the `.env*` rule in .gitignore, so a token put
 * there cannot be committed by accident — which is the whole reason the file
 * is read at all rather than the value being pasted onto a command line,
 * where it would sit in shell history for ever.
 *
 * Run: `npm run visitors`, or `npm run visitors -- 30` for the last 30 days.
 */

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const DATASET = "codeshots_visits";
const days = Number(process.argv[2] ?? 7);

if (!ACCOUNT || !TOKEN) {
  console.error("\nPut these in .env.local, in the project root:\n");
  console.error("  CLOUDFLARE_ACCOUNT_ID=...");
  console.error("  CLOUDFLARE_API_TOKEN=...\n");
  console.error("The token needs Account Analytics: Read, and is not the deploy token.");
  console.error("Make one at https://dash.cloudflare.com/profile/api-tokens\n");
  process.exit(1);
}

if (!Number.isFinite(days) || days < 1 || days > 90) {
  // Analytics Engine keeps about three months, so asking for more than that
  // returns a confidently empty answer rather than an error.
  console.error(`Days must be between 1 and 90; got "${process.argv[2]}".`);
  process.exit(1);
}

async function sql(query: string): Promise<Array<Record<string, string | number>>> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/analytics_engine/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "text/plain" },
    body: query,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Cloudflare said ${res.status}: ${text.slice(0, 300)}`);
  // An empty dataset answers with an empty body rather than empty JSON.
  if (!text.trim()) return [];
  return (JSON.parse(text) as { data?: Array<Record<string, string | number>> }).data ?? [];
}

const since = `NOW() - INTERVAL '${days}' DAY`;

/*
 * People only, unless you ask otherwise.
 *
 * `blob5` is "human" or "bot". Rows written before that field existed have
 * neither, and are counted as people, which is the safer way to be wrong: an
 * inflated count is visible and a deflated one is not.
 *
 * It is worth knowing why this is here. For a day this script and Cloudflare's
 * own dashboard disagreed by more than double, and the reason was that
 * Cloudflare excludes bots and this did not. Five of the "visits" were
 * Googlebot executing the page, which is genuinely good news about indexing
 * and is not traffic.
 */
const HUMAN = `blob5 != 'bot'`;

const totals = await sql(`
  SELECT blob1 AS kind, SUM(_sample_interval) AS hits
  FROM ${DATASET}
  WHERE timestamp > ${since} AND ${HUMAN}
  GROUP BY kind
`);

const crawlers = await sql(`
  SELECT SUM(_sample_interval) AS hits
  FROM ${DATASET}
  WHERE timestamp > ${since} AND blob5 = 'bot'
`);
const botHits = Number(crawlers[0]?.hits ?? 0);

/*
 * `_sample_interval`, not `count()`.
 *
 * Analytics Engine samples under load and gives each stored row a weight
 * saying how many real events it stands for. Counting rows reports the sample,
 * not the traffic, and does it without saying so — which is the kind of number
 * that looks fine for months.
 */
const by = new Map(totals.map((r) => [String(r.kind), Number(r.hits)]));
const fresh = by.get("new") ?? 0;
const back = by.get("returning") ?? 0;
const all = fresh + back;

console.log(`\nLast ${days} day${days === 1 ? "" : "s"}\n`);
if (all === 0) {
  console.log("  Nothing recorded yet.");
  console.log("  Analytics Engine takes a minute or two to show a fresh write.\n");
} else {
  const pct = (n: number) => `${((n / all) * 100).toFixed(1)}%`;
  console.log(`  ${String(all).padStart(7)}  page loads`);
  console.log(`  ${String(fresh).padStart(7)}  new        ${pct(fresh)}`);
  console.log(`  ${String(back).padStart(7)}  returning  ${pct(back)}`);
  console.log("");

  const countries = await sql(`
    SELECT blob2 AS country, SUM(_sample_interval) AS hits
    FROM ${DATASET}
    WHERE timestamp > ${since} AND ${HUMAN}
    GROUP BY country
    ORDER BY hits DESC
    LIMIT 8
  `);
  if (countries.length > 0) {
    console.log("  Where from");
    for (const c of countries) {
      console.log(`  ${String(c.hits).padStart(7)}  ${c.country}`);
    }
    console.log("");
  }
}

if (botHits > 0) {
  // Said out loud rather than quietly dropped, because a crawler reaching the
  // site is the evidence that it is being indexed.
  console.log(`  ${String(botHits).padStart(7)}  crawlers, not counted above\n`);
}
