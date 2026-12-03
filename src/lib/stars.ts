/**
 * How many stars the repository has, read once at build.
 *
 * Not at runtime, and the reason is the same one the rest of this product is
 * built on: a page that draws pictures of your code in your own browser should
 * not open a connection to a third party to decorate its header. A client-side
 * call would also meet GitHub's unauthenticated limit of sixty requests an
 * hour per IP, which is per *visitor's* IP — so it works perfectly until the
 * site is popular enough for the number to be worth showing.
 *
 * The cost is that the figure is as old as the last deploy. For a count that
 * moves in ones and twos that is the right trade; nobody has ever needed a
 * star count to be live.
 */

const REPO = "pixperk/codeshots";

/**
 * The count, or null if it could not be established.
 *
 * Null rather than zero, because they are different facts and the header
 * treats them the same way for different reasons: zero means nobody has
 * starred it yet, null means the build could not ask. Neither is worth
 * printing, but conflating them would hide a broken fetch behind a plausible
 * number.
 */
export async function stars(): Promise<number | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}`, {
      headers: {
        Accept: "application/vnd.github+json",
        // GitHub asks automated clients to identify themselves. The repository
        // name is already public and is the only thing named here.
        "User-Agent": `${REPO.split("/")[1]}-build`,
        /*
         * Authenticated if a token happens to be around, which in GitHub
         * Actions it always is.
         *
         * Unauthenticated calls are limited to sixty an hour per IP. One
         * build makes one request, so the limit is nowhere near — until the
         * runner's IP is shared with something noisier, and then the count
         * vanishes from the header with nothing to say why. A token the
         * workflow already has costs nothing and removes the whole class of
         * problem. Locally there is usually no token and the plain request is
         * fine.
         */
        ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
      // A build must not hang on someone else's API. If GitHub is slow, the
      // header simply ships without a number.
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stargazers_count?: unknown };
    return typeof data.stargazers_count === "number" ? data.stargazers_count : null;
  } catch {
    // An offline build, a rate limit, a timeout. None of them is a reason to
    // fail a build over a decoration.
    return null;
  }
}

/**
 * The count as a header shows it: `1,284`, or `12.4k` past ten thousand.
 *
 * Thousands get a separator rather than a `k` until the number is long enough
 * for the separator to stop helping. `1,284` is read at a glance and is exact;
 * `128,431` is neither, so it becomes `128k`.
 */
export function formatStars(count: number): string {
  if (count < 10_000) return count.toLocaleString("en-US");
  const thousands = count / 1000;
  return thousands < 100 ? `${thousands.toFixed(1).replace(/\.0$/, "")}k` : `${Math.round(thousands)}k`;
}
