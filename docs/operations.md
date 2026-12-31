# Operations

How to run the site, what to do when an alert arrives, and how to get data back.

Every command here was run on 31 December 2026 on Windows 11 with Docker Desktop 27, unless it says **not tested**. The commands are for Bash. On Windows use Git Bash, not PowerShell: `>` in PowerShell damages backup files.

- [Start, stop, look](#start-stop-look)
- [Release a new version](#release-a-new-version)
- [Back up and restore](#back-up-and-restore)
- [Change a secret](#change-a-secret)
- [Move to a new major version of PostgreSQL](#move-to-a-new-major-version-of-postgresql)
- [Alerts](#alerts)
- [Load tests and capacity](#load-tests-and-capacity)
- [Before real users come](#before-real-users-come)

## Start, stop, look

```bash
npm run setup                                              # once: .env and secret files
docker compose up -d --build                               # the site
docker compose --profile monitoring up -d --build --wait   # the site and monitoring
docker compose --profile monitoring down                   # stop; the data stays
```

`down -v` also deletes the database.

| What       | Where                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| Site       | http://localhost:8080                                                                                           |
| Grafana    | http://localhost:3001, user `admin`, password in `infra/secrets/grafana_admin_password`                         |
| Prometheus | http://localhost:9091, alerts under `/alerts`                                                                   |
| Settings   | `.env`, explained in [`.env.example`](../.env.example); everything else in [configuration.md](configuration.md) |

Grafana has three dashboards: service health, learning, and logs. Changes made in the browser are lost on restart. To keep one, export it to `infra/grafana/dashboards/`.

The Learning dashboard shows which commit the lessons came from. It says "unknown" unless the images were built with `GIT_COMMIT=$(git rev-parse --short HEAD) docker compose build`. The commit is stored when lessons change, so an old "unknown" stays until the next change to a lesson.

### Find one request

Every error message shows a request id. It is also in the `X-Request-Id` header.

```bash
docker compose logs --no-log-prefix nginx web api | grep <request id>
```

Or type the id into the logs dashboard. Loki keeps logs for 72 hours.

### Run more copies

```bash
docker compose up -d --no-build --no-recreate --wait --scale api=3 --scale web=3
```

nginx finds new copies within 5 seconds. `docker compose up -d --no-build --no-recreate` goes back to two of each. Every API copy opens up to 10 database connections, and PostgreSQL allows 80.

### What a restart loses

| Restarted            | Lost                                                                    |
| -------------------- | ----------------------------------------------------------------------- |
| `nginx`              | The page cache. Until it fills again, pages need `web`                  |
| `valkey`             | The counters of the rate limits. Everyone starts at zero                |
| `api`, `web`         | Nothing                                                                 |
| `postgres`           | Nothing, but the API answers with errors until it is back               |
| `grafana`            | Changes made in the browser                                             |
| `loki`, `prometheus` | Nothing; there is a gap in the metrics for the time Prometheus was away |

### Check the configuration

```bash
bash infra/check.sh
```

It checks Compose, nginx, Prometheus, the alert rules and their tests, Alertmanager, Loki and Alloy, each with its own program. CI runs the same script.

## Release a new version

```bash
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose build
bash infra/release.sh
```

The script updates the database and the lessons, then replaces the copies of `api` and `web` one at a time. In two test releases, 2 of 4,131 requests failed. Compose cannot take a copy out of service before it stops it, so a few failures remain possible.

`docker compose up -d` also works, but it replaces everything at once. The site was away for about 5 seconds in the test.

A release changes the database first, while the old version still runs. So a migration must never remove or rename something that the old version uses. To go back, check out the old commit and release it. Migrations are not undone.

Changes to files in `infra/nginx` need `docker compose up -d --no-deps --force-recreate nginx`, which takes the site down for a few seconds.

## Back up and restore

**Nothing makes backups on its own yet.** A backup holds email addresses and password hashes: store it encrypted and away from this machine.

```bash
mkdir -p ../thw-backups
docker compose exec -T postgres pg_dump -U thw_owner -d thw --format=custom > ../thw-backups/thw.dump
```

The site keeps running. About 123,000 rows took 1.4 seconds and 4.6 MB.

### Restore

This puts the backup next to the current database and then swaps the two. The site is down only between `stop` and `up`.

```bash
docker compose exec -T postgres createdb -U thw_owner thw_restored
docker compose exec -T postgres pg_restore -U thw_owner -d thw_restored \
  --single-transaction --exit-on-error < ../thw-backups/thw.dump

docker compose stop api web
docker compose exec -T postgres psql -U thw_owner -d postgres < infra/postgres/swap-databases.sql
docker compose up -d --no-build --wait
```

Check the site. The old data is still there as `thw_before_restore`. When you are sure:

```bash
docker compose exec -T postgres dropdb -U thw_owner thw_before_restore
```

Do not use `pg_restore --clean` on the running database. It fails, because `attempts` is split into monthly partitions.

After this restore, a checksum of each of the 16 tables was the same as at the time of the backup. On an empty server, create the role first with `createuser -U thw_owner thw_app`.

## Change a secret

`npm run setup` creates only the files that are missing. So delete a file and run it again to get a new password.

**Database passwords.** All three at once:

```bash
rm infra/secrets/postgres_*_password
npm run setup
docker compose up -d --no-build --no-deps --force-recreate --wait postgres
docker compose exec -T postgres psql -U thw_owner -d thw -q -f /etc/postgresql/set-passwords.sql
docker compose --profile monitoring up -d --no-build --no-deps --force-recreate postgres-exporter
bash infra/release.sh
```

The API answers with errors while PostgreSQL restarts. Old API copies may fail to open new connections until the script has replaced them.

**Ticket secret.** It signs the running exercises. Put a new one in front and keep the old one, so that nobody loses a result:

```bash
printf '%s,%s' "$(openssl rand -hex 32)" "$(cat infra/secrets/ticket_secrets)" > infra/secrets/ticket_secrets.new
mv infra/secrets/ticket_secrets.new infra/secrets/ticket_secrets
bash infra/release.sh
```

Tickets are valid for 24 hours. A day later, remove the old one:

```bash
printf '%s' "$(cut -d, -f1 infra/secrets/ticket_secrets)" > infra/secrets/ticket_secrets.new
mv infra/secrets/ticket_secrets.new infra/secrets/ticket_secrets
bash infra/release.sh
```

If the secret was stolen, do not keep the old one: delete the file, run `npm run setup` and then the script. Exercises that are running at that moment cannot be saved.

**Grafana.**

```bash
rm infra/secrets/grafana_admin_password
npm run setup
docker compose --profile monitoring up -d --no-build --no-deps --force-recreate grafana
```

## Move to a new major version of PostgreSQL

A new major version cannot read the old data files. It does not say so: it starts with an **empty database** in a new folder of the same volume, and the site looks as if everyone's progress is gone. CI cannot notice this, so Dependabot leaves these versions out.

The steps were rehearsed on a separate server with version 18 and a new data folder. They have **not been tested** with a real newer version.

1. Read the release notes. Check that the settings in `infra/postgres/postgresql.conf` still exist.
2. Stop writing, then make the backup. The order matters: results saved after the backup would be lost.

   ```bash
   docker compose stop nginx api web
   mkdir -p ../thw-backups
   docker compose exec -T postgres pg_dump -U thw_owner -d thw --format=custom > ../thw-backups/before-upgrade.dump
   ```

3. Change the version of `postgres` in `compose.yaml`, `compose.test.yaml` and `.github/workflows/ci.yml`.
4. Start it and fill it:

   ```bash
   docker compose up -d --no-deps --wait postgres
   docker compose exec -T postgres createuser -U thw_owner thw_app
   docker compose exec -T postgres pg_restore -U thw_owner -d thw \
     --clean --if-exists --single-transaction --exit-on-error < ../thw-backups/before-upgrade.dump
   docker compose exec -T postgres vacuumdb -U thw_owner -d thw --analyze-only
   docker compose up -d --no-build --wait
   ```

5. Compare the number of users and attempts with the old server, and open the site.

To go back, change the version back and run `docker compose up -d`. The old files are still in their own folder. Everything saved since the change is then missing. Delete the old folder only after some weeks.

Minor versions, such as 18.7 to 18.8, keep the data files: change the version and run `docker compose up -d` (**not tested**).

## Alerts

Prometheus checks the rules, Alertmanager groups the alerts. **Nobody is notified yet**: set a receiver in `infra/alertmanager/alertmanager.yml`, which has an example for Slack. Until then, look at http://localhost:9091/alerts.

`page` means now, `ticket` means this week. Start with the service health dashboard, then the logs:

```bash
docker compose --profile monitoring ps -a
docker compose logs --since 15m api | grep '"level":"error"'
```

The targets are: 99.9% of API requests succeed over 30 days, and 99% of results are saved in under 300 ms.

### ApiErrorsFast

At this speed the errors allowed for 30 days are used up in about two days.

1. Did it start with a release? Go back to the version before.
2. Is [PostgresDown](#postgresdown) or [DatabasePoolWaiting](#databasepoolwaiting) active too? Start there.
3. Otherwise read the API's errors with the command above. The field `route` shows what they have in common.

### ApiErrorsHigh

Same steps as [ApiErrorsFast](#apierrorsfast). At this speed the errors allowed for 30 days last five days.

### ApiErrorsSlow

A few errors over a long time, often one route or one kind of input. Look for the most frequent `route` and `error_code` in the logs. No hurry, but it uses up what is left for a real failure.

### FinishSlowFast

Many results take over 300 ms to save.

1. Look at the CPU of the machine and of the containers: `docker stats --no-stream`. In our load test a full CPU was the cause, not the database.
2. See which statements take long:

   ```bash
   docker compose exec -T postgres psql -U thw_owner -d thw -c "select calls, round(mean_exec_time::numeric, 1) as mean_ms, round(max_exec_time::numeric) as max_ms, left(query, 80) as query from pg_stat_statements order by total_exec_time desc limit 5"
   ```

3. If the API copies are busy and the machine is not, [run more copies](#run-more-copies).

### FinishSlow

Same steps as [FinishSlowFast](#finishslowfast), with less hurry. After a load test it stays active for up to half an hour.

### ServiceDown

No copy of `api`, `web` or `nginx` answers Prometheus.

1. `docker compose ps -a` shows if it stopped. Exit code 137 usually means that it ran out of memory.
2. `docker compose logs --tail 50 api` (or `web`, `nginx`) shows why.
3. `docker compose up -d --no-build --wait` starts what is missing.

Without `web`, visitors still see the pages that nginx has stored. Without `api`, they can type but not save.

### PostgresDown

Nothing can be saved, and nobody can sign in. Pages and lessons that nginx has stored still work.

1. `docker compose logs --tail 50 postgres`
2. "No space left on device": see [DiskSpaceLow](#diskspacelow).
3. `docker compose up -d --no-build --wait postgres`
4. If the data files are damaged, [restore a backup](#restore).

If PostgreSQL runs and only the exporter cannot log in, its password is out of date: [change a secret](#change-a-secret).

### ValkeyDown

The site works, but each API copy counts the rate limits for itself. `docker compose up -d --no-build --wait valkey` starts it again.

### MonitoringTargetDown

Prometheus cannot reach a part of the monitoring. Visitors notice nothing, but you may miss the next problem. The label `job` names the container: look at its logs, then `docker compose --profile monitoring up -d --no-build --wait`.

### ProcessRestarting

A copy of `api` or `web` started more than twice in 30 minutes. After several releases in a row this is normal, because new copies get the addresses of old ones. Otherwise it crashes: `docker compose ps -a` shows the exit code, and the log's last lines show the reason.

### PagesFailing

`web` could not render pages. With `kind="api"` it could not read from the API, so look there first. With `kind="render"` the error is in the page: `docker compose logs --since 15m web | grep '"level":"error"'`.

### ClientErrorSpike

JavaScript fails in the visitors' browsers. Did it start with a release? Go back to the version before. Search the logs dashboard for `client_error`.

### AttemptPartitionsLow

`attempts` has one partition per month, and the API creates the next three in advance. When a month has none, **no result can be saved** in it. Create them by hand, then find out from the API's log why it did not:

```bash
docker compose exec -T postgres psql -U thw_owner -d thw -c "select ensure_attempt_partitions(3)"
```

The result is the number of partitions it created.

### DatabasePoolWaiting

Requests wait for one of the 10 database connections of their API copy. See what the connections are doing:

```bash
docker compose exec -T postgres psql -U thw_owner -d thw -c "select usename, state, wait_event_type, wait_event, count(*) from pg_stat_activity where datname = 'thw' group by 1, 2, 3, 4 order by 5 desc"
```

- Mostly `ClientRead` inside a transaction: PostgreSQL waits for the API, which has too little CPU.
- `Lock`: one transaction blocks others. The log of `postgres` names it.
- Mostly active without a wait: slow statements, see [FinishSlowFast](#finishslowfast).

A larger pool did not help in our load test. Try the causes above first.

### PostgresConnectionsHigh

Over 80% of the 80 connections are in use. Count the API copies: each takes up to 10. Run fewer copies, lower `DATABASE_POOL_MAX`, or raise `max_connections` in `infra/postgres/postgresql.conf` and restart PostgreSQL. More copies than that need a connection pooler.

### DiskSpaceLow

PostgreSQL stops when the disk is full. `docker system df -v` shows what uses the space. Safe to delete: images of old releases of this project. Loki deletes logs after 72 hours, and Prometheus stops at 1 GB.

Do not run `docker system prune` on a machine with other projects: it also deletes their stopped containers and their build cache. With Docker Desktop this alert sees the virtual disk of Docker, not the disk of Windows.

## Load tests and capacity

```bash
docker compose --profile load run --rm k6                  # does everything work? 1 minute

docker compose -f compose.yaml -f compose.load.yaml up -d --no-build nginx
docker compose -f compose.yaml -f compose.load.yaml run --rm -e RATE=30 k6 run journey.js
docker compose up -d --no-build nginx                      # back to normal
```

`RATE` is the number of visitors who arrive per second. Each opens four pages, does one exercise and makes about five API requests. The second Compose file lets each of them count as a separate address, so the rate limits stay on. Never use it on a server that others can reach. The test leaves guests and results in the database.

Measured on a laptop (Ryzen 7 4700U, 8 cores) that ran the site, the monitoring and the load generator at the same time. Two copies each of `api` and `web`, one minute per run:

| Visitors per second | Requests per second | API p95    | API p99     | Saving a result, p99 | Failed | CPU of the laptop |
| ------------------- | ------------------- | ---------- | ----------- | -------------------- | ------ | ----------------- |
| 30, two runs        | 191 and 189         | 35, 19 ms  | 84, 45 ms   | 147 and 51 ms        | 0      | 58%, not measured |
| 60, two runs        | 376 and 377         | 178, 85 ms | 325, 198 ms | 438 and 295 ms       | 0      | 84% and 80%       |

Requests per second are the average of the whole run, including the slow start.

- **The limit was the laptop's CPU.** At 60 visitors per second it reached 98 to 100%. Twice as many database connections, or twice the CPU for each API copy, made nothing faster. Writing to the disk took 2.4 ms per commit and was not the limit.
- **An early run at 30 per second was much slower** (p99 of 1.8 seconds). The next one with the same settings took 137 ms. We do not know why. Repeat a run before you believe it.
- **`/progress` and `/account` must stay in nginx's cache.** Before they were, rendering `/progress` used two cores at 60 visitors per second. 364 requests failed and saving took up to 2.7 seconds.

The estimate for 2 million users a month is a peak of 58 to 232 saved results per second ([research](research/03-platform-and-scale.md)). The laptop reaches the lower end. For the upper end, the same work would need about 5 cores for `api`, 4 for PostgreSQL and 1 for nginx, plus reserves. This is a calculation from the run at 60, **not a test**. `api` and `web` grow by adding copies. PostgreSQL is one server, so it is the part to watch.

## Before real users come

None of this has been tested. The Compose file runs everything on one machine, so one failure stops everything.

| Topic         | Do this                                                                                                                                                                                                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database      | A managed PostgreSQL 18 with a standby and point-in-time recovery. Set `DATABASE_*` ([configuration.md](configuration.md)) and practise a restore there                                                                                                                                               |
| HTTPS         | End it at a load balancer or CDN. Set `PUBLIC_ORIGIN` to the `https://` address, which also makes the cookie `Secure`. In `infra/nginx/client-address.conf`, set `$client_scheme` to `https`                                                                                                          |
| Addresses     | Behind a load balancer, all visitors have its address and share one rate limit. Enable the `set_real_ip_from` lines in the same file, with the load balancer's own range and nothing wider                                                                                                            |
| CDN           | Let it follow `Cache-Control`. The key needs the full query string and the headers `RSC`, `Next-Router-Prefetch`, `Next-Router-Segment-Prefetch`, `Next-Router-State-Tree` and `Next-Url`. Without them, visitors get data instead of pages. If it cannot do that, let it store only `/_next/static/` |
| Several hosts | An orchestrator such as Kubernetes or ECS for `api` and `web`. It takes a copy out of service before stopping it, which Compose cannot                                                                                                                                                                |
| Secrets       | A secrets manager that provides them as files. The `*_FILE` settings stay the same                                                                                                                                                                                                                    |
| Alerts        | A real receiver, and a check from outside that the site answers. If this machine stops, Prometheus stops with it                                                                                                                                                                                      |
| Backups       | Daily, encrypted, on another machine, with a restore test every month                                                                                                                                                                                                                                 |
| Ports         | Only nginx is public. Grafana and Prometheus stay on `127.0.0.1` or behind a VPN                                                                                                                                                                                                                      |
