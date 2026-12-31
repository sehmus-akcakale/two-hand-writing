import { Pool } from 'pg';
import type { QueryResult, QueryResultRow } from 'pg';
import type { DatabaseConfig } from '../config.ts';

export interface Queryable {
  query<Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: readonly unknown[],
  ): Promise<QueryResult<Row>>;
}

export interface Database extends Queryable {
  readonly pool: Pool;
  /** Commits when `work` resolves, rolls back when it throws. */
  transaction<T>(work: (client: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function createDatabase(
  config: DatabaseConfig & { poolMax: number },
  onError: (error: Error) => void,
): Database {
  const { poolMax, ...connection } = config;
  const pool = new Pool({
    ...connection,
    max: poolMax,
    application_name: 'thw-api',
    connectionTimeoutMillis: 3_000,
    statement_timeout: 5_000,
    idle_in_transaction_session_timeout: 10_000,
    // statement_timeout runs on the server; this one covers a dead network.
    query_timeout: 8_000,
    // Spreads connections over replacements after a failover.
    maxLifetimeSeconds: 1_800,
  });
  // Without a listener, a connection lost while in use would end the process.
  pool.on('connect', (client) => client.on('error', onError));
  // The same error again, for idle connections: already reported above.
  pool.on('error', () => undefined);

  return {
    pool,
    query: (text, values) => pool.query(text, values as unknown[]),
    close: () => pool.end(),

    async transaction(work) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('begin');
        const result = await work({
          query: (text, values) => client.query(text, values as unknown[]),
        });
        await client.query('commit');
        return result;
      } catch (error) {
        // A connection that can't roll back must not return to the pool.
        await client.query('rollback').catch((reason: Error) => {
          broken = reason;
        });
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === '23505';
}
