# Architecture

How Two-Hand Writing is built, and why. Decisions have their own records in [adr/](adr/); the evidence is in [research/](research/).

## The product in one paragraph

You pick something you want to learn. The site explains it, then shows it as faint "shadow" text that you type over. Copying alone probably does not teach much ([research 01](research/01-learning-and-product.md)), so the shadow is only the first of three stages: **shadow** (everything visible), **gaps** (about half the words hidden) and **recall** (nothing visible). Exercises you pass come back for review after 1, 3, 7, 21 and 60 days. An on-screen keyboard shows which hand and finger types the next key.

## System

```mermaid
flowchart LR
  browser([Browser<br/>typing engine runs here])
  subgraph edge[Edge]
    nginx[nginx<br/>routing, page cache, limits]
  end
  subgraph app[Application, stateless]
    web[web<br/>Next.js]
    api[api<br/>Fastify]
  end
  subgraph data[Data]
    pg[(PostgreSQL 18<br/>source of truth)]
    valkey[(Valkey<br/>shared rate limits)]
  end
  jobs[migrate + import job<br/>runs once per release]
  content[/content/ in git/]

  browser --> nginx
  nginx -->|pages| web
  nginx -->|/api| api
  web -->|public content| api
  api --> pg
  api -.->|optional| valkey
  content --> jobs --> pg
```

| Part       | Job                                                                                              | Can it be scaled out?              |
| ---------- | ------------------------------------------------------------------------------------------------ | ---------------------------------- |
| Browser    | Runs every keystroke. Nothing is sent while typing.                                              |                                    |
| nginx      | One public port. Caches public pages. Creates the request id.                                    | Yes; a CDN can replace or front it |
| web        | Renders pages. Holds no state and never reads cookies.                                           | Yes                                |
| api        | All business rules. Holds no state apart from a short content cache.                             | Yes                                |
| PostgreSQL | Everything that must not be lost.                                                                | Standby first, then read replicas  |
| Valkey     | Counters shared by API copies. If it is down, requests are allowed and nginx limits still apply. | Not needed                         |

## Code

```text
packages/typing-engine    Pure TypeScript: typing session, metrics, layouts, stages, review schedule
packages/content-schema   Lesson model, kind registry, content compiler
packages/contracts        Request and response schemas shared by api and web
apps/api                  Fastify API, SQL migrations, import and maintenance jobs
apps/web                  Next.js site
content/                  Lessons as files, one folder per pack, each with its own licence
infra/                    nginx, Prometheus, Loki, Alloy, Grafana configuration
load/                     k6 load tests
scripts/                  Content checks
```

Dependencies point one way: `typing-engine` <- `content-schema` <- `contracts` <- `apps`. The engine knows nothing about lessons, HTTP or React.

## Adding other kinds of content

This is the main design goal. Every lesson has the same generic part, and one part that belongs to its kind:

```text
Pack       licence, attribution, lesson order
  Lesson     slug, title, difficulty, tags, references, kind
    brief      checked by the kind's own schema: what the learner reads
    exercises  id, label, format (code | prose), language, direction, text
      segments   line range, title, note: explanations shown while typing
```

A kind can also build its exercises from the brief. A vocabulary lesson is only a word list, and the compiler makes the texts to type from it.

The engine, the API and the database only use the generic part. A new kind needs one schema file, one line in the registry and one React component. There are three so far: `typing-drill`, `code-problem` and `vocabulary`. See [adding-content.md](adding-content.md) and [ADR 0002](adr/0002-content-packs-and-kinds.md).

## One attempt, start to finish

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as api
  participant P as PostgreSQL
  B->>A: first key: POST /v1/attempts (lesson, exercise, revision, stage)
  A->>P: create a guest and session if there is none
  A-->>B: signed ticket with attempt id and start time
  Note over B: typing happens offline
  B->>A: POST /v1/attempts/{id}/finish (ticket + counts)
  A->>A: check signature, owner, elapsed time, counts
  A->>P: one transaction: attempt, progress, key totals, daily activity
  A-->>B: speed, accuracy, next stage, review date
```

- **Safe to retry.** The attempt id is in the ticket and is the primary key. A second finish returns the stored result and changes no totals.
- **Hard to fake, not impossible.** The server recomputes speed and accuracy, and rejects times longer than really passed, counts that don't add up, and speeds above 350 words per minute. A determined person can still cheat; there are no leaderboards to win.
- **Works without the API.** If start or finish fails, the learner keeps typing and sees the result calculated in the browser, marked as not saved.

## API

Base path `/api/v1` from the browser. Schemas live in `packages/contracts`; the OpenAPI document is generated from them.

| Method and path                                                            | Who                                        | Caching                                        |
| -------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------- |
| `GET /packs`, `GET /lessons`, `GET /lessons/{slug}`                        | Everyone                                   | Public, 60 s in browsers, 5 min shared, `ETag` |
| `POST /attempts`                                                           | Everyone; starts a guest session           | Never                                          |
| `POST /attempts/{id}/finish`                                               | Session that started it                    | Never                                          |
| `GET /me`                                                                  | Everyone; `status: none` without a session | Never                                          |
| `PATCH /me/preferences`, `GET /me/progress`, `GET /me/stats`, `DELETE /me` | Session                                    | Never                                          |
| `POST /auth/register`, `/auth/login`, `/auth/logout`                       | Everyone                                   | Never                                          |
| `POST /telemetry`                                                          | Everyone                                   | Never                                          |

Errors always look like `{ "error": { "code", "message", "requestId", "fields?" } }`.

Not reachable from outside: `/healthz` (process is alive), `/readyz` (database answers) and `:9464/metrics`.

## Data

The schema with comments is [0001_init.sql](../apps/api/migrations/0001_init.sql).

| Table                                                 | Rows grow with                    | Notes                                                                                            |
| ----------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| `packs`, `lessons`, `exercises`, `exercise_revisions` | Content                           | Written only by the import job. Old text revisions are kept as hashes, so results stay traceable |
| `users`, `sessions`                                   | People                            | Guests are users without an email. Session tokens are stored hashed                              |
| `attempts`                                            | Practice, about 1-4 million a day | Partitioned by month on a UUIDv7 key                                                             |
| `exercise_progress`                                   | People x exercises                | Best results, stage and review date                                                              |
| `key_totals`                                          | People x layouts                  | One compact row, not one per key                                                                 |
| `daily_activity`                                      | People x active days              | Totals, streak and the progress chart                                                            |

The API connects as `thw_app`, which cannot change the schema or delete attempts.

## Scale: 2 million monthly users

Full arithmetic in [research 03](research/03-platform-and-scale.md). These are estimates from assumptions, not measurements.

|                                          | Base      | High      |
| ---------------------------------------- | --------- | --------- |
| Daily users                              | 200,000   | 400,000   |
| Finished attempts a day                  | 1 million | 4 million |
| Result writes per second, average / peak | 12 / 58   | 46 / 232  |
| All API calls per second at peak         | 232       | 694       |
| Attempt storage per year                 | 95 GB     | 380 GB    |

Why this works with one database and one API codebase:

1. Typing never touches the server. An attempt is two small calls.
2. Public pages are the same for everyone, so the edge answers most page requests.
3. Per-key statistics are one row update per attempt instead of about 40.
4. `web` and `api` hold no state: add copies.

**What to add, and when** (measure first):

| Signal                                                                              | Then                                                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Launch                                                                              | Managed PostgreSQL with a standby and tested backups; a CDN in front of nginx |
| API pools use over 80% of `max_connections`                                         | Connection pooler                                                             |
| Database CPU over 60% for 15 minutes, mostly reads                                  | Read replica for `/me/*`                                                      |
| Finish p95 over 200 ms because of follow-up work, or any call to an outside service | Queue, starting with a PostgreSQL table                                       |
| One module uses over half the API's CPU                                             | Split that module out                                                         |

## Caching

| Response             | Rule                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Hashed assets        | One year, immutable                                                                                                     |
| Pages                | nginx keeps them for 60 s and serves the old copy while refreshing or when `web` is down. A CDN may keep them for 5 min |
| Public API responses | 60 s in browsers, 5 min shared, revalidated by `ETag`                                                                   |
| Personal API answers | `private, no-store`                                                                                                     |

`/progress` and `/account` are cached like all other pages. Rendering them for every visitor used most of the CPU in the load test. Personal data never enters a page: `web` does not read cookies, nginx removes them before passing the request on, and the browser loads `/me` separately. An end-to-end test compares pages with and without a session.

## Security

| Risk                | Defence                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stolen session      | Random 256-bit token, stored as a hash; `HttpOnly`, `SameSite=Lax`, and `Secure` with the `__Host-` prefix on HTTPS                                                                                    |
| Cross-site requests | Writes need `Sec-Fetch-Site: same-origin` or a matching `Origin`, and a JSON body                                                                                                                      |
| Password theft      | argon2id with OWASP's minimum settings (19 MiB, 2 passes), at most 4 hashes at once per API copy                                                                                                       |
| Password guessing   | Limits per account and per address                                                                                                                                                                     |
| Script injection    | React escaping, no raw HTML (lint rule), Content-Security-Policy. Inline scripts stay allowed because Next.js needs them on cached pages ([ADR 0006](adr/0006-render-on-request-cache-at-the-edge.md)) |
| Injection into SQL  | Parameters only                                                                                                                                                                                        |
| Leaks through logs  | Cookies, tickets, emails, bodies and typed text are never logged; a test checks it                                                                                                                     |
| Container escape    | Non-root, read-only file system, no capabilities, no Docker socket in collectors                                                                                                                       |
| Bad dependencies    | Exact versions, lockfile, audit in CI, actions pinned to commits                                                                                                                                       |

Known gaps: no email verification and no password reset, because both need an email provider. Practice done as a guest moves into a new account but not into an existing one.

## Observability

Details and runbook: [operations.md](operations.md).

- **Metrics.** Prometheus reads the API, the web app, PostgreSQL, Valkey and the collectors. Labels never contain user data or raw URLs.
- **Logs.** Every service writes JSON to standard output. Alloy sends it to Loki.
- **One id per request.** nginx creates it. It is in every log line, in the `X-Request-Id` header and in every error message, so a user's screenshot leads to the exact log lines.
- **Targets.** 99.9% of API requests succeed over 30 days. 99% of finish calls take under 300 ms. Alerts follow the speed at which the error budget is used.

## Metrics shown to learners

| Metric      | Definition                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Speed (WPM) | Characters of the finished text / 5 / minutes. Filled-in indentation does not count              |
| Raw speed   | All key presses / 5 / minutes                                                                    |
| Accuracy    | Correct key presses / all key presses. A corrected mistake stays a mistake                       |
| Consistency | 100 x (1 - tanh(c + c³/3 + c⁵/5)), where c = standard deviation / mean of key presses per second |
| Time        | From the first to the last key. A pause counts as at most 5 seconds                              |
| Pass        | At least 95% accuracy and at most one hint per 100 characters                                    |

## What fails, and what happens

| Failure                 | Effect                                                                           |
| ----------------------- | -------------------------------------------------------------------------------- |
| `web` down              | nginx serves cached pages                                                        |
| `api` down              | Cached pages still work. Typing works. Results are shown but marked as not saved |
| PostgreSQL down         | Same as above; `/readyz` fails, so the load balancer stops sending traffic       |
| Valkey down             | Shared limits are off; nginx limits stay                                         |
| Loki or Prometheus down | No effect on learners                                                            |

## Where each requirement is met

| Requirement                              | Decision                                                                                                                                                                                           | Code                                                      | Check                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- |
| Teach typing with two hands              | [0009](adr/0009-from-shadow-to-recall.md)                                                                                                                                                          | `typing-engine/src/layouts.ts`, `content/two-hand-basics` | Layout tests                                 |
| Learn by typing over shadow text         | [0009](adr/0009-from-shadow-to-recall.md)                                                                                                                                                          | `typing-engine/src/session.ts`, `mask.ts`                 | Engine and end-to-end tests                  |
| Start with coding problems and solutions | [0003](adr/0003-original-content-only.md)                                                                                                                                                          | `content/interview-patterns`                              | `npm run content:verify` runs every solution |
| Easy to add other content                | [0002](adr/0002-content-packs-and-kinds.md)                                                                                                                                                        | `content-schema/src/kinds`                                | "extensibility" test                         |
| Ready for 2 million users                | [0001](adr/0001-modular-monolith.md), [0004](adr/0004-signed-tickets-and-partitioned-attempts.md), [0005](adr/0005-compact-key-totals.md), [0006](adr/0006-render-on-request-cache-at-the-edge.md) | `apps/api`, `infra/nginx`                                 | `load/`                                      |
| Docker                                   | [0008](adr/0008-observability-and-containers.md)                                                                                                                                                   | `compose.yaml`, Dockerfiles                               | CI builds the images                         |
| Monitoring and logging                   | [0008](adr/0008-observability-and-containers.md)                                                                                                                                                   | `infra/`                                                  | [operations.md](operations.md)               |
| Traceable                                | [0002](adr/0002-content-packs-and-kinds.md)                                                                                                                                                        | Content hashes, `content_imports`, request ids            | Commit history                               |
