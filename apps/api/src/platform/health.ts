import { z } from 'zod';
import type { Database } from './database.ts';
import { AppError } from './errors.ts';
import { errorResponses } from './http.ts';
import type { App } from './http.ts';

export interface Lifecycle {
  /** Set first during shutdown, so load balancers stop sending requests. */
  shuttingDown: boolean;
}

const DATABASE_TIMEOUT_MS = 1_000;
const statusSchema = z.object({ status: z.literal('ok') });

/** Reachable inside the network only; nginx does not route these. */
export function registerHealthRoutes(app: App, db: Database, lifecycle: Lifecycle): void {
  const schema = { hide: true, response: { 200: statusSchema, ...errorResponses } };

  app.get('/healthz', { schema }, async () => ({ status: 'ok' as const }));

  app.get('/readyz', { schema }, async () => {
    if (lifecycle.shuttingDown) throw notReady('Shutting down.');
    if (!(await databaseAnswers(db))) throw notReady('The database does not answer.');
    return { status: 'ok' as const };
  });
}

function notReady(message: string): AppError {
  return new AppError(503, 'not_ready', message);
}

async function databaseAnswers(db: Database): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(resolve, DATABASE_TIMEOUT_MS, false);
  });
  const answer = db.query('select 1').then(
    () => true,
    () => false,
  );
  try {
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
