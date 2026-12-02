import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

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

  async headers() {
    return [
      {
        // The formatter binaries never change for a given release and are
        // fetched only when somebody formats that language.
        source: "/wasm/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Content-Type", value: "application/wasm" },
        ],
      },
      {
        source: "/fonts/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The embed is meant to be framed; everything else is not.
        source: "/((?!embed).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
