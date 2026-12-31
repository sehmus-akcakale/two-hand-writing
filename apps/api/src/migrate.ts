import path from 'node:path';
import { Client } from 'pg';
import { loadMigrateConfig } from './config.ts';
import { importCatalog, readCatalogFile } from './modules/catalog/import.ts';
import { writeLog } from './platform/logging.ts';
import { applyMigrations, setAppPassword, withMigrationLock } from './platform/migrations.ts';

/**
 * Runs once per release, before the new version of the API starts: applies new
 * migrations, sets the password of the API's role and imports the content.
 */

// Next to this file after bundling, one folder up when run from src/.
const isBundled = import.meta.filename.endsWith('.js');
const migrationsDirectory = path.join(import.meta.dirname, isBundled ? '.' : '..', 'migrations');
const defaultCatalog = path.join(import.meta.dirname, isBundled ? '.' : '../dist', 'catalog.json');

const log = (msg: string, fields?: Record<string, unknown>) =>
  writeLog('info', 'migrate', msg, fields);

try {
  const config = loadMigrateConfig(process.env);
  const catalog = await readCatalogFile(config.catalogPath ?? defaultCatalog);

  const client = new Client({
    ...config.database,
    application_name: 'thw-migrate',
    connectionTimeoutMillis: 10_000,
  });
  await client.connect();
  try {
    await withMigrationLock(client, async () => {
      const applied = await applyMigrations(client, migrationsDirectory);
      log('migrations applied', { files: applied });
      await setAppPassword(client, config.appPassword);
      const { changed } = await importCatalog(client, catalog, config.gitCommit);
      log('content imported', {
        revision: catalog.revision,
        lessons: catalog.lessons.length,
        changed,
      });
    });
  } finally {
    await client.end();
  }
} catch (error) {
  writeLog('error', 'migrate', 'migration failed', {
    reason: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
}
