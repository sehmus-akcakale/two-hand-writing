import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { Client } from 'pg';
import type { Catalog } from '@thw/content-schema';
import type { DatabaseConfig } from '../../src/config.ts';
import { importCatalog } from '../../src/modules/catalog/import.ts';
import { applyMigrations, setAppPassword } from '../../src/platform/migrations.ts';

/** The tests need real servers and fail, not skip, when they are missing. */
const SERVER = new URL(
  process.env.TEST_DATABASE_URL ?? 'postgres://postgres:test@127.0.0.1:55432/thw_test',
);
export const VALKEY_URL = process.env.TEST_VALKEY_URL ?? 'redis://127.0.0.1:56379';
export const MIGRATIONS = path.join(import.meta.dirname, '../../migrations');
const APP_PASSWORD = 'app-role-password-in-tests';

/** Any fixed number: only test files take this lock, in the shared database. */
const SETUP_LOCK = 7_417_999;

export interface TestDatabase {
  name: string;
  /** How the API connects: as the restricted role. */
  config: DatabaseConfig;
  /** Superuser connection for looking behind the scenes. */
  admin: Client;
  import(catalog: Catalog): Promise<void>;
  drop(): Promise<void>;
}

export async function connectAsAdmin(database: string): Promise<Client> {
  const url = new URL(SERVER);
  url.pathname = `/${database}`;
  const client = new Client({ connectionString: url.href });
  // Dropping a database ends its connections, which is not a test failure.
  client.on('error', () => undefined);
  await client.connect();
  return client;
}

/** Roles belong to the whole server, so files must not set them up at once. */
export async function withSetupLock<T>(work: (server: Client) => Promise<T>): Promise<T> {
  const server = await connectAsAdmin(SERVER.pathname.slice(1));
  try {
    await server.query('select pg_advisory_lock($1)', [SETUP_LOCK]);
    return await work(server);
  } finally {
    await server.end();
  }
}

/** An empty database. The name is random, so files can run side by side. */
export async function createEmptyDatabase(): Promise<{
  name: string;
  admin: Client;
  config: DatabaseConfig;
  drop(): Promise<void>;
}> {
  const name = `thw_test_${randomBytes(6).toString('hex')}`;
  await withSetupLock((server) => server.query(`create database ${name}`));
  const admin = await connectAsAdmin(name);
  return {
    name,
    admin,
    config: {
      host: SERVER.hostname,
      port: Number(SERVER.port),
      database: name,
      user: decodeURIComponent(SERVER.username),
      password: decodeURIComponent(SERVER.password),
    },
    drop: async () => {
      await admin.end().catch(() => undefined);
      await withSetupLock((server) => server.query(`drop database if exists ${name} with (force)`));
    },
  };
}

export async function createTestDatabase(catalog: Catalog): Promise<TestDatabase> {
  const { name, admin, config, drop } = await createEmptyDatabase();
  await withSetupLock(async () => {
    await applyMigrations(admin, MIGRATIONS);
    await setAppPassword(admin, APP_PASSWORD);
  });
  await importCatalog(admin, catalog, 'commit1');
  return {
    name,
    admin,
    config: { ...config, user: 'thw_app', password: APP_PASSWORD },
    import: async (next) => {
      await importCatalog(admin, next, 'commit2');
    },
    drop,
  };
}

/** For `beforeAll`: files wait for each other while roles are set up. */
export const SETUP_TIMEOUT_MS = 60_000;
