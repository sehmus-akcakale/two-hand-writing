import { createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { importCatalog, readCatalogFile } from '../src/modules/catalog/import.ts';
import { createDatabase } from '../src/platform/database.ts';
import { applyMigrations, setAppPassword, withMigrationLock } from '../src/platform/migrations.ts';
import { catalogOf, drill } from './support/content.ts';
import {
  createEmptyDatabase,
  createTestDatabase,
  MIGRATIONS,
  SETUP_TIMEOUT_MS,
  withSetupLock,
} from './support/database.ts';
import type { TestDatabase } from './support/database.ts';

describe('applyMigrations', () => {
  let database: Awaited<ReturnType<typeof createEmptyDatabase>>;
  let folder: string;

  beforeEach(async () => {
    database = await createEmptyDatabase();
    folder = await mkdtemp(path.join(tmpdir(), 'thw-migrations-'));
    await cp(MIGRATIONS, folder, { recursive: true });
    return async () => {
      await database.drop();
      await rm(folder, { recursive: true });
    };
  }, SETUP_TIMEOUT_MS);

  const apply = () => withSetupLock(() => applyMigrations(database.admin, folder));
  const applied = async () => {
    const { rows } = await database.admin.query('select * from schema_migrations order by name');
    return rows;
  };

  it('applies each file once', async () => {
    expect(await apply()).toEqual(['0001_init.sql']);
    const before = await applied();
    expect(await apply()).toEqual([]);
    expect(await applied()).toEqual(before);

    await writeFile(path.join(folder, '0002_more.sql'), 'create table more (id integer);');
    expect(await apply()).toEqual(['0002_more.sql']);
  });

  it('refuses a file that was changed later, but not other line endings', async () => {
    await apply();
    const file = path.join(folder, '0001_init.sql');
    const sql = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');
    await writeFile(file, sql.replaceAll('\n', '\r\n'));
    expect(await apply()).toEqual([]);
    await writeFile(file, `${sql}\n-- changed`);
    await expect(apply()).rejects.toThrow('0001_init.sql was changed after it was applied');
  });

  it('undoes a file that fails half way', async () => {
    await writeFile(
      path.join(folder, '0002_broken.sql'),
      'create table half (id integer); select no_such_function();',
    );
    await expect(apply()).rejects.toThrow('no_such_function');
    expect(await applied()).toHaveLength(1);
    const { rows } = await database.admin.query(`select to_regclass('half') as half`);
    expect(rows[0].half).toBeNull();
  });

  it('waits for another migration job', async () => {
    const other = new Client(database.config);
    await other.connect();
    const order: string[] = [];
    let release = () => {};
    const first = withMigrationLock(database.admin, async () => {
      order.push('first starts');
      await new Promise<void>((resolve) => (release = resolve));
      order.push('first ends');
    });
    await expect.poll(() => order).toEqual(['first starts']);
    const second = withMigrationLock(other, async () => {
      order.push('second starts');
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    release();
    await Promise.all([first, second]);
    await other.end();
    expect(order).toEqual(['first starts', 'first ends', 'second starts']);
  });
});

describe('after a migration', () => {
  const catalog = catalogOf({ basics: [drill('home-row'), drill('top-row')] });
  let database: TestDatabase;
  beforeAll(async () => {
    database = await createTestDatabase(catalog);
  }, SETUP_TIMEOUT_MS);
  afterAll(() => database.drop());

  /** Row versions of every content table: any write would change them. */
  async function rowVersions(): Promise<unknown[]> {
    const tables = ['packs', 'lessons', 'exercises', 'exercise_revisions', 'content_imports'];
    const { rows } = await database.admin.query(
      tables
        .map((table) => `select '${table}' as name, xmin::text, ctid::text from ${table}`)
        .join(' union all ') + ' order by 1, 3',
    );
    return rows;
  }

  it('importing the same catalog again writes nothing', async () => {
    const before = await rowVersions();
    expect(await importCatalog(database.admin, catalog, 'another-commit')).toEqual({
      changed: false,
    });
    expect(await rowVersions()).toEqual(before);
  });

  it('going back to earlier content is a change, and no text is lost', async () => {
    const changed = catalogOf({ basics: [drill('home-row', { exercises: [{ text: 'new' }] })] });
    expect((await importCatalog(database.admin, changed, null)).changed).toBe(true);
    expect((await importCatalog(database.admin, catalog, null)).changed).toBe(true);
    const { rows } = await database.admin.query(
      `select l.slug, l.retired_at, count(r.id)::integer as texts
       from lessons l join exercises e on e.lesson_id = l.id
       join exercise_revisions r on r.exercise_id = e.id
       group by l.id order by l.position`,
    );
    expect(rows).toEqual([
      { slug: 'home-row', retired_at: null, texts: 2 },
      { slug: 'top-row', retired_at: null, texts: 1 },
    ]);
  });

  it('refuses a catalog file that is empty or damaged', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'thw-catalog-'));
    const file = path.join(folder, 'catalog.json');
    await writeFile(file, JSON.stringify({ ...catalog, packs: [], lessons: [] }));
    await expect(readCatalogFile(file)).rejects.toThrow('packs');
    await writeFile(file, JSON.stringify(catalog));
    expect(await readCatalogFile(file)).toEqual(catalog);
    await rm(folder, { recursive: true });
  });

  it('the API connects as thw_app, which cannot delete attempts or change content', async () => {
    const db = createDatabase({ ...database.config, poolMax: 1 }, () => undefined);
    const { rows } = await db.query(
      `select current_user as name, rolsuper from pg_roles where rolname = current_user`,
    );
    expect(rows).toEqual([{ name: 'thw_app', rolsuper: false }]);
    for (const statement of [
      'delete from attempts',
      'update attempts set wpm = 300',
      'delete from exercise_progress',
      `update lessons set title = 'x'`,
      'insert into content_imports (catalog_revision, lessons) values (1, 1)',
      'select * from schema_migrations',
      'create table mine (id integer)',
      'drop table attempts',
    ]) {
      await expect(db.query(statement), statement).rejects.toThrow(
        /permission denied|must be owner/,
      );
    }
    await db.close();
  });

  it('quotes any printable password', async () => {
    const difficult = `it's"a\\pass$$word;--`;
    // All test files share this role, so the change is never committed. The
    // stored verifier shows whether PostgreSQL got exactly this password.
    const verifier = await withSetupLock(async (server) => {
      await server.query('begin');
      await setAppPassword(server, difficult);
      const { rows } = await server.query(
        `select rolpassword from pg_authid where rolname = 'thw_app'`,
      );
      await server.query('rollback');
      return rows[0].rolpassword as string;
    });
    const [, iterations, salt, storedKey] =
      /^SCRAM-SHA-256\$(\d+):([^$]+)\$([^:]+):/.exec(verifier) ?? [];
    const salted = pbkdf2Sync(
      difficult,
      Buffer.from(salt!, 'base64'),
      Number(iterations),
      32,
      'sha256',
    );
    const clientKey = createHmac('sha256', salted).update('Client Key').digest();
    expect(createHash('sha256').update(clientKey).digest('base64')).toBe(storedKey);
  });
});
