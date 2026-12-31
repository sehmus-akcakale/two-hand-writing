import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Client } from 'pg';

/** Any fixed number works, as long as nothing else in the database uses it. */
const MIGRATION_LOCK = 7_417_001;

/** Only one migration job at a time, for example when two releases overlap. */
export async function withMigrationLock<T>(client: Client, work: () => Promise<T>): Promise<T> {
  await client.query(`set lock_timeout = '120s'`);
  await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
  // A schema change that waits for a lock blocks everybody behind it.
  await client.query(`set lock_timeout = '10s'`);
  try {
    return await work();
  } finally {
    // Closing the connection releases it as well, so a failure here is harmless
    // and must not hide the real error.
    await client.query('select pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => undefined);
  }
}

/** Applies new files in name order and returns their names. */
export async function applyMigrations(client: Client, directory: string): Promise<string[]> {
  await client.query(`
    create table if not exists schema_migrations (
      name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )`);
  const { rows } = await client.query<{ name: string; checksum: string }>(
    'select name, checksum from schema_migrations',
  );
  const applied = new Map(rows.map((row) => [row.name, row.checksum]));

  const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  if (files.length === 0) throw new Error(`No migrations found in ${directory}`);

  const added: string[] = [];
  for (const name of files) {
    // Git may check files out with other line endings on another machine.
    const sql = (await readFile(path.join(directory, name), 'utf8')).replaceAll('\r\n', '\n');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const known = applied.get(name);
    if (known === checksum) continue;
    if (known !== undefined) {
      throw new Error(`${name} was changed after it was applied. Add a new migration instead.`);
    }
    await inTransaction(client, async () => {
      await client.query(sql);
      await client.query('insert into schema_migrations (name, checksum) values ($1, $2)', [
        name,
        checksum,
      ]);
    });
    added.push(name);
  }
  return added;
}

/** ALTER ROLE takes no parameters, so PostgreSQL quotes the password itself. */
export async function setAppPassword(client: Client, password: string): Promise<void> {
  const { rows } = await client.query<{ statement: string }>(
    `select format('alter role thw_app login password %L', $1::text) as statement`,
    [password],
  );
  const statement = rows[0]?.statement;
  if (statement) await client.query(statement);
}

export async function inTransaction<T>(client: Client, work: () => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    const result = await work();
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}
