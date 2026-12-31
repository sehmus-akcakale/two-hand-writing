# Configuration, metrics and logs

The contract between the services and the infrastructure. Change it here first.

## Settings

Every secret can be given as `NAME` or, better, as `NAME_FILE` with the path of a file that holds it. A service refuses to start when a required setting is missing or malformed, and says which one.

### api

| Setting                                           | Default                     | Meaning                                                                               |
| ------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------- |
| `PORT`, `HOST`                                    | `4000`, `0.0.0.0`           | Public API and `/healthz`, `/readyz`                                                  |
| `METRICS_PORT`                                    | `9464`                      | `/metrics`, never routed by nginx                                                     |
| `PUBLIC_ORIGIN`                                   | required                    | For example `https://example.org`. HTTPS turns on `Secure` and `__Host-` cookies      |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME` | required, `5432`, `thw`     |                                                                                       |
| `DATABASE_USER`, `DATABASE_PASSWORD`              | `thw_app`, required         | The restricted role                                                                   |
| `DATABASE_POOL_MAX`                               | `10`                        | Connections per copy                                                                  |
| `VALKEY_URL`                                      | none                        | Shared rate limits. Without it, limits are per copy                                   |
| `TICKET_SECRETS`                                  | required                    | Comma-separated, each at least 32 characters. The first one signs, all of them verify |
| `TRUSTED_PROXY_HOPS`                              | `1`                         | How many proxies stand in front                                                       |
| `LOG_LEVEL`, `APP_VERSION`, `NODE_ENV`            | `info`, `dev`, `production` |                                                                                       |

### migrate (runs once per release, before api)

`node dist/migrate.js` applies `migrations/*.sql`, sets the password of `thw_app` and imports the content catalog. Running it again changes nothing.

| Setting                 | Default          | Meaning                               |
| ----------------------- | ---------------- | ------------------------------------- |
| `DATABASE_*`            | as above         | Here the owner role, user `thw_owner` |
| `APP_DATABASE_PASSWORD` | required         | Password to set for `thw_app`         |
| `CATALOG_PATH`          | `./catalog.json` | Output of the content compiler        |
| `GIT_COMMIT`            | none             | Stored with the import                |

### web

| Setting            | Default  | Meaning                         |
| ------------------ | -------- | ------------------------------- |
| `PORT`             | `3000`   | Pages and `/healthz`            |
| `METRICS_PORT`     | `9464`   | `/metrics`                      |
| `API_INTERNAL_URL` | required | For example `http://api:4000`   |
| `PUBLIC_ORIGIN`    | required | Canonical links and the sitemap |
| `APP_VERSION`      | `dev`    |                                 |

## Metrics

Labels only take values from fixed lists. Never a user, an email, a raw URL or typed text.

| Metric                                        | Type            | Labels                                                                |
| --------------------------------------------- | --------------- | --------------------------------------------------------------------- |
| `http_request_duration_seconds` (api)         | histogram       | `method`, `route` (template), `status_class` (`2xx`...)               |
| `thw_attempts_total`                          | counter         | `kind`, `stage`, `outcome`: `started`, `passed`, `failed`, `repeated` |
| `thw_attempts_rejected_total`                 | counter         | `reason`                                                              |
| `thw_guests_total`, `thw_registrations_total` | counter         |                                                                       |
| `thw_logins_total`                            | counter         | `outcome`: `ok`, `denied`                                             |
| `thw_rate_limited_total`                      | counter         | `limit`                                                               |
| `thw_db_pool_connections`                     | gauge           | `state`: `total`, `idle`, `waiting`                                   |
| `thw_attempt_partitions_ahead`                | gauge           |                                                                       |
| `thw_valkey_up`                               | gauge           |                                                                       |
| `thw_content_info`                            | gauge, always 1 | `revision`, `commit`                                                  |
| `thw_web_vital_seconds`                       | histogram       | `name`: `LCP`, `INP`, `FCP`, `TTFB`; `route`                          |
| `thw_web_vital_cls`                           | histogram       | `route`                                                               |
| `thw_client_errors_total`                     | counter         | `route`                                                               |
| `web_request_errors_total` (web)              | counter         | `kind`: `render`, `api`                                               |

Both services also export the standard process and Node.js metrics (`process_*`, `nodejs_*`).

## Logs

One JSON object per line on standard output. nginx creates `request_id`, ignores any value sent by the client, passes it on as `X-Request-Id` and returns it in the response.

| Field                                      | Example                                   |
| ------------------------------------------ | ----------------------------------------- |
| `time`                                     | `2027-01-01T10:00:00.000Z`                |
| `level`                                    | `info`, `warn`, `error`                   |
| `service`, `version`                       | `api`, `0.1.0`                            |
| `msg`                                      | `request completed`                       |
| `request_id`                               | `4f9c...`                                 |
| `method`, `route`, `status`, `duration_ms` | `GET`, `/v1/lessons/:slug`, `200`, `3.1`  |
| `error_code`                               | `ticket_expired`                          |
| `client_error`                             | page, message and stack sent by a browser |
| `err`                                      | type, message and stack of a failure      |
| `sessions`, `guests`, `lessons`            | counts on housekeeping and content lines  |

Never logged: passwords, cookies, tickets, authorization headers, emails, request bodies, typed text, connection strings.
