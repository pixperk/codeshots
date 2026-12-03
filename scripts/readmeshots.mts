/**
 * The pictures in the README, made by the thing the README is about.
 *
 * Not screenshots of the app: actual exports, composed and drawn by the same
 * `compose` and `renderSvg` the Copy button calls, then rasterised in a browser
 * exactly as the PNG export is. A README for a tool that makes images of code
 * should not illustrate itself with images made some other way.
 *
 * Writes to `docs/`, which is committed, because a README's images have to
 * exist at the commit that references them.
 *
 * Run: `npm run readmeshots`.
 */
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { compose } from "../src/lib/render/compose";
import { renderSvg } from "../src/lib/render/svg";
import { DEFAULT_SNIPPET, type Snippet, newPane , shotPane } from "../src/lib/snippet";

const OUT = "docs";

const TS = `export async function retry<T>(
  work: () => Promise<T>,
  { tries = 3, base = 200 }: { tries?: number; base?: number } = {},
): Promise<T> {
  let last: unknown;

  for (let i = 0; i < tries; i++) {
    try {
      return await work();
    } catch (err) {
      last = err;
      // Full jitter: spread the herd instead of
      // sending every client back at the same moment.
      const wait = Math.random() * base * 2 ** i;
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  throw last;
}`;

const SWIFT = `struct ContentView: View {
    @State private var count = 0

    var body: some View {
        VStack(spacing: 16) {
            Text("Tapped \\(count)")
                .font(.title2)
            Button("Tap me") { count += 1 }
                .buttonStyle(.borderedProminent)

            if count > 4 {
                Text("That is plenty of taps")
                    .foregroundStyle(.secondary)
                    .transition(.opacity)
            }
        }
        .padding()
        .animation(.snappy, value: count)
    }
}`;

const GO = `func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	if err := s.db.PingContext(ctx); err != nil {
		http.Error(w, "database unreachable", http.StatusServiceUnavailable)
		return
	}

	w.WriteHeader(http.StatusOK)
}`;

const SQL = `SELECT u.plan, count(*) AS people, avg(o.total) AS spend
  FROM users u
  JOIN orders o ON o.user_id = u.id
 WHERE o.placed_at > now() - interval '30 days'
 GROUP BY u.plan
 ORDER BY spend DESC;`;

const SHELL = `$ npm run deploy
  ⚡ built in 1.2s
  ▲ uploading 61 assets
  ✓ https://codeshots.app`;

const LUA = `return {
  "nvim-telescope/telescope.nvim",
  dependencies = { "nvim-lua/plenary.nvim" },
  keys = {
    { "<leader>ff", "<cmd>Telescope find_files<cr>", desc = "Find files" },
    { "<leader>fg", "<cmd>Telescope live_grep<cr>", desc = "Grep" },
  },
}`;

const pane = (over: Parameters<typeof newPane>[0]) => newPane({ ghostTabs: [], ...over });

const SHOTS: Array<{ name: string; snippet: Snippet }> = [
  {
    // The default look, which is what somebody sees one second after pasting.
    name: "hero",
    snippet: {
      ...DEFAULT_SNIPPET,
      theme: "vitesse-dark",
      background: "ribbon-night",
      padding: 56,
      shadow: 3,
      tabs: true,
      sidebar: true,
      activityBar: true,
      statusBar: true,
      breadcrumbs: true,
      minimap: true,
      panes: [pane({ lang: "tsx", title: "retry.ts", code: TS, ghostTabs: ["client.ts", "index.ts"] })],
    },
  },
  {
    name: "editors",
    snippet: {
      ...DEFAULT_SNIPPET,
      editor: "neovim",
      theme: "vitesse-dark",
      background: "ribbon-forest",
      padding: 52,
      shadow: 2,
      statusBar: true,
      sidebar: true,
      panes: [pane({ lang: "lua", title: "telescope.lua", code: LUA })],
    },
  },
  {
    name: "phone",
    snippet: {
      ...DEFAULT_SNIPPET,
      device: "phone",
      shell: "graphite",
      theme: "vitesse-dark",
      background: "horizon-dawn",
      padding: 56,
      shadow: 3,
      reflection: 0.3,
      panes: [pane({ lang: "swift", title: "ContentView.swift", code: SWIFT })],
    },
  },
  {
    name: "monitor",
    snippet: {
      ...DEFAULT_SNIPPET,
      device: "monitor-wide",
      shell: "graphite",
      theme: "vitesse-dark",
      background: "ribbon-night",
      padding: 64,
      shadow: 3,
      reflection: 0.4,
      split: "row",
      tabs: true,
      statusBar: true,
      fontSize: 12,
      // Wrapping off: an ultrawide exists so two files fit side by side at
      // their natural width, and a shot of one that wraps mid-identifier
      // argues against the thing it is illustrating.
      panes: [
        pane({ lang: "go", title: "health.go", code: GO, wrapAt: 0 }),
        pane({ lang: "sql", title: "spend.sql", code: SQL, wrapAt: 0 }),
      ],
    },
  },
  {
    name: "terminal",
    snippet: {
      ...DEFAULT_SNIPPET,
      theme: "vitesse-dark",
      background: "mesh-ember",
      padding: 52,
      shadow: 2,
      panes: [pane({ lang: "shellscript", title: "zsh", kind: "terminal", code: SHELL })],
    },
  },
  {
    // Marks: a line focused, a line added, a line removed. The feature that
    // turns a picture of code into a picture of a point being made.
    name: "marks",
    snippet: {
      ...DEFAULT_SNIPPET,
      theme: "vitesse-dark",
      background: "ribbon-dusk",
      padding: 52,
      shadow: 2,
      tabs: true,
      panes: [
        pane({
          lang: "tsx",
          title: "retry.ts",
          code: TS,
          marks: { 14: "remove", 15: "add", 16: "focus" },
        }),
      ],
    },
  },
];

/*
 * The screenshot half, illustrated by the screenshot half.
 *
 * The subject is one of the pictures above, pasted back in: a real export
 * going through the tool a second time as an image rather than as code. It is
 * the honest illustration, since that is exactly what anybody using this
 * feature is doing.
 *
 * Appended rather than listed with the others because it needs one of their
 * files to exist first.
 */
await mkdir(OUT, { recursive: true });

// Written beside the PNGs and served from there, so the fonts resolve the way
// they do in the app rather than being approximated by whatever the headless
// browser happens to have.
const svgs: Array<{ name: string; width: number; height: number }> = [];
for (const shot of SHOTS) {
  const { svg, width, height } = await renderSvg(await compose(shot.snippet), { embedFonts: false });
  await writeFile(`${OUT}/${shot.name}.svg`, svg);
  svgs.push({ name: shot.name, width, height });
  console.log(`composed ${shot.name}  ${width}x${height}`);
}

{
  const { readFileSync } = await import("node:fs");
  const png = readFileSync(`${OUT}/terminal.png`);
  const shot = {
    src: `data:image/png;base64,${png.toString("base64")}`,
    w: 622,
    h: 507,
    alt: "A terminal window",
  };
  const snippet: Snippet = {
    ...DEFAULT_SNIPPET,
    background: "horizon-dusk",
    padding: 64,
    shadow: 3,
    radius: 12,
    frame: "mac",
    device: "browser",
    url: "codeshots.app/studio",
    reflection: 0.25,
    panes: [shotPane(shot)],
  };
  const { svg, width, height } = await renderSvg(await compose(snippet), { embedFonts: false });
  await writeFile(`${OUT}/screenshot.svg`, svg);
  svgs.push({ name: "screenshot", width, height });
  console.log(`composed screenshot  ${width}x${height}`);
}

const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const url = (req.url ?? "/").split("?")[0];
  const path = url.startsWith(`/${OUT}/`) ? join(process.cwd(), url) : join(process.cwd(), "public", url);
  try {
    const body = await readFile(path);
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(4700, r));

/**
 * The longest side any picture in the README is allowed to be.
 *
 * GitHub renders a README at about 900 points wide, so 1600 is already more
 * than a retina screen can show. Left at twice the natural size these six came
 * to ten megabytes, which is a tenth of what a shallow clone of this whole
 * repository should weigh, for pictures nobody will ever see at full size.
 *
 * Capping the *scale* rather than resampling afterwards keeps it portable and
 * keeps it crisp: the source is vector, so rendering it at 1.4x is a real
 * render at 1.4x and not a shrunk 2x one.
 */
const MAX_EDGE = 1600;

const browser = await chromium.launch();
for (const { name, width, height } of svgs) {
  const scale = Math.min(2, MAX_EDGE / Math.max(width, height));
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })).newPage();
  await page.goto(`http://127.0.0.1:4700/${OUT}/${name}.svg`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${OUT}/${name}.png`);
  await page.close();
}

await browser.close();
server.close();
