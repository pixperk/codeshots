/**
 * Serve the static export the way a host would.
 *
 * `next start` cannot run an `output: "export"` build — there is no server in
 * it to start. So the driven tests need something that serves `out/` with the
 * same path rules Cloudflare uses: `/studio` finds `studio.html`, a directory
 * finds its `index.html`, and anything genuinely missing gets `404.html`.
 *
 * It exists so the thing that gets tested is the thing that gets deployed,
 * rather than a dev server that behaves differently.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const ROOT = join(process.cwd(), "out");
const PORT = Number(process.env.PORT ?? 4500);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

async function pick(urlPath: string): Promise<string | null> {
  // Never let a request climb out of the build directory.
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const base = join(ROOT, clean);

  for (const candidate of [base, `${base}.html`, join(base, "index.html")]) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      // Try the next shape.
    }
  }
  return null;
}

const server = createServer(async (req, res) => {
  const found = (await pick(req.url ?? "/")) ?? (await pick("/404.html"));
  if (!found) {
    res.writeHead(404).end("not found");
    return;
  }
  const body = await readFile(found);
  res.writeHead(found.endsWith("404.html") ? 404 : 200, {
    "Content-Type": TYPES[extname(found)] ?? "application/octet-stream",
  });
  res.end(body);
});

server.listen(PORT, () => console.log(`serving out/ on http://localhost:${PORT}`));
