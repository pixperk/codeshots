/**
 * The Worker's routing decisions, checked without a Worker.
 *
 * `wrangler dev` cannot test the redirect: it serves on 127.0.0.1, so the
 * hostname the handler sees is never the one the rule is about, and a curl
 * with a `Host:` header does not change that. The check would pass locally for
 * the wrong reason and the rule would first run for real in production.
 *
 * So the decision is a pure function of the URL, in `src/lib/canonical-host.ts`
 * rather than in the Worker, and this calls it directly.
 *
 * Run: `npm run workercheck`.
 */
import { canonicalRedirect } from "../src/lib/canonical-host";

let failed = 0;

function check(what: string, got: string | null, want: string | null) {
  const ok = got === want;
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `\n       got  ${got}\n       want ${want}`}`);
}

const to = (href: string) => {
  const target = canonicalRedirect(href);
  return target ? `301 ${target}` : null;
};

check("www is sent to the apex", to("https://www.codeshots.app/"), "301 https://codeshots.app/");

// The path and the query are the whole value of a shared deep link.
check(
  "the path survives",
  to("https://www.codeshots.app/languages/go"),
  "301 https://codeshots.app/languages/go",
);
check(
  "the query survives",
  to("https://www.codeshots.app/studio?lang=rust"),
  "301 https://codeshots.app/studio?lang=rust",
);

// Already canonical, and anything else, must pass straight through —
// redirecting the apex to itself is an infinite loop.
check("the apex is left alone", to("https://codeshots.app/"), null);
check("the apex studio is left alone", to("https://codeshots.app/studio"), null);
check("workers.dev is left alone", to("https://codeshots.workers.dev/"), null);
check("localhost is left alone", to("http://127.0.0.1:8788/"), null);

// A hostname that merely ends the same way is a different site.
check("a look-alike host is left alone", to("https://notwww.codeshots.app.evil.test/"), null);

console.log(failed === 0 ? "\nevery check passed.\n" : `\n${failed} check(s) failed.\n`);
process.exit(failed === 0 ? 0 : 1);
