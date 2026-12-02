/**
 * One real snippet per language, for the language pages.
 *
 * Each is something a person might genuinely post rather than a hello world:
 * it exercises the grammar's keywords, strings, comments and types, so the
 * example on a language page is an honest demonstration of what that language
 * looks like here. Only languages with a sample worth showing get a page —
 * padding the list with `print("hi")` would make sixty thin pages instead of
 * two dozen useful ones.
 */
export const SAMPLES: Record<string, { file: string; code: string }> = {
  typescript: {
    file: "retry.ts",
    code: `export async function retry<T>(
  work: () => Promise<T>,
  { tries = 3, base = 200 } = {},
): Promise<T> {
  let last: unknown;

  for (let i = 0; i < tries; i++) {
    try {
      return await work();
    } catch (err) {
      last = err;
      // Full jitter, so the herd does not come back together.
      await sleep(Math.random() * base * 2 ** i);
    }
  }

  throw last;
}`,
  },
  javascript: {
    file: "cache.js",
    code: `const cache = new Map();

export function memo(fn, ttl = 60_000) {
  return async (...args) => {
    const key = JSON.stringify(args);
    const hit = cache.get(key);

    if (hit && Date.now() - hit.at < ttl) {
      return hit.value;
    }

    const value = await fn(...args);
    cache.set(key, { value, at: Date.now() });
    return value;
  };
}`,
  },
  tsx: {
    file: "Toast.tsx",
    code: `type Props = { message: string; onClose: () => void };

export function Toast({ message, onClose }: Props) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div role="status" className="toast">
      <p>{message}</p>
      <button onClick={onClose}>Dismiss</button>
    </div>
  );
}`,
  },
  python: {
    file: "retry.py",
    code: `import asyncio
import random


async def retry(work, tries: int = 3, base: float = 0.2):
    """Call work, backing off with full jitter."""
    last: Exception | None = None

    for attempt in range(tries):
        try:
            return await work()
        except Exception as err:
            last = err
            await asyncio.sleep(random.random() * base * 2**attempt)

    raise last`,
  },
  go: {
    file: "retry.go",
    code: `package retry

import (
	"context"
	"math/rand"
	"time"
)

// Do calls work until it succeeds or tries runs out.
func Do(ctx context.Context, tries int, work func() error) error {
	var last error

	for i := 0; i < tries; i++ {
		if err := work(); err == nil {
			return nil
		} else {
			last = err
		}

		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(jitter(i)):
		}
	}

	return last
}`,
  },
  rust: {
    file: "retry.rs",
    code: `use std::time::Duration;

/// Calls \`work\` until it succeeds or \`tries\` runs out.
pub async fn retry<F, Fut, T, E>(tries: u32, mut work: F) -> Result<T, E>
where
    F: FnMut() -> Fut,
    Fut: Future<Output = Result<T, E>>,
{
    let mut last = None;

    for attempt in 0..tries {
        match work().await {
            Ok(value) => return Ok(value),
            Err(err) => {
                last = Some(err);
                tokio::time::sleep(backoff(attempt)).await;
            }
        }
    }

    Err(last.expect("tries must be greater than zero"))
}`,
  },
  java: {
    file: "Retry.java",
    code: `package app.util;

import java.time.Duration;
import java.util.concurrent.Callable;

public final class Retry {
    private final int tries;

    public Retry(int tries) {
        this.tries = tries;
    }

    public <T> T call(Callable<T> work) throws Exception {
        Exception last = null;

        for (int i = 0; i < tries; i++) {
            try {
                return work.call();
            } catch (Exception err) {
                last = err;
                Thread.sleep(backoff(i).toMillis());
            }
        }

        throw last;
    }
}`,
  },
  csharp: {
    file: "Retry.cs",
    code: `using System;
using System.Threading.Tasks;

namespace App.Util;

public static class Retry
{
    public static async Task<T> DoAsync<T>(Func<Task<T>> work, int tries = 3)
    {
        Exception? last = null;

        for (var i = 0; i < tries; i++)
        {
            try
            {
                return await work();
            }
            catch (Exception err)
            {
                last = err;
                await Task.Delay(Backoff(i));
            }
        }

        throw last!;
    }
}`,
  },
  ruby: {
    file: "retry.rb",
    code: `module Retry
  class TooManyAttempts < StandardError; end

  def self.call(tries: 3, base: 0.2)
    last = nil

    tries.times do |attempt|
      begin
        return yield
      rescue StandardError => err
        last = err
        sleep(rand * base * (2**attempt))
      end
    end

    raise last || TooManyAttempts
  end
end`,
  },
  php: {
    file: "Retry.php",
    code: `<?php

namespace App\\Util;

use Throwable;

final class Retry
{
    public function __construct(private int $tries = 3) {}

    public function call(callable $work): mixed
    {
        $last = null;

        for ($i = 0; $i < $this->tries; $i++) {
            try {
                return $work();
            } catch (Throwable $err) {
                $last = $err;
                usleep($this->backoff($i));
            }
        }

        throw $last;
    }
}`,
  },
  swift: {
    file: "Retry.swift",
    code: `import Foundation

func retry<T>(
  tries: Int = 3,
  base: Double = 0.2,
  work: () async throws -> T
) async throws -> T {
  var last: Error?

  for attempt in 0..<tries {
    do {
      return try await work()
    } catch {
      last = error
      let wait = Double.random(in: 0...base) * pow(2, Double(attempt))
      try await Task.sleep(for: .seconds(wait))
    }
  }

  throw last ?? CancellationError()
}`,
  },
  kotlin: {
    file: "Retry.kt",
    code: `package app.util

import kotlinx.coroutines.delay
import kotlin.math.pow

suspend fun <T> retry(
    tries: Int = 3,
    base: Long = 200,
    work: suspend () -> T,
): T {
    var last: Throwable? = null

    repeat(tries) { attempt ->
        try {
            return work()
        } catch (err: Throwable) {
            last = err
            delay((base * 2.0.pow(attempt)).toLong())
        }
    }

    throw last ?: IllegalStateException("tries must be positive")
}`,
  },
  cpp: {
    file: "retry.cpp",
    code: `#include <chrono>
#include <functional>
#include <optional>
#include <thread>

template <typename T>
std::optional<T> retry(std::function<std::optional<T>()> work, int tries = 3) {
  for (int attempt = 0; attempt < tries; ++attempt) {
    if (auto value = work(); value.has_value()) {
      return value;
    }

    std::this_thread::sleep_for(std::chrono::milliseconds(200 << attempt));
  }

  return std::nullopt;
}`,
  },
  c: {
    file: "retry.c",
    code: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int retry(int (*work)(void), int tries) {
  int last = -1;

  for (int attempt = 0; attempt < tries; attempt++) {
    last = work();
    if (last == 0) {
      return 0;
    }

    /* Back off before trying again. */
    usleep(200000 << attempt);
  }

  return last;
}`,
  },
  sql: {
    file: "retention.sql",
    code: `WITH first_seen AS (
  SELECT
    user_id,
    MIN(DATE_TRUNC('week', created_at)) AS cohort
  FROM events
  WHERE created_at >= NOW() - INTERVAL '90 days'
  GROUP BY user_id
)
SELECT
  f.cohort,
  COUNT(DISTINCT e.user_id) AS active,
  COUNT(DISTINCT f.user_id) AS total
FROM first_seen f
LEFT JOIN events e
  ON e.user_id = f.user_id
 AND e.created_at >= f.cohort + INTERVAL '7 days'
GROUP BY f.cohort
ORDER BY f.cohort DESC;`,
  },
  html: {
    file: "index.html",
    code: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Status</title>
  </head>
  <body>
    <main class="page">
      <h1>All systems normal</h1>
      <p>Last checked <time datetime="2026-12-02">today</time>.</p>
    </main>
  </body>
</html>`,
  },
  css: {
    file: "card.css",
    code: `.card {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: 12px;
  background: var(--surface);
}

.card:has(> img) {
  grid-template-columns: 96px 1fr;
}

@media (prefers-reduced-motion: no-preference) {
  .card {
    transition: translate 160ms ease;
  }
}`,
  },
  json: {
    file: "package.json",
    code: `{
  "name": "retry",
  "version": "2.1.0",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "test": "node --test"
  }
}`,
  },
  yaml: {
    file: "deploy.yml",
    code: `name: deploy

on:
  push:
    branches: [main]

jobs:
  ship:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run deploy
        env:
          TOKEN: \${{ secrets.DEPLOY_TOKEN }}`,
  },
  shellscript: {
    file: "deploy.sh",
    code: `#!/usr/bin/env bash
set -euo pipefail

image="registry.example.com/api:$(git rev-parse --short HEAD)"

docker build -t "$image" .
docker push "$image"

kubectl set image deployment/api "api=$image"
kubectl rollout status deployment/api --timeout=120s`,
  },
  docker: {
    file: "Dockerfile",
    code: `FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]`,
  },
  elixir: {
    file: "retry.ex",
    code: `defmodule App.Retry do
  @moduledoc "Calls a function until it succeeds."

  def call(fun, tries \\\\ 3, base \\\\ 200) do
    0..(tries - 1)
    |> Enum.reduce_while({:error, :never_ran}, fn attempt, _acc ->
      case fun.() do
        {:ok, value} ->
          {:halt, {:ok, value}}

        {:error, reason} ->
          Process.sleep(base * 2 ** attempt)
          {:cont, {:error, reason}}
      end
    end)
  end
end`,
  },
  terraform: {
    file: "main.tf",
    code: `resource "aws_s3_bucket" "assets" {
  bucket = "\${var.project}-assets"
}

resource "aws_s3_bucket_versioning" "assets" {
  bucket = aws_s3_bucket.assets.id

  versioning_configuration {
    status = "Enabled"
  }
}

output "bucket_name" {
  value       = aws_s3_bucket.assets.id
  description = "Where built assets are published."
}`,
  },
  graphql: {
    file: "schema.graphql",
    code: `type Query {
  order(id: ID!): Order
  orders(first: Int = 20, after: String): OrderConnection!
}

type Order {
  id: ID!
  placedAt: DateTime!
  total: Money!
  lines: [OrderLine!]!
  customer: Customer
}

type OrderLine {
  sku: String!
  quantity: Int!
  unitPrice: Money!
}`,
  },
};

export const SAMPLE_LANGUAGES = Object.keys(SAMPLES);
