# Continuous integration

One workflow, three stages, in order. Each stage only runs if the one before
it passed, so nothing reaches the domain that has not compiled and been driven
in a real browser first.

| Stage | What it answers | Runs on |
|---|---|---|
| **build** | Does it typecheck, lint and build? | every push and pull request |
| **verify** | Does the *built* site behave? | every push and pull request |
| **deploy** | — | pushes to `main` only |

## Why the artefact is passed between jobs

`build` uploads `out/`, and both later jobs download it rather than rebuilding.
It costs a minute of upload, and it buys the property that matters: the bytes
the suites passed against are the bytes that get deployed. A job that rebuilds
is testing one artefact and shipping another.

## The suites

Each runs as its own step so a red tick names the thing that broke without
anyone reading a log.

- **sweep** — renders 232 permutations and measures the result in Chromium:
  nothing out of frame, no overlapping chrome, no negative geometry.
- **smoke** — the export path and the share-link codec.
- **audit** — 34 checks that every control actually changes the picture.
- **drive** — typing, formatting, line marks, keyboard behaviour, saving.
- **listbox** — the pickers from the keyboard alone, including the filter.

On a failure, everything the suites rendered is uploaded as `failure-renders`.
Looking at those is almost always faster than reading the log.

## Before deploys will run

Two repository secrets, under **Settings → Secrets and variables → Actions**:

| Secret | Where it comes from |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → **Edit Cloudflare Workers** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID in the right-hand column |

Until both exist the deploy job **skips rather than fails**, and says which one
is missing. A workflow that goes red because a secret has not been created yet
teaches everybody to ignore the red tick.

The token is the one credential that can change the live site, so it is scoped
to Workers and nothing else.
