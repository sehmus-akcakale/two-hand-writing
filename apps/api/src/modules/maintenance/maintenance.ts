import type { FastifyBaseLogger } from 'fastify';
import type { Database, Queryable } from '../../platform/database.ts';
import type { Metrics } from '../../platform/metrics.ts';

/** Housekeeping that every copy schedules and one copy at a time carries out. */

const HOUR_MS = 3_600_000;
const FIRST_RUN_MS = 5_000;
/** Any fixed number works, as long as nothing else in the database uses it. */
const MAINTENANCE_LOCK = 7_417_002;
const MONTHS_AHEAD = 3;
const GUEST_IDLE_DAYS = 180;
const SESSIONS_PER_BATCH = 1_000;
/** Small, because every guest takes all their attempts with them. */
const GUESTS_PER_BATCH = 100;
/** The rest waits for the next hour, so a run never takes long. */
const MAX_BATCHES = 50;

export interface Maintenance {
  start(): void;
  /** One full run; the timer calls the same function. */
  run(): Promise<void>;
  /** Cancels the timer and waits for a run in progress to reach its next step. */
  stop(): Promise<void>;
}

export function createMaintenance(deps: {
  db: Database;
  metrics: Metrics;
  log: FastifyBaseLogger;
}): Maintenance {
  const { db, metrics, log } = deps;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();
  let stopped = false;

  /** Up to a tenth earlier or later, so that copies don't all run at once. */
  function schedule(delayMs: number): void {
    const jitter = 0.9 + Math.random() * 0.2;
    timer = setTimeout(() => {
      running = run().finally(() => {
        if (!stopped) schedule(HOUR_MS);
      });
    }, delayMs * jitter);
    timer.unref();
  }

  async function run(): Promise<void> {
    try {
      await whileHoldingLock(async (client) => {
        await client.query('select ensure_attempt_partitions($1)', [MONTHS_AHEAD]);
        const sessions = await inBatches(client, DELETE_EXPIRED_SESSIONS, [SESSIONS_PER_BATCH]);
        const guests = await inBatches(client, DELETE_IDLE_GUESTS, [
          GUESTS_PER_BATCH,
          GUEST_IDLE_DAYS,
        ]);
        log.info({ sessions, guests }, 'maintenance completed');
      });
    } catch (error) {
      log.error({ err: error }, 'maintenance failed');
    }
    // Every copy reports this, also after a failure: the alert depends on it.
    try {
      metrics.partitionsAhead.set(await countPartitionsAhead(db));
    } catch (error) {
      log.error({ err: error }, 'counting partitions failed');
    }
  }

  /** The lock belongs to the connection, so the work happens on the same one. */
  async function whileHoldingLock(work: (client: Queryable) => Promise<void>): Promise<void> {
    const client = await db.pool.connect();
    let broken: Error | undefined;
    try {
      const { rows } = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock($1) as locked',
        [MAINTENANCE_LOCK],
      );
      if (!rows[0]?.locked) return;
      try {
        await work({ query: (text, values) => client.query(text, values as unknown[]) });
      } finally {
        await client
          .query('select pg_advisory_unlock($1)', [MAINTENANCE_LOCK])
          .catch((error: Error) => {
            broken = error;
          });
      }
    } finally {
      // Closing a broken connection is what releases its lock.
      client.release(broken);
    }
  }

  async function inBatches(
    client: Queryable,
    sql: string,
    values: readonly [batch: number, ...rest: number[]],
  ): Promise<number> {
    let deleted = 0;
    for (let batch = 0; batch < MAX_BATCHES && !stopped; batch += 1) {
      const count = (await client.query(sql, values)).rowCount ?? 0;
      deleted += count;
      if (count < values[0]) break;
    }
    return deleted;
  }

  return {
    run,
    start: () => schedule(FIRST_RUN_MS),
    stop: async () => {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}

const DELETE_EXPIRED_SESSIONS = `
  delete from sessions where token_hash = any(array(
    select token_hash from sessions where expires_at < now() limit $1 for update skip locked))`;

/** Somebody with a valid session was here in the last 30 days, so is not away. */
const DELETE_IDLE_GUESTS = `
  delete from users where id = any(array(
    select id from users
    where email is null and last_active_on < (now() at time zone 'UTC')::date - $2::integer
      and not exists (select from sessions where user_id = users.id and expires_at > now())
    limit $1 for update skip locked))`;

/** Partitions are named attempts_YYYY_MM, so names sort by month. */
async function countPartitionsAhead(db: Queryable): Promise<number> {
  const { rows } = await db.query<{ ahead: number }>(
    `select count(*)::integer as ahead
     from pg_inherits join pg_class on pg_class.oid = inhrelid
     where inhparent = 'public.attempts'::regclass
       and relname > 'attempts_' || to_char(now() at time zone 'UTC', 'YYYY_MM')`,
  );
  return rows[0]?.ahead ?? 0;
}
