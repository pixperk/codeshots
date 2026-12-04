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
/*
 * The crawlers the Worker labelled, plus the ones it could not.
 *
 * `blob5` only exists on rows written after it was added. Everything before
 * that has an empty string there, and `blob5 != 'bot'` counts every one of
 * them as a person — which quietly included Googlebot, Bingbot and two of my
 * own `curl` tests. Those rows still carry the user agent, so they can be
 * judged the same way after the fact, and matching the agent here is how a
 * number that was wrong by a handful stops being wrong at all.
 */
const BOTLIKE = [
  "%bot%",
  "%crawl%",
  "%spider%",
  "%slurp%",
  "%curl%",
  "%wget%",
  "%headless%",
  "%python-requests%",
  "%node-fetch%",
  "%preview%",
]
  .map((pattern) => `lower(blob4) LIKE '${pattern}'`)
  .join(" OR ");

const HUMAN = `blob5 != 'bot' AND NOT (${BOTLIKE})`;
const CRAWLER = `(blob5 = 'bot' OR ${BOTLIKE})`;

const totals = await sql(`
  SELECT blob1 AS kind, SUM(_sample_interval) AS hits
  FROM ${DATASET}
  WHERE timestamp > ${since} AND ${HUMAN}
  GROUP BY kind
`);

const crawlers = await sql(`
  SELECT SUM(_sample_interval) AS hits
  FROM ${DATASET}
  WHERE timestamp > ${since} AND ${CRAWLER}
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

  /*
   * Day by day, because a total hides the only thing a total is asked for.
   *
   * Seventy-nine in a week reads as a trickle and reads as a launch spike in
   * exactly the same way, and the difference between those two is the whole
   * question. One row per day answers it in one glance.
   */
  const daily = await sql(`
    SELECT toDate(timestamp) AS day, blob1 AS kind, SUM(_sample_interval) AS hits
    FROM ${DATASET}
    WHERE timestamp > ${since} AND ${HUMAN}
    GROUP BY day, kind
    ORDER BY day
  `);
  if (daily.length > 0) {
    const byDay = new Map<string, { fresh: number; back: number }>();
    for (const row of daily) {
      const day = String(row.day);
      const entry = byDay.get(day) ?? { fresh: 0, back: 0 };
      if (String(row.kind) === "returning") entry.back += Number(row.hits);
      else entry.fresh += Number(row.hits);
      byDay.set(day, entry);
    }

    const peak = Math.max(...[...byDay.values()].map((d) => d.fresh + d.back));
    console.log("  Day by day");
    for (const [day, { fresh, back }] of byDay) {
      const total = fresh + back;
      // A bar rather than a sparkline: one line per day reads at a glance and
      // survives being pasted into a message, which a block-character chart
      // does not.
      const bar = "\u2588".repeat(Math.max(1, Math.round((total / peak) * 24)));
      console.log(`  ${String(total).padStart(7)}  ${day}  ${bar}  ${back} back`);
    }
    console.log("");
  }

  /*
   * Which pages, which is the one that says whether anybody got past the
   * front door.
   *
   * Counted only from the moment the beacon started sending a path. Before
   * that the Worker defaulted the field to "/", so every row claims to be the
   * landing page — and folding those in does not merely add noise, it adds it
   * entirely to one side. The first reading after the fix shipped said 6% of
   * visits reached the studio when the rows that could actually answer said
   * 18%, because two thirds of the "landing visits" in the window were rows
   * from before the field meant anything.
   */
  const firstPath = await sql(`
    SELECT MIN(timestamp) AS first
    FROM ${DATASET}
    WHERE blob3 != '/'
  `);
  const pathsFrom = String(firstPath[0]?.first ?? "");

  const pages = pathsFrom
    ? await sql(`
        SELECT blob3 AS path, SUM(_sample_interval) AS hits
        FROM ${DATASET}
        WHERE timestamp > ${since} AND timestamp >= toDateTime('${pathsFrom}') AND ${HUMAN}
        GROUP BY path
        ORDER BY hits DESC
        LIMIT 10
      `)
    : [];
  if (pages.length > 1) {
    console.log("  Pages");
    for (const page of pages) {
      console.log(`  ${String(page.hits).padStart(7)}  ${page.path}`);
    }
    const landing = Number(pages.find((p) => p.path === "/")?.hits ?? 0);
    const studio = Number(pages.find((p) => p.path === "/studio")?.hits ?? 0);
    if (landing > 0 && studio > 0) {
      console.log(`\n  ${((studio / landing) * 100).toFixed(0)}% of landing visits reached the studio`);
    }
    // Said out loud, because a page breakdown counted over a shorter window
    // than everything above it is the kind of thing that gets compared with
    // the totals and quietly misread.
    console.log(`  counted from ${pathsFrom.slice(0, 16)}, when the beacon started sending a path`);
    console.log("");
  }

  // Phone or computer, from the agent. Coarse on purpose: the agent is stored
  // truncated to eighty characters, which is enough to see "iPhone" near the
  // front of it and not enough to identify anybody.
  const devices = await sql(`
    SELECT (blob4 LIKE '%iPhone%' OR blob4 LIKE '%Android%' OR blob4 LIKE '%iPad%') AS phone,
           SUM(_sample_interval) AS hits
    FROM ${DATASET}
    WHERE timestamp > ${since} AND ${HUMAN}
    GROUP BY phone
  `);
  if (devices.length > 1) {
    const onPhone = Number(devices.find((d) => Number(d.phone) === 1)?.hits ?? 0);
    const onDesk = Number(devices.find((d) => Number(d.phone) === 0)?.hits ?? 0);
    console.log("  On what");
    console.log(`  ${String(onDesk).padStart(7)}  a computer  ${pct(onDesk)}`);
    console.log(`  ${String(onPhone).padStart(7)}  a phone     ${pct(onPhone)}`);
    console.log("");
  }
}

if (botHits > 0) {
  // Said out loud rather than quietly dropped, because a crawler reaching the
  // site is the evidence that it is being indexed.
  console.log(`  ${String(botHits).padStart(7)}  crawlers, not counted above\n`);
}
