import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * A fully static build.
   *
   * Nothing in this product needs a server. Highlighting, formatting and
   * rendering all happen in the browser, a share link carries the whole
   * snippet inside itself, and there is no account, no database and no
   * request that has to be answered by code. What is left is files — so they
   * are built once and served from a CDN, which is faster than any origin
   * and cannot fall over.
   *
   * It also keeps the deployment honest: no adapter, no server runtime, no
   * beta tooling between the build and the bytes.
   */
  output: "export",

  /*
   * Cache Components is off, deliberately.
   *
   * It is a caching model for dynamic server content, and this app has none:
   * there is not one `"use cache"`, `cacheLife` or `cacheTag` in the source.
   * It was switched on and never used — and it is mutually exclusive with a
   * static export, because that needs `export const dynamic` on the metadata
   * routes and Cache Components rejects that config. So it was buying nothing
   * and costing the simplest possible deployment.
   *
   * `partialPrefetching` goes with it: it requires Cache Components, and a
   * static export prefetches whole prerendered pages anyway — there is no
   * dynamic half for it to leave behind.
   *
   * Turn both back on the day something here genuinely caches on a server,
   * and take the adapter that comes with it.
   */

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    resolveAlias: {
      // See src/lib/shims/empty.ts. Browser only, so a server build keeps the
      // real modules.
      fs: { browser: "./src/lib/shims/empty.ts" },
      path: { browser: "./src/lib/shims/empty.ts" },
      os: { browser: "./src/lib/shims/empty.ts" },
    },
  },

  /*
   * Headers live in `public/_headers`, not here.
   *
   * `headers()` needs a server to run on, and a static export has none. The
   * host applies them instead — Cloudflare reads `_headers` from the deployed
   * assets, so the same rules ship, enforced one layer out.
   */
};

export default nextConfig;
