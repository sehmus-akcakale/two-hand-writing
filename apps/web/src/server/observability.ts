import { subscribe } from 'node:diagnostics_channel';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { format } from 'node:util';
import { collectDefaultMetrics, Counter, Registry } from '@prometheus-io/client';
import { API_UNAVAILABLE } from '../shared/errors.ts';
import { readEnv } from './env.ts';
import { log, routeTemplate } from './log.ts';

const registry = new Registry();
const requestErrors = new Counter({
  name: 'web_request_errors_total',
  help: 'Pages that could not be rendered',
  labelNames: ['kind'],
  registers: [registry],
});
// Both series exist from the start, so an alert can see the first increase.
requestErrors.inc({ kind: 'render' }, 0);
requestErrors.inc({ kind: 'api' }, 0);

let started = false;

export function startServerObservability(): void {
  if (started) return;
  started = true;

  let env;
  try {
    env = readEnv();
  } catch (error) {
    log('error', 'invalid configuration', { error: String(error) });
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production') {
    sendConsoleToLog();
    logRequests();
  }

  collectDefaultMetrics({ register: registry });
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/metrics') {
      response.writeHead(404).end();
      return;
    }
    registry.metrics().then(
      (body) => response.writeHead(200, { 'Content-Type': registry.contentType }).end(body),
      () => response.writeHead(500).end(),
    );
  });
  server.on('error', (error) => {
    log('error', 'metrics server failed', { error: String(error) });
    if (process.env.NODE_ENV === 'production') process.exit(1);
  });
  server.listen(env.metricsPort, () => log('info', `metrics on port ${env.metricsPort}`));
  // Metrics must never keep a stopping server alive.
  server.unref();
  metricsPort = env.metricsPort;
}

let metricsPort = 0;
/** A page and its metadata fail with the same error. It counts once. */
const reported = new WeakSet();

export function reportRequestError(
  error: unknown,
  request: { path: string; method: string; headers: NodeJS.Dict<string | string[]> },
): void {
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
  const isApi = digest === API_UNAVAILABLE;
  requestErrors.inc({ kind: isApi ? 'api' : 'render' });
  log('error', isApi ? 'api unavailable' : 'page failed to render', {
    request_id: firstHeader(request.headers['x-request-id']),
    method: request.method,
    route: routeTemplate(request.path),
    error_code: digest || undefined,
    error: error instanceof Error ? (error.stack ?? error.message) : String(error),
  });
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Node reports every request here, so Next.js does not have to be wrapped. */
function logRequests(): void {
  subscribe('http.server.request.start', (message) => {
    const { request, response } = message as { request: IncomingMessage; response: ServerResponse };
    if (request.socket.localPort === metricsPort) return;
    const route = routeTemplate(request.url ?? '/');
    if (route === '/healthz' || route === '/_next/*') return;
    const startedAt = performance.now();
    response.once('finish', () => {
      log(response.statusCode >= 500 ? 'error' : 'info', 'request completed', {
        request_id: firstHeader(request.headers['x-request-id']),
        method: request.method ?? 'GET',
        route,
        status: response.statusCode,
        duration_ms: Math.round((performance.now() - startedAt) * 10) / 10,
      });
    });
  });
}

/** Next.js writes plain text to the console. Log collectors expect JSON. */
function sendConsoleToLog(): void {
  const toLog =
    (level: 'info' | 'warn' | 'error') =>
    (...args: unknown[]) => {
      // Next.js prints page errors too. reportRequestError logs those with details.
      if (args.some((arg) => arg instanceof Error && 'digest' in arg)) return;
      log(level, format(...args).trim());
    };
  /* eslint-disable no-console -- this is the one place that replaces it */
  console.log = toLog('info');
  console.info = toLog('info');
  console.warn = toLog('warn');
  console.error = toLog('error');
  /* eslint-enable no-console */
}
