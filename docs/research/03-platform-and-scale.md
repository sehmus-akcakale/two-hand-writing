# Research 03: Platform and scale

Researched 31 December 2026.

**How to read this.** Linked claims come from pages I opened. "Measured" means I ran it on the developer machine. "Assumption" and "our default" are judgements without direct evidence. "Unverified" means not confirmed. No containers were started, so nothing here has been load tested.

## Decisions this supports

| # | Recommendation | Confidence | Evidence |
|---|---|---|---|
| 1 | Build a modular monolith: one web app, one stateless API, one PostgreSQL primary | High | Peak is about 58-232 result writes/s (section 1) |
| 2 | Partition the attempts table by month from day one | High | A regular table cannot be converted later (section 2) |
| 3 | Do not store per-key detail with each attempt; keep running totals | High | Raw JSON adds about 620 GB a year (section 1) |
| 4 | Use Valkey for shared rate limits, not to rescue the database | High | Load does not need it; BSD licence (section 2) |
| 5 | Replace `prom-client` with `@prometheus-io/client` | High | npm marks the old package deprecated (section 6) |
| 6 | Pin TypeScript 6.0.3, not 7.1.2 | High | npm refuses to install 7 with typescript-eslint (section 6) |
| 7 | Use ESLint 10 without `eslint-config-next` | High | Its plugins do not accept ESLint 10 (section 6) |
| 8 | Stay on Node 24 now; plan the move to 26 | Medium | 24 entered maintenance in October 2026 (section 2) |
| 9 | Hash passwords with Node's built-in argon2id | High | OWASP settings, 50 ms measured (section 4) |
| 10 | Cache public HTML and accept a weaker script policy at first | Medium | Next.js nonces switch caching off (section 4) |
| 11 | Never mount the Docker socket into Alloy; use a filtering proxy | High | OWASP and Docker docs (section 5) |

## 1. Capacity model

**Assumptions.** None of these are measured. Peak is 5 times the average.

| Input | Base | High |
|---|---|---|
| Daily users, from 2M monthly | 200,000 (10%) | 400,000 (20%) |
| Finished attempts per daily user | 5 | 10 |
| Private reads per daily user (progress, reviews) | 10 | 10 |
| Public content requests per daily user | 10 | 20 |
| Data per daily user | 650 kB | 800 kB |

**Results.** Per-second figures divide by 86,400. Each attempt is two API calls: start, which stores nothing, and finish.

| Output | Base | High |
|---|---|---|
| Attempts per day | 200k x 5 = 1M | 400k x 10 = 4M |
| Result writes/s, average / peak | 11.6 / 58 | 46 / 232 |
| Private database reads/s, average / peak | 23 / 116 | 46 / 232 |
| All API calls/s, average / peak | 46 / 232 | 139 / 694 |
| Public content requests/s, average / peak | 23 / 116 | 93 / 463 |
| Attempt rows per year | 365M | 1.46B |
| Attempt storage per year at 260 bytes | 95 GB | 380 GB |
| Traffic per day / 30 days | 130 GB / 3.9 TB | 320 GB / 9.6 TB |
| Bandwidth, average / peak | 12 / 60 Mbit/s | 30 / 148 Mbit/s |

The 260 bytes is an estimate: about 90 bytes of columns, a [23-byte row header and 4-byte pointer](https://www.postgresql.org/docs/18/storage-page-layout.html), and three indexes.

**Sanity check.** Monkeytype's [public counter](https://api.monkeytype.com/public/typingStats) shows 977.5M completed tests in total. Our high case would pass that in under a year, so it is a generous ceiling.

**The real cost is per-key statistics.**

- At 40 distinct keys per attempt, one row per key means about 2,300 row updates/s at base peak and 9,300 at high peak.
- One key costs about 41 bytes as JSON. Storing 40 keys on every attempt adds 1.7 kB, or about 620 GB a year at base.
- Keep one compact totals row per user and layout, updated in the same transaction. Stay under about 2 kB, where [PostgreSQL starts compressing or moving values out of line](https://www.postgresql.org/docs/18/storage-toast.html). Do not index the counters, so updates can stay [heap-only](https://www.postgresql.org/docs/18/storage-hot.html).

**Is a monolith enough? Yes.** In a [vendor-run benchmark](https://clickhouse.com/blog/postgresbench.md), a 16-vCPU Amazon RDS instance reached 5,092 write transactions/s on 500 GB. Our high peak of 232 is under 5% of that. The workload differs, so read it as an order of magnitude. Session checks add one primary-key lookup per API call, at most 694/s.

**When to add more.** These thresholds are our defaults; tune them with k6.

| Add | When measured |
|---|---|
| Standby server | At launch, for recovery rather than load |
| Connection pooler | API pools together exceed 80% of `max_connections` |
| Read replica | Primary CPU above 60% for 15 minutes at daily peak, mostly from reads, after index tuning |
| Queue | Finish p95 above 200 ms because of follow-up work, or any call to an outside service such as email. Start with a PostgreSQL table |
| Service split | One module needs its own release cycle or uses over half the API's CPU |
| Sharding | Sustained writes above 50% of what our own database benchmark reaches |

## 2. Verdict per layer

| Layer | Verdict | Alternative and why it loses |
|---|---|---|
| Web | Next.js 16, [in Active LTS](https://nextjs.org/support-policy) | Vite single-page app: simpler, but lesson pages want server-rendered HTML for search and first paint (judgement) |
| API | Fastify 5 | Next.js route handlers: one container fewer, but the API could not scale or fail separately (judgement). Fastify 6 is only a [release candidate](https://registry.npmjs.org/fastify) |
| Database | PostgreSQL 18.7 | MySQL 8.4: partitioned InnoDB tables [cannot use foreign keys](https://dev.mysql.com/doc/refman/8.4/en/partitioning-limitations.html) |
| Cache | Valkey 9.2 | Redis 8.12: works, but the licence is more complex |
| Edge | nginx 1.30 | Caddy: response caching is an [add-on needing a custom build](https://github.com/caddyserver/cache-handler) |
| Sessions | Random token in a cookie, hash stored in PostgreSQL | JWT: [logout and revocation are hard](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html); OWASP prefers opaque server-side sessions |

**Node.** Version 24 has been in [maintenance since 20 October 2026](https://github.com/nodejs/Release#release-schedule) and ends on 30 April 2028. Version 26 is Active LTS until October 2027. Node 24 is fine for the first release because it is installed locally (24.22.1). Test on 26 in CI.

**Redis or Valkey.** Redis 8 offers [three licences](https://redis.io/legal/licenses/): RSALv2, SSPLv1 or AGPLv3. Only AGPLv3 is open source, and it is copyleft. Valkey is [BSD 3-clause](https://github.com/valkey-io/valkey/blob/unstable/COPYING). If Valkey is down, the site should keep working with nginx limits only.

**PostgreSQL 18, not 19.** Version 19.0 came out on [19 November 2026](https://www.postgresql.org/docs/19/release-19.html), and the metrics exporter is [tested only up to 18](https://github.com/prometheus-community/postgres_exporter#readme).

**Partitioning rules that matter here**

- A primary key or unique constraint [must include every partition key column](https://www.postgresql.org/docs/18/ddl-partitioning.html).
- The same page says a regular table cannot be turned into a partitioned one. Its rule of thumb is to partition once a table outgrows the server's memory. At 260 bytes a row, attempts pass 32 GB in about 4 months at base.
- `uuidv7()` is built in [from version 18](https://www.postgresql.org/docs/18/functions-uuid.html); [version 17](https://www.postgresql.org/docs/17/functions-uuid.html) has no such function. Node 24 has [`crypto.randomUUIDv7()`](https://nodejs.org/docs/latest-v24.x/api/crypto.md).

**Suggested design.** The API creates a UUIDv7 attempt id inside the signed start ticket. Use `PRIMARY KEY (id)` with `PARTITION BY RANGE (id)` and monthly bounds. The id is the partition key, so uniqueness holds everywhere and retries are safe. Update totals only when the insert added a row. This follows from the documentation, but I have not run it. Queries by date must also filter on id.

## 3. HTTP caching

| Response | Cache-Control |
|---|---|
| `/_next/static/*` | `public, max-age=31536000, immutable` ([set by Next.js](https://nextjs.org/docs/app/guides/cdn-caching)) |
| Public pages | `s-maxage` plus `stale-while-revalidate` (set by Next.js for timed revalidation) |
| Lesson content at a versioned URL | `public, max-age=31536000, immutable` |
| Catalogue and unversioned content | `public, max-age=60, s-maxage=300, stale-while-revalidate=86400, stale-if-error=86400`, plus `ETag` |
| Anything about a user, and all writes | `private, no-store` |
| Server errors | `no-store` |

The timings are our defaults. [`immutable`](https://www.rfc-editor.org/rfc/rfc8246.txt) tells browsers to skip revalidation, so use it only when new content gets a new URL. [`stale-while-revalidate`](https://www.rfc-editor.org/rfc/rfc5861.txt) serves the old copy while refreshing.

**Keeping user data out of cached HTML**

1. Public pages render the signed-out view and never read cookies. The browser then calls `/me`.
2. nginx removes the `Cookie` header before passing on public page requests.
3. nginx [does not cache responses that set a cookie](https://nginx.org/en/docs/http/ngx_http_proxy_module.html). Never override that.
4. A CI test fetches each public page with and without a session and requires identical output.

Keep the `_rsc` query parameter in the cache key, because it [separates HTML from navigation data](https://nextjs.org/docs/app/guides/cdn-caching). Turn on `proxy_cache_lock` and `proxy_cache_background_update`; both are off by default.

**What a CDN adds.** Our peak of 60-148 Mbit/s does not need one for capacity. It helps with distance, spikes and attacks. Clearing the Next.js cache does not clear the CDN, so a content release must purge both.

## 4. Security baseline

**Sessions.** Use `__Host-` cookies with `Secure`, `HttpOnly`, `SameSite=Strict` and `Path=/`, which is [OWASP's recommended form](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Strict suits us because cached pages hold no user data. Use a 256-bit random token (OWASP asks for at least 128) and store only its hash. A 30-day session is our default. OWASP's usual idle limit is 15-30 minutes, so record the reason.

**CSRF.** Reject writes whose `Sec-Fetch-Site` is not `same-origin`, and [fall back to checking `Origin`](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). OWASP calls the fallback mandatory and treats SameSite as an extra layer only.

**Passwords.** [OWASP minimums](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html):

| Algorithm | Settings | Measured median, Ryzen 7 4700U |
|---|---|---|
| argon2id (use this) | 19 MiB memory, 2 passes, 1 lane | 50 ms |
| scrypt (fallback) | N=2^17, r=8, p=1 (128 MiB) | 409 ms |

Node has had [argon2 built in since 24.7.0](https://nodejs.org/docs/latest-v24.x/api/crypto.md), so no native package is needed. Use the async form and cap concurrent hashes. With 30-day sessions, logins peak near 4/s, or about 0.2 of a CPU core.

**Rate limits (our defaults).** Login: 5 a minute per account and 20 per IP. Registration: 5 an hour per IP. Finish: 30 a minute per user. Everything else: 300 a minute per IP. OWASP says to [count failed logins by account, not by IP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

**Content Security Policy.** There is a real conflict here:

- Nonces [force every page to render per request](https://nextjs.org/docs/app/guides/content-security-policy) and turn off static pages and CDN caching.
- Without nonces, Next.js documents `script-src 'self' 'unsafe-inline'`, which [defeats much of the purpose of a CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy).
- Hash-based integrity keeps caching, but is still experimental.

Recommendation: launch with cached pages and the second option. Lock down every other directive, load no third-party scripts, and ban `dangerouslySetInnerHTML` in lint. Trial the hash option in report-only mode. If user-written content is ever shown to others, switch to nonces.

**Containers.** Follow the [OWASP Docker rules](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html): non-root user, `cap_drop: ALL`, `no-new-privileges`, `read_only: true` with a `tmpfs`, and memory, CPU and process limits. Pass secrets as files. Bind Grafana and Prometheus to `127.0.0.1`.

**Dependencies**

- Install with `npm ci --ignore-scripts` and set [`min-release-age`](https://docs.npmjs.com/cli/v11/using-npm/config) to 7 days. Allow exceptions for urgent fixes.
- Run `npm audit` and an image scan in CI.
- Pin GitHub Actions to commit hashes. In March 2026 attackers [replaced 76 of 77 `trivy-action` tags](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23) with credential-stealing code.

## 5. Observability

| Area | Signals |
|---|---|
| API (RED) | Request rate, errors and duration by route template |
| Resources (USE) | CPU, memory, event-loop delay, connection pool use and waits, disk, cache memory |
| Product | Attempts started, finished and rejected; sign-ups; by lesson kind and stage |
| Browser | [LCP, INP and CLS at the 75th percentile](https://web.dev/articles/vitals) (targets 2.5 s, 200 ms, 0.1); JavaScript errors by route group |

**Label rules.** Prometheus says [never use user IDs, emails or other unbounded values](https://prometheus.io/docs/practices/naming/) as labels. It also suggests [rethinking any metric that could pass 100 combinations](https://prometheus.io/docs/practices/instrumentation/). Use the route template, never the raw URL. In Loki, label only service and environment. Put the request id in [structured metadata](https://grafana.com/docs/loki/latest/get-started/labels/cardinality/).

**Log fields.** `time`, `level`, `service`, `version`, `env`, `request_id`, `route`, `method`, `status`, `duration_ms`, `error_code`. nginx creates the request id and overwrites any value sent by the client, because Fastify [does not validate that header](https://fastify.dev/docs/latest/Reference/Logging/).

**Never log** passwords, cookies, session or attempt tickets, `Authorization` headers, email addresses, connection strings, request bodies, or typed text and key timings. Most of this follows [OWASP's list](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html); typed text and timings are our addition. Enforce it with [pino redaction](https://github.com/pinojs/pino/blob/main/docs/redaction.md) and a test.

**Retention (our defaults).** Logs: 14 days in production, 3 locally. At 500 bytes a line, base traffic makes about 2 GB a day before compression. Loki [keeps logs forever](https://grafana.com/docs/loki/latest/operations/storage/retention/) unless retention is switched on. Metrics: 15 days, about 1.7 GB for 10,000 series every 15 seconds at [2 bytes a sample](https://prometheus.io/docs/prometheus/latest/storage/).

**SLO.** 99.9% of API requests succeed over 30 days, which allows 43 minutes of full outage. Second target (our default): 99% of finish calls complete within 300 ms. Alerts use [Google's recommended values](https://sre.google/workbook/alerting-on-slos/):

| Severity | Long / short window | Burn rate | Budget used |
|---|---|---|---|
| Page | 1 hour / 5 minutes | 14.4 | 2% |
| Page | 6 hours / 30 minutes | 6 | 5% |
| Ticket | 3 days / 6 hours | 1 | 10% |

Google warns that low traffic makes these noisy, so require a minimum request count.

**Promtail is finished.** It reached [end of life on 2 March 2026](https://grafana.com/docs/loki/latest/send-data/promtail/). Alloy is the replacement.

**Collecting container logs safely**

- Access to the Docker socket [equals root on the host](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html), and mounting it read-only does not help.
- Reading Docker's log files directly is also [discouraged by Docker](https://docs.docker.com/engine/logging/drivers/json-file/).
- **Local default:** put [`wollomatic/socket-proxy`](https://github.com/wollomatic/socket-proxy) on a private network, allow only the `GET` paths Alloy needs, and point [`loki.source.docker`](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/) at it. The exact path list is unverified. Container details can still expose environment variables, so pass secrets as files.
- **Without any socket access:** Docker's [syslog driver](https://docs.docker.com/engine/logging/drivers/syslog/) can send to [`loki.source.syslog`](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.syslog/). Messages are limited to 8,192 bytes by default.

## 6. Versions to pin

**How these were verified, on 31 December 2026**

- **npm:** the `latest` tag from `registry.npmjs.org/<package>`, except where noted. This exact set resolved with no peer conflicts using `npm install --dry-run`, and npm's bulk advisory endpoint listed no known vulnerabilities for any of it. Every pin is at least 7 days old.
- **Docker:** each exact tag from `hub.docker.com/v2/repositories/<image>/tags/<tag>`. Sizes are compressed, amd64.
- **Support dates:** [endoflife.date](https://endoflife.date), checked against the vendor where linked.

| npm package | Pin | Note |
|---|---|---|
| next, @next/eslint-plugin-next | 16.5.3 | |
| react, react-dom | 19.3.1 | |
| fastify | 5.12.10 | |
| @fastify/rate-limit, helmet, cookie | 11.3.1, 13.2.1, 11.1.6 | |
| zod | 4.6.7 | |
| fastify-type-provider-zod, @fastify/swagger | 7.0.0, 9.10.0 | |
| openapi-types | 12.1.3 | Latest is 13.1.1, which `fastify-type-provider-zod` rejects |
| pg | 8.23.1 | |
| ioredis | 6.2.0 | Not `redis` 6.4.0; see below |
| pino | 10.4.0 | |
| @prometheus-io/client | 0.16.1 | Replaces `prom-client` 15.1.3 |
| web-vitals | 6.2.3 | |
| typescript | 6.0.3 | Latest is 7.1.2; see below |
| vitest, vite | 5.1.2, 8.4.6 | |
| @playwright/test | 1.66.1 | |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | |
| eslint | 10.17.0 | |
| typescript-eslint | 8.77.0 | Latest, 8.79.0, was 3 days old |
| eslint-plugin-react-hooks | 7.1.1 | |
| @types/node | 24.19.5 | Matches Node 24, not the latest |

| Docker image | Pin | Size | Note |
|---|---|---|---|
| node | 24.24.0-alpine3.25 | 63 MB | |
| postgres | 18.7-alpine3.25 | 123 MB | Mount `/var/lib/postgresql`; [the path changed in 18](https://hub.docker.com/_/postgres) |
| valkey/valkey | 9.2.2-alpine | 22 MB | |
| nginx | 1.30.9-alpine-slim | 8 MB | |
| prom/prometheus | v3.13.7-distroless | 106 MB | LTS until July 2027; 3.17 ends in January |
| prom/alertmanager | v0.35.1 | 44 MB | |
| grafana/grafana | 13.4.1 | 517 MB | Not `-slim`; see below |
| grafana/loki | 3.7.11 | 50 MB | |
| grafana/alloy | v1.23.0-distroless | 153 MB | |
| prometheuscommunity/postgres-exporter | v0.21.1 | 13 MB | |
| oliver006/redis_exporter | v1.101.1 | 5 MB | Valkey 9.2 support unverified |
| wollomatic/socket-proxy | 1.14.0 | 6 MB | |
| grafana/k6 | 2.4.0 | 36 MB | Run on demand |

The total is about 1.15 GB compressed. Unpacked size is unverified; allow several GB, plus build cache.

**Known conflicts and traps**

- **TypeScript 7.** typescript-eslint [accepts only versions below 6.1](https://typescript-eslint.io/users/dependency-versions/). The dry run with 7.1.2 failed with `ERESOLVE`.
- **ESLint 10.** `eslint-config-next` pulls in the react, import and jsx-a11y plugins, whose [declared ranges stop at ESLint 9](https://registry.npmjs.org/eslint-plugin-react). The [compatibility issue is still open](https://github.com/jsx-eslint/eslint-plugin-react/issues/3977). ESLint 9 is not a way out: it [reached end of life in August 2026](https://eslint.org/version-support/). Use the Next.js, hooks and TypeScript plugins directly.
- **prom-client.** The project moved to the Prometheus organisation and [was renamed](https://github.com/prometheus/client_js/blob/master/CHANGELOG.md). The new package is below 1.0, and more breaking changes are listed as unreleased. Pin it exactly.
- **Redis client.** `@fastify/rate-limit` [requires ioredis](https://github.com/fastify/fastify-rate-limit#readme), although ioredis itself [recommends `redis` for new projects](https://github.com/redis/ioredis#readme). Valkey says [Redis 7.2 clients work](https://valkey.io/clients/).
- **Grafana slim.** Slim images [leave out the bundled plugins](https://grafana.com/docs/grafana/latest/setup-grafana/configure-docker/). In 13.4.1 those [include the Prometheus and Loki data sources](https://github.com/Aiden-HQ/AidenHQ/pull/5543) (third-party report).
- **nginx-unprivileged.** Its newest stable build is 1.30.6. [Security fixes landed in 1.30.7, 1.30.8 and 1.30.9](https://nginx.org/en/security_advisories.html), so run the official image as a non-root user instead.
- **Local Docker.** The machine runs Docker 27.1.1. The 27 line [ended support in May 2025](https://endoflife.date/docker-engine); 29 is current. Update it.
