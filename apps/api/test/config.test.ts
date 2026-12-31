import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadApiConfig, loadMigrateConfig } from '../src/config.ts';
import { trustProxies } from '../src/platform/http.ts';

const SECRET = 's3cr3t-'.repeat(6);
const valid = {
  DATABASE_HOST: 'db',
  DATABASE_PASSWORD: 'pw',
  PUBLIC_ORIGIN: 'https://example.org',
  TICKET_SECRETS: `${SECRET},${'b'.repeat(32)}`,
};

const messageOf = (load: () => unknown): string => {
  try {
    load();
    return '';
  } catch (error) {
    return (error as Error).message;
  }
};

describe('loadApiConfig', () => {
  it('has the documented defaults', () => {
    expect(loadApiConfig({ ...valid, VALKEY_URL: '', LOG_LEVEL: '' })).toEqual({
      port: 4000,
      host: '0.0.0.0',
      metricsPort: 9464,
      publicOrigin: 'https://example.org',
      database: { host: 'db', port: 5432, database: 'thw', user: 'thw_app', password: 'pw' },
      databasePoolMax: 10,
      valkeyUrl: null,
      ticketSecrets: [SECRET, 'b'.repeat(32)],
      trustedProxyHops: 1,
      logLevel: 'info',
      version: 'dev',
    });
  });

  it('names every wrong setting but never shows a value', () => {
    const message = messageOf(() =>
      loadApiConfig({
        ...valid,
        DATABASE_HOST: undefined,
        PORT: '99999',
        PUBLIC_ORIGIN: 'https://example.org/path',
        TICKET_SECRETS: `${SECRET},hunter2`,
        VALKEY_URL: 'http://:hunter2@cache',
      }),
    );
    for (const name of ['DATABASE_HOST', 'PORT', 'PUBLIC_ORIGIN', 'TICKET_SECRETS', 'VALKEY_URL']) {
      expect(message).toContain(`- ${name}: `);
    }
    expect(message).not.toMatch(/hunter2|s3cr3t|99999/);
  });

  it('reads secrets from files', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'thw-config-'));
    const file = path.join(folder, 'password');
    await writeFile(file, 'from-file\n');
    const { DATABASE_PASSWORD: _direct, ...rest } = valid;
    const config = loadApiConfig({ ...rest, DATABASE_PASSWORD_FILE: file });
    expect(config.database.password).toBe('from-file');
    expect(messageOf(() => loadApiConfig({ ...valid, DATABASE_PASSWORD_FILE: file }))).toContain(
      'either DATABASE_PASSWORD or DATABASE_PASSWORD_FILE',
    );
    await rm(folder, { recursive: true });
    expect(messageOf(() => loadApiConfig({ ...rest, DATABASE_PASSWORD_FILE: file }))).toContain(
      "DATABASE_PASSWORD_FILE: the file can't be read",
    );
  });
});

describe('loadMigrateConfig', () => {
  it('only accepts printable passwords for the role of the API', () => {
    const settings = { DATABASE_HOST: 'db', DATABASE_PASSWORD: 'pw' };
    expect(
      loadMigrateConfig({ ...settings, APP_DATABASE_PASSWORD: `it's"fine\\` }).appPassword,
    ).toBe(`it's"fine\\`);
    for (const password of ['', 'two words', 'line\nbreak', 'şifre']) {
      expect(
        messageOf(() => loadMigrateConfig({ ...settings, APP_DATABASE_PASSWORD: password })),
      ).toContain('APP_DATABASE_PASSWORD');
    }
  });
});

describe('trustProxies', () => {
  it('needs a private address next to us and counts the rest', () => {
    expect(trustProxies(0)).toBe(false);
    const one = trustProxies(1) as (address: string, hop: number) => boolean;
    for (const address of ['172.18.0.5', '::ffff:10.0.0.2', '127.0.0.1', '::1', 'fd00::3']) {
      expect([address, one(address, 0)]).toEqual([address, true]);
    }
    expect(one('203.0.113.9', 0)).toBe(false);
    expect(one('172.18.0.5', 1)).toBe(false);
    const two = trustProxies(2) as (address: string, hop: number) => boolean;
    expect(two('203.0.113.9', 1)).toBe(true);
  });
});
