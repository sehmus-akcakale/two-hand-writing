import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildApp } from './app.ts';
import type { ApiConfig } from './config.ts';
import { createMaintenance } from './modules/maintenance/maintenance.ts';
import { createDatabase } from './platform/database.ts';
import type { App } from './platform/http.ts';
import type { LogStream } from './platform/logging.ts';
import {
  collectProcessMetrics,
  createMetrics,
  createMetricsServer,
  observePool,
  observeValkey,
} from './platform/metrics.ts';
import { createValkey } from './platform/valkey.ts';

export interface RunningServer {
  app: App;
  port: number;
  metricsPort: number;
  /** Finishes the requests in progress, then closes everything. */
  stop(): Promise<void>;
}

/** Connects everything and listens. The database may still be starting. */
export async function startServer(
  config: ApiConfig,
  options: { logStream?: LogStream } = {},
): Promise<RunningServer> {
  const lifecycle = { shuttingDown: false };
  const metrics = createMetrics();
  collectProcessMetrics(metrics);

  // Both report problems through the logger of the app that is built with them.
  const db = createDatabase({ ...config.database, poolMax: config.databasePoolMax }, (error) =>
    app.log.error({ err: error }, 'database connection lost'),
  );
  const valkey = config.valkeyUrl
    ? createValkey(config.valkeyUrl, (state, error) => {
        if (lifecycle.shuttingDown) return;
        if (state === 'up') app.log.info('valkey connected');
        // There is no error when Valkey closes the connection in good order.
        else {
          app.log.warn(
            error ? { err: error } : {},
            'valkey unavailable, shared rate limits are off',
          );
        }
      })
    : null;
  observePool(metrics, db.pool);
  if (valkey) observeValkey(metrics, valkey);

  const app = await buildApp({ config, db, valkey, metrics, lifecycle, ...options });
  const maintenance = createMaintenance({ db, metrics, log: app.log });
  const metricsServer = createMetricsServer(metrics);

  await listen(metricsServer, config.metricsPort, config.host);
  await app.listen({ port: config.port, host: config.host });
  maintenance.start();

  async function shutDown(): Promise<void> {
    lifecycle.shuttingDown = true;
    app.log.info('shutting down');
    await Promise.all([app.close(), maintenance.stop()]);
    valkey?.disconnect();
    await db.close();
    metricsServer.closeAllConnections();
    metricsServer.close();
    app.log.info('stopped');
  }
  let stopping: Promise<void> | undefined;

  return {
    app,
    port: portOf(app.server),
    metricsPort: portOf(metricsServer),
    stop: () => (stopping ??= shutDown()),
  };
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
}

function portOf(server: Server): number {
  return (server.address() as AddressInfo).port;
}
