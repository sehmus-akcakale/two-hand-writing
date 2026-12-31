import { loadApiConfig } from './config.ts';
import { writeLog } from './platform/logging.ts';
import { startServer } from './server.ts';

/** Container platforms kill the process about 10 seconds after asking. */
const SHUTDOWN_LIMIT_MS = 9_000;

try {
  const server = await startServer(loadApiConfig(process.env));
  const stop = () => {
    setTimeout(() => {
      server.app.log.error('shutdown took too long');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();
    server.stop().then(
      () => process.exit(0),
      (error: unknown) => {
        server.app.log.error({ err: error }, 'shutdown failed');
        process.exit(1);
      },
    );
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
} catch (error) {
  writeLog('error', 'api', 'start failed', {
    reason: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
}
