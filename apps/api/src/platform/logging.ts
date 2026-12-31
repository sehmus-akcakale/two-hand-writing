import { LogController } from 'fastify';
import type { FastifyServerOptions } from 'fastify';
import { ResponseSerializationError } from 'fastify-type-provider-zod';
import type { App } from './http.ts';

/** Fields are listed in docs/configuration.md. */

export interface LogStream {
  write(line: string): void;
}

/** Nothing below should ever be logged. This catches it if someone tries. */
const SECRET_FIELDS = [
  'authorization',
  'body',
  'cookie',
  'cookies',
  'email',
  'headers',
  'password',
  'passwordHash',
  'password_hash',
  'ticket',
  'token',
];

export function loggerOptions(options: {
  level: string;
  version: string;
  stream?: LogStream | undefined;
}): NonNullable<FastifyServerOptions['logger']> {
  return {
    level: options.level,
    ...(options.stream ? { stream: options.stream } : {}),
    base: { service: 'api', version: options.version },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    formatters: { level: (label) => ({ level: label }) },
    serializers: { err: describeError },
    redact: {
      paths: SECRET_FIELDS.flatMap((field) => [field, `*.${field}`]),
      censor: '[redacted]',
    },
  };
}

/** Fastify's own request lines are off: there is one line per request, below. */
export const logController = new LogController({
  disableRequestLogging: true,
  requestIdLogLabel: 'request_id',
});

/**
 * Name, message and stack only. A PostgreSQL error also carries `detail`, which
 * can quote a row, for example "Key (email)=(...) already exists".
 */
function describeError(error: Error) {
  return {
    type: error.name,
    message: error.message,
    stack: error.stack ?? '',
    ...('code' in error ? { code: error.code } : {}),
    ...(error instanceof ResponseSerializationError ? { cause: error.cause.message } : {}),
  };
}

const KNOWN_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

export interface CompletedRequest {
  method: string;
  /** Route template, never the raw URL. */
  route: string;
  status: number;
  durationMs: number;
}

/** One line per request. Health checks would only be noise. */
export function registerRequestLog(
  app: App,
  onCompleted: (request: CompletedRequest) => void,
): void {
  app.addHook('onResponse', async (request, reply) => {
    const route = request.routeOptions.url ?? 'unmatched';
    if (route === '/healthz' || route === '/readyz') return;
    const method = KNOWN_METHODS.has(request.method) ? request.method : 'OTHER';
    const status = reply.statusCode;
    onCompleted({ method, route, status, durationMs: reply.elapsedTime });
    request.log[status >= 500 ? 'error' : 'info'](
      {
        method,
        route,
        status,
        duration_ms: Math.round(reply.elapsedTime * 10) / 10,
        ...(request.errorCode ? { error_code: request.errorCode } : {}),
      },
      'request completed',
    );
  });
}

/** For the command line programs, which have no Fastify logger. */
export function writeLog(
  level: 'info' | 'warn' | 'error',
  service: string,
  msg: string,
  fields: Record<string, unknown> = {},
): void {
  const line = { level, time: new Date().toISOString(), service, ...fields, msg };
  process.stdout.write(`${JSON.stringify(line)}\n`);
}
