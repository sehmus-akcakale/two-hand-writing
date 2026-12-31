import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AttemptTicket, LessonDetail } from '@thw/contracts';
import type { ApiConfig } from '../src/config.ts';
import { startServer } from '../src/server.ts';
import { DEFAULT_CATALOG, ORIGIN, TICKET_SECRETS } from './support/app.ts';
import { TEXT, typeOut } from './support/content.ts';
import { createTestDatabase, SETUP_TIMEOUT_MS, VALKEY_URL } from './support/database.ts';
import type { TestDatabase } from './support/database.ts';

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase(DEFAULT_CATALOG);
}, SETUP_TIMEOUT_MS);
afterAll(() => database.drop());

const config = (): ApiConfig => ({
  port: 0,
  host: '127.0.0.1',
  metricsPort: 0,
  publicOrigin: ORIGIN,
  database: database.config,
  databasePoolMax: 5,
  valkeyUrl: VALKEY_URL,
  ticketSecrets: TICKET_SECRETS,
  trustedProxyHops: 0,
  logLevel: 'info',
  version: 'test',
});

const post = (port: number, url: string, body: object, cookie = '') =>
  fetch(`http://127.0.0.1:${port}${url}`, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  });

/** Starts an attempt over the network and returns a function that finishes it. */
async function startAttempt(port: number): Promise<() => Promise<Response>> {
  const found = await fetch(`http://127.0.0.1:${port}/v1/lessons/home-row`);
  const lesson = (await found.json()) as LessonDetail;
  const response = await post(port, '/v1/attempts', {
    lesson: 'home-row',
    exercise: 'python',
    revision: lesson.exerciseRevisions.python!,
    stage: 'shadow',
    layout: 'us-qwerty',
    errorPolicy: 'stop',
  });
  const { attemptId, ticket } = (await response.json()) as AttemptTicket;
  const cookie = response.headers.getSetCookie()[0]!.split(';')[0]!;
  return () => post(port, `/v1/attempts/${attemptId}/finish`, { ticket, ...typeOut(TEXT) }, cookie);
}

/** Locks everybody's row, so that a finish has to wait. */
async function holdUp(): Promise<() => Promise<void>> {
  await database.admin.query('begin');
  await database.admin.query('select id from users for update');
  return async () => {
    await database.admin.query('commit');
  };
}

const waiting = async () => {
  const { rows } = await database.admin.query(
    `select count(*)::integer as n from pg_stat_activity
     where datname = current_database() and wait_event_type = 'Lock'`,
  );
  return rows[0].n;
};

/** `stop` may wait for connections; the default of five seconds is too close. */
const TIMEOUT_MS = 20_000;

describe('startServer', { timeout: TIMEOUT_MS }, () => {
  it('serves metrics on its own port only', async () => {
    const server = await startServer(config(), { logStream: { write: () => undefined } });
    try {
      await (
        await startAttempt(server.port)
      )();
      const response = await fetch(`http://127.0.0.1:${server.metricsPort}/metrics`);
      expect(response.headers.get('content-type')).toContain('text/plain');
      const text = await response.text();
      for (const line of [
        'process_cpu_seconds_total ',
        'nodejs_eventloop_lag_seconds ',
        'thw_valkey_up 1',
        'thw_db_pool_connections{state="waiting"} 0',
        'thw_attempts_total{kind="typing-drill",stage="shadow",outcome="passed"} 1',
        'thw_content_info{revision=',
      ]) {
        expect(text).toContain(line);
      }
      expect((await fetch(`http://127.0.0.1:${server.metricsPort}/`)).status).toBe(404);
      expect((await fetch(`http://127.0.0.1:${server.port}/metrics`)).status).toBe(404);
    } finally {
      await server.stop();
    }
  });

  it('finishes a request in progress before it stops', async () => {
    const log: string[] = [];
    const server = await startServer(config(), { logStream: { write: (line) => log.push(line) } });
    const finish = await startAttempt(server.port);
    const letGo = await holdUp();
    const request = finish();
    await expect.poll(waiting).toBe(1);

    const start = performance.now();
    let stopped = false;
    const stopping = server.stop().then(() => (stopped = true));
    await expect.poll(() => canConnect(server.port)).toBe(false);
    expect(stopped).toBe(false);

    await letGo();
    const response = await request;
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ passed: true });
    await stopping;
    // The connection closes with its answer instead of being kept for later.
    expect(response.headers.get('connection')).toBe('close');
    expect(performance.now() - start).toBeLessThan(3_000);
    expect(await canConnect(server.metricsPort)).toBe(false);
    expect(log.join('')).toContain('"msg":"stopped"');
    expect(log.join('')).not.toMatch(/"level":"(warn|error)"/);
    const { rows } = await database.admin.query(
      `select count(*)::integer as n from pg_stat_activity
       where datname = current_database() and usename = 'thw_app'`,
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('when Valkey', { timeout: TIMEOUT_MS }, () => {
  it('and the database are away at the start, the API still starts', async () => {
    const log: string[] = [];
    const unreachable = { ...database.config, port: 1 };
    const server = await startServer(
      { ...config(), database: unreachable, valkeyUrl: 'redis://127.0.0.1:1' },
      { logStream: { write: (line) => log.push(line) } },
    );
    const status = async (url: string) =>
      (await fetch(`http://127.0.0.1:${server.port}${url}`)).status;
    expect(await status('/healthz')).toBe(200);
    expect(await status('/readyz')).toBe(503);
    expect(await status('/v1/lessons')).toBe(500);
    await expect.poll(() => log.join('')).toContain('valkey unavailable');
    await server.stop();
  });

  it('closes the connection in good order, the API keeps running', async () => {
    // Greets like Valkey, then hangs up without an error, as in a restart.
    const valkey = createServer((socket) => socket.on('data', () => socket.end()));
    valkey.listen(0, '127.0.0.1');
    await once(valkey, 'listening');
    const { port } = valkey.address() as AddressInfo;
    const log: string[] = [];
    const server = await startServer(
      { ...config(), valkeyUrl: `redis://127.0.0.1:${port}` },
      { logStream: { write: (line) => log.push(line) } },
    );
    await expect.poll(() => log.join('')).toContain('valkey unavailable');
    expect((await fetch(`http://127.0.0.1:${server.port}/healthz`)).status).toBe(200);
    await server.stop();
    valkey.close();
  });
});

describe('the process', () => {
  const main = path.join(import.meta.dirname, '../src/main.ts');
  /** Windows can't send SIGTERM, so there a message stands in for the signal. */
  const signalByMessage = `data:text/javascript,process.on('message', (name) => process.emit(name))`;

  async function run(env: Record<string, string>) {
    const child = spawn(process.execPath, ['--import', signalByMessage, main], {
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env },
      stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
    });
    let output = '';
    child.stdout!.on('data', (chunk) => (output += chunk));
    return { child, output: () => output, exit: once(child, 'exit') };
  }

  const terminate = (child: ChildProcess) =>
    process.platform === 'win32' ? child.send('SIGTERM') : child.kill('SIGTERM');

  it('answers the request in progress after SIGTERM and exits with 0', async () => {
    const port = await freePort();
    const { child, output, exit } = await run({
      PORT: String(port),
      METRICS_PORT: String(await freePort()),
      HOST: '127.0.0.1',
      PUBLIC_ORIGIN: ORIGIN,
      DATABASE_HOST: database.config.host,
      DATABASE_PORT: String(database.config.port),
      DATABASE_NAME: database.config.database,
      DATABASE_PASSWORD: database.config.password,
      TICKET_SECRETS: TICKET_SECRETS.join(','),
      TRUSTED_PROXY_HOPS: '0',
    });
    try {
      await expect.poll(() => canConnect(port), { timeout: 15_000 }).toBe(true);
      const finish = await startAttempt(port);
      const letGo = await holdUp();
      const request = finish();
      await expect.poll(waiting).toBe(1);
      terminate(child);
      await expect.poll(output).toContain('shutting down');
      await letGo();
      expect((await request).status).toBe(200);
      expect(await exit).toEqual([0, null]);
      for (const line of output().trim().split('\n')) expect(() => JSON.parse(line)).not.toThrow();
    } finally {
      child.kill('SIGKILL');
    }
  }, 30_000);

  it('says which setting is missing and exits with 1', async () => {
    const { output, exit } = await run({ PUBLIC_ORIGIN: ORIGIN });
    expect(await exit).toEqual([1, null]);
    const line = JSON.parse(output());
    expect(line).toMatchObject({ level: 'error', service: 'api', msg: 'start failed' });
    expect(line.reason).toContain('TICKET_SECRETS: is required');
  }, 30_000);
});

async function canConnect(port: number): Promise<boolean> {
  return fetch(`http://127.0.0.1:${port}/`).then(
    () => true,
    () => false,
  );
}

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}
