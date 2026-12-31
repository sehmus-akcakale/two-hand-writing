import cookie from '@fastify/cookie';
import { fastify } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Redis } from 'ioredis';
import type { ApiConfig } from './config.ts';
import { registerAttemptRoutes } from './modules/attempts/routes.ts';
import { PasswordHasher } from './modules/auth/passwords.ts';
import { registerAuthRoutes } from './modules/auth/routes.ts';
import { Sessions } from './modules/auth/sessions.ts';
import { Catalog } from './modules/catalog/catalog.ts';
import { registerCatalogRoutes } from './modules/catalog/routes.ts';
import { registerMeRoutes } from './modules/me/routes.ts';
import { registerTelemetryRoutes } from './modules/telemetry/routes.ts';
import type { Database } from './platform/database.ts';
import { handleError, registerErrorHandling } from './platform/errors.ts';
import { registerHealthRoutes } from './platform/health.ts';
import type { Lifecycle } from './platform/health.ts';
import { registerRequestGuards, requestId, trustProxies } from './platform/http.ts';
import type { App } from './platform/http.ts';
import { logController, loggerOptions, registerRequestLog } from './platform/logging.ts';
import type { LogStream } from './platform/logging.ts';
import type { Metrics } from './platform/metrics.ts';
import { registerOpenApi } from './platform/openapi.ts';
import { registerRateLimits } from './platform/rate-limits.ts';

export interface AppDependencies {
  config: Pick<
    ApiConfig,
    'publicOrigin' | 'ticketSecrets' | 'trustedProxyHops' | 'logLevel' | 'version'
  >;
  db: Database;
  /** Null: rate limits are counted per copy. */
  valkey: Redis | null;
  metrics: Metrics;
  lifecycle: Lifecycle;
  /** Tests read the log and don't wait for the catalog. */
  logStream?: LogStream;
  catalogTtlMs?: number;
}

const BODY_LIMIT_BYTES = 64 * 1024;

/** The complete HTTP application. It opens no port and starts no timer. */
export async function buildApp(deps: AppDependencies): Promise<App> {
  const { config, db, valkey, metrics, lifecycle } = deps;

  const app: App = fastify({
    bodyLimit: BODY_LIMIT_BYTES,
    // Longer than nginx keeps idle connections, so nginx is the one to close.
    keepAliveTimeout: 72_000,
    requestTimeout: 30_000,
    // During shutdown, requests on open connections are still answered.
    return503OnClosing: false,
    trustProxy: trustProxies(config.trustedProxyHops),
    genReqId: requestId,
    logger: loggerOptions({
      level: config.logLevel,
      version: config.version,
      stream: deps.logStream,
    }),
    logController,
    frameworkErrors: handleError,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerErrorHandling(app);
  registerRequestLog(app, ({ method, route, status, durationMs }) => {
    const labels = { method, route, status_class: `${Math.floor(status / 100)}xx` };
    metrics.httpDuration.observe(labels, durationMs / 1_000);
  });
  const limits = await registerRateLimits(app, {
    valkey,
    metrics,
    trustedProxyHops: config.trustedProxyHops,
  });
  registerRequestGuards(app, config.publicOrigin);
  // Otherwise the connection of a request that was in progress stays open for
  // more than a minute, and shutdown waits for it.
  app.addHook('onSend', async (_request, reply) => {
    if (lifecycle.shuttingDown) reply.header('connection', 'close');
  });
  await app.register(cookie);
  app.decorateRequest('session', null);
  await registerOpenApi(app, config.version);

  const sessions = new Sessions(db, config.publicOrigin);
  const catalog = new Catalog({
    db,
    log: app.log,
    ttlMs: deps.catalogTtlMs,
    onLoad: ({ revision, commit }) => {
      metrics.contentInfo.reset();
      metrics.contentInfo.set({ revision, commit: commit ?? 'unknown' }, 1);
    },
  });

  registerHealthRoutes(app, db, lifecycle);
  registerCatalogRoutes(app, catalog, config.version);
  registerAttemptRoutes(app, {
    db,
    sessions,
    limits,
    metrics,
    ticketSecrets: config.ticketSecrets,
  });
  registerAuthRoutes(app, { db, sessions, passwords: new PasswordHasher(), limits, metrics });
  registerMeRoutes(app, { db, sessions });
  registerTelemetryRoutes(app, { limits, metrics });

  await app.ready();
  return app;
}
