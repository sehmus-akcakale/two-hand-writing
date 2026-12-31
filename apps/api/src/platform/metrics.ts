import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from '@prometheus-io/client';
import type { Redis } from 'ioredis';
import type { Pool } from 'pg';

/**
 * Names, labels and meanings are a contract with the dashboards and alerts:
 * docs/configuration.md. Labels only take values from fixed lists.
 */

/** 0.3 s is the target for finishing an attempt, so it needs its own bucket. */
const HTTP_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2.5, 5, 10];
/** Around the "good" and "poor" limits of LCP, INP, FCP and TTFB. */
const VITAL_BUCKETS = [0.05, 0.1, 0.2, 0.35, 0.5, 0.8, 1.2, 1.8, 2.5, 4, 6, 10];
const LAYOUT_SHIFT_BUCKETS = [0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.5, 1];

export type Metrics = ReturnType<typeof createMetrics>;

export function createMetrics() {
  const registry = new Registry();
  const registers = [registry];

  const metrics = {
    registry,
    httpDuration: new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Time to answer a request',
      labelNames: ['method', 'route', 'status_class'] as const,
      buckets: HTTP_BUCKETS,
      registers,
    }),
    attempts: new Counter({
      name: 'thw_attempts_total',
      help: 'Attempts started and finished',
      labelNames: ['kind', 'stage', 'outcome'] as const,
      registers,
    }),
    attemptsRejected: new Counter({
      name: 'thw_attempts_rejected_total',
      help: 'Finished attempts that failed a check',
      labelNames: ['reason'] as const,
      registers,
    }),
    guests: new Counter({ name: 'thw_guests_total', help: 'Guests created', registers }),
    registrations: new Counter({
      name: 'thw_registrations_total',
      help: 'Accounts created',
      registers,
    }),
    logins: new Counter({
      name: 'thw_logins_total',
      help: 'Login attempts',
      labelNames: ['outcome'] as const,
      registers,
    }),
    rateLimited: new Counter({
      name: 'thw_rate_limited_total',
      help: 'Requests refused by a rate limit',
      labelNames: ['limit'] as const,
      registers,
    }),
    partitionsAhead: new Gauge({
      name: 'thw_attempt_partitions_ahead',
      help: 'Months after the current one that already have an attempts partition',
      registers,
    }),
    contentInfo: new Gauge({
      name: 'thw_content_info',
      help: 'Always 1; the labels say which content is being served',
      labelNames: ['revision', 'commit'] as const,
      registers,
    }),
    webVital: new Histogram({
      name: 'thw_web_vital_seconds',
      help: 'Loading and response times measured in browsers',
      labelNames: ['name', 'route'] as const,
      buckets: VITAL_BUCKETS,
      registers,
    }),
    layoutShift: new Histogram({
      name: 'thw_web_vital_cls',
      help: 'Cumulative layout shift measured in browsers',
      labelNames: ['route'] as const,
      buckets: LAYOUT_SHIFT_BUCKETS,
      registers,
    }),
    clientErrors: new Counter({
      name: 'thw_client_errors_total',
      help: 'JavaScript errors reported by browsers',
      labelNames: ['route'] as const,
      registers,
    }),
  };

  // Rates need a first value of 0 to notice the first event.
  metrics.logins.inc({ outcome: 'ok' }, 0);
  metrics.logins.inc({ outcome: 'denied' }, 0);
  return metrics;
}

/** `process_*` and `nodejs_*`. Separate, because it starts timers. */
export function collectProcessMetrics(metrics: Metrics): void {
  collectDefaultMetrics({ register: metrics.registry });
}

export function observePool(metrics: Metrics, pool: Pool): void {
  new Gauge({
    name: 'thw_db_pool_connections',
    help: 'Database connections of this copy, and requests waiting for one',
    labelNames: ['state'] as const,
    registers: [metrics.registry],
    collect() {
      this.set({ state: 'total' }, pool.totalCount);
      this.set({ state: 'idle' }, pool.idleCount);
      this.set({ state: 'waiting' }, pool.waitingCount);
    },
  });
}

/** Only exported when Valkey is configured, so 0 always means a problem. */
export function observeValkey(metrics: Metrics, valkey: Redis): void {
  new Gauge({
    name: 'thw_valkey_up',
    help: 'Whether shared rate limits work',
    registers: [metrics.registry],
    collect() {
      this.set(valkey.status === 'ready' ? 1 : 0);
    },
  });
}

/** On its own port, which nginx never routes to. */
export function createMetricsServer(metrics: Metrics): Server {
  return createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/metrics') {
      response.writeHead(404).end();
      return;
    }
    metrics.registry.metrics().then(
      (body) => response.writeHead(200, { 'content-type': metrics.registry.contentType }).end(body),
      () => response.writeHead(500).end(),
    );
  });
}
