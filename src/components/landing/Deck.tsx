"use client";

import { useEffect, useState } from "react";
import { SnippetCanvas } from "@/components/SnippetCanvas";
import { DEFAULT_SNIPPET, type Snippet, newPane } from "@/lib/snippet";

/**
 * Five exports, fanned like prints on a table. This is the hero.
 *
 * The point of a fan rather than one big shot: a single export says "here is
 * the thing it makes", and a pile says "there are a lot of these and they all
 * look good" — which is the claim worth making first for a tool whose whole
 * output is pictures. A grid would say neither; a grid of equal tiles reads
 * as a feature matrix, and the editors further down the page already do that
 * job properly, with a caption under each tile saying what differs.
 *
 * Every card is a real export — a different language, theme, editor and
 * canvas in each — rendered by the same code the export button runs. None of
 * it is a picture of the product.
 *
 * The card in front renders immediately and the four behind it wait for the
 * browser to be idle. All five at once is a lot of highlighting to put in
 * front of first paint, and four of them are partly covered anyway.
 */

type Card = {
  snippet: Snippet;
  /** Where it lies, as a share of the deck's width and height. */
  x: number;
  y: number;
  turn: number;
  depth: number;
  label: string;
};

/** A card's chrome, kept the same across all five so their heights agree. */
function card(over: Partial<Snippet>, pane: Parameters<typeof newPane>[0]): Snippet {
  return {
    ...DEFAULT_SNIPPET,
    statusBar: true,
    minimap: false,
    sidebar: false,
    activityBar: false,
    breadcrumbs: false,
    fontSize: 13,
    padding: 34,
    radius: 10,
    shadow: 2,
    ...over,
    panes: [newPane({ ghostTabs: [], ...pane })],
  };
}

/*
 * The arc. Five cards of equal width stepping outwards and back, the middle
 * one highest and in front — so the shape reads as a pile somebody fanned
 * rather than as a row that happens to overlap.
 */
const CARDS: Card[] = [
  {
    label: "Rust, Gruvbox Dark",
    x: 0,
    y: 0.13,
    turn: -8,
    depth: 1,
    snippet: card(
      { theme: "gruvbox-dark-medium", background: "ribbon-forest" },
      {
        lang: "rust",
        title: "parse.rs",
        code: `pub fn parse(input: &str) -> Result<Config, Error> {
    let raw: Raw = toml::from_str(input)?;

    Ok(Config {
        port: raw.port.unwrap_or(8080),
        hosts: raw.hosts.unwrap_or_default(),
    })
}`,
      },
    ),
  },
  {
    label: "Python, GitHub Light",
    x: 0.14,
    y: 0.04,
    turn: -4,
    depth: 3,
    snippet: card(
      { theme: "github-light-default", background: "ribbon-day" },
      {
        lang: "python",
        title: "backoff.py",
        code: `def backoff(attempt: int, base: float = 0.2) -> float:
    """Full jitter, so the herd spreads out."""
    ceiling = base * 2 ** attempt
    return random.uniform(0, min(ceiling, 30.0))


for attempt in range(5):
    time.sleep(backoff(attempt))`,
      },
    ),
  },
  {
    // The one in front. Dark, dense, the product at its most typical.
    label: "TypeScript, Vitesse Dark",
    x: 0.28,
    y: 0,
    turn: 0,
    depth: 5,
    snippet: card(
      { theme: "vitesse-dark", background: "ribbon-night", minimap: true },
      {
        lang: "tsx",
        title: "useDebounced.ts",
        ghostTabs: ["index.ts"],
        code: `export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);

  return settled;
}`,
      },
    ),
  },
  {
    label: "Go in Neovim, Tokyo Night",
    x: 0.42,
    y: 0.04,
    turn: 4,
    depth: 3,
    snippet: card(
      { theme: "tokyo-night", background: "bloom-violet", editor: "neovim" },
      {
        lang: "go",
        title: "health.go",
        code: `func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	if err := s.db.PingContext(r.Context()); err != nil {
		http.Error(w, "degraded", http.StatusServiceUnavailable)
		return
	}

	json.NewEncoder(w).Encode(status{OK: true})
}`,
      },
    ),
  },
  {
    label: "SQL, Catppuccin Mocha",
    x: 0.56,
    y: 0.13,
    turn: 8,
    depth: 1,
    snippet: card(
      { theme: "catppuccin-mocha", background: "horizon-dusk" },
      {
        lang: "sql",
        title: "churn.sql",
        code: `SELECT u.plan,
       count(*) FILTER (WHERE o.status = 'paid') AS paid,
       round(avg(o.total), 2) AS avg_total
  FROM users u
  JOIN orders o ON o.user_id = u.id
 WHERE o.created_at >= now() - interval '30 days'
 GROUP BY u.plan
 ORDER BY paid DESC;`,
      },
    ),
  },
];

/** The card in front: the one that has to be there on first paint. */
const FRONT = CARDS.reduce((a, b) => (b.depth > a.depth ? b : a));

export function Deck() {
  const [restReady, setRestReady] = useState(false);

  useEffect(() => {
    const schedule =
      typeof requestIdleCallback === "function" ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 400);
    const handle = schedule(() => setRestReady(true));
    return () => {
      if (typeof cancelIdleCallback === "function" && typeof handle === "number") cancelIdleCallback(handle);
    };
  }, []);

  return (
    <div className="deck" aria-label="Five exports: Rust, Python, TypeScript, Go and SQL">
      {CARDS.map((c) => (
        <div
          key={c.label}
          className="deck-card"
          style={{
            left: `${c.x * 100}%`,
            top: `${c.y * 100}%`,
            zIndex: c.depth,
            // Set as a variable so hover can add a lift without rewriting the
            // rotation, which a plain `transform` override would throw away.
            "--turn": `${c.turn}deg`,
          } as React.CSSProperties}
        >
          {c === FRONT || restReady ? (
            <SnippetCanvas snippet={c.snippet} scale="fit-width" maxScale={1.4} label={c.label} />
          ) : null}
        </div>
      ))}
    </div>
  );
}
