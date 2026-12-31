import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { observeValkey } from '../src/platform/metrics.ts';
import { createValkey } from '../src/platform/valkey.ts';
import { metricValue, randomAddress, startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { SETUP_TIMEOUT_MS, VALKEY_URL } from './support/database.ts';

const PREFIX = `test-${randomBytes(6).toString('hex')}:`;
const newEmail = () => `${randomBytes(6).toString('hex')}@example.org`;

/** Two copies of the API with one database and one Valkey, as in production. */
let first: TestApp;
let second: TestApp;
let valkeys: Redis[];

async function connected(url: string): Promise<Redis> {
  const valkey = createValkey(url, () => undefined);
  await new Promise((resolve, reject) => {
    valkey.once('ready', resolve);
    valkey.once('close', () => reject(new Error('Valkey is not running')));
  });
  return valkey;
}

beforeAll(async () => {
  const url = `${VALKEY_URL}?keyPrefix=${PREFIX}`;
  valkeys = [await connected(url), await connected(url)];
  first = await startTestApp({ valkey: valkeys[0]! });
  second = await startTestApp({ valkey: valkeys[1]!, database: first.database });
}, SETUP_TIMEOUT_MS);

afterAll(async () => {
  await second.close();
  await first.close();
  for (const valkey of valkeys) valkey.disconnect();
  const cleaner = new Redis(VALKEY_URL);
  const keys = await cleaner.keys(`${PREFIX}*`);
  if (keys.length > 0) await cleaner.del(...keys);
  await cleaner.quit();
});

/** Sends one request after another, alternating between the copies. */
async function statuses(
  times: number,
  address: string,
  send: (visitor: Visitor) => ReturnType<Visitor['send']>,
) {
  const visitors = [new Visitor(first.app, address), new Visitor(second.app, address)];
  const responses = [];
  for (let i = 0; i < times; i += 1) {
    const visitor = visitors[i % 2]!;
    visitor.cookie = null;
    responses.push(await send(visitor));
  }
  return responses;
}

describe('limits', () => {
  it('are shared by all copies of the API', async () => {
    const responses = await statuses(11, randomAddress(), (visitor) =>
      visitor.post('/v1/auth/register', {
        email: newEmail(),
        password: 'x'.repeat(10),
        displayName: 'Ada',
      }),
    );
    // Copies share the counter, so the 11th is refused wherever it arrives.
    expect(responses.map((response) => response.statusCode)).toEqual([...Array(10).fill(201), 429]);
    const refused = responses[10]!;
    expect(refused.json().error.code).toBe('rate_limited');
    expect(refused.headers['cache-control']).toBe('private, no-store');
    const retryAfter = Number(refused.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(3_500);
    expect(retryAfter).toBeLessThanOrEqual(3_600);
    expect(await metricValue(first.metrics, 'thw_rate_limited_total', { limit: 'register' })).toBe(
      1,
    );
    // Hashed or not, no email is readable in a key.
    expect((await valkeys[0]!.keys('*')).join()).not.toContain('@');
  });

  it('protect one account from many addresses', async () => {
    const email = newEmail();
    const answers = [];
    for (let i = 0; i < 6; i += 1) {
      const app = i % 2 ? first.app : second.app;
      answers.push(await new Visitor(app).post('/v1/auth/login', { email, password: 'guess' }));
    }
    expect(answers.map((answer) => answer.statusCode)).toEqual([401, 401, 401, 401, 401, 429]);
    const other = await new Visitor(first.app).post('/v1/auth/login', {
      email: newEmail(),
      password: 'guess',
    });
    expect(other.statusCode).toBe(401);
  });

  it('protect many accounts from one address', async () => {
    const answers = await statuses(21, randomAddress(), (visitor) =>
      visitor.post('/v1/auth/login', { email: newEmail(), password: 'guess' }),
    );
    expect(answers.filter((answer) => answer.statusCode === 401)).toHaveLength(20);
    expect(answers[20]!.statusCode).toBe(429);
  });

  it('count attempts per person, not per address', async () => {
    const address = randomAddress();
    const busy = new Visitor(first.app, address);
    await busy.start();
    const { revision } = (await busy.get('/v1/lessons/home-row')).json();
    expect(revision).toBeDefined();
    const starts = [];
    for (let i = 0; i < 61; i += 1) {
      starts.push(
        await busy.start().then(
          () => 201,
          () => 429,
        ),
      );
    }
    expect(starts.filter((status) => status === 201)).toHaveLength(60);
    expect(starts.at(-1)).toBe(429);
    // A classmate behind the same address, with a session of their own.
    const classmate = new Visitor(second.app, randomAddress());
    await classmate.start();
    const sameRoom = new Visitor(second.app, address);
    sameRoom.cookie = classmate.cookie;
    await sameRoom.start();
  });

  it('do not apply to pages the web app reads for all visitors', async () => {
    const send = (headers: Record<string, string>) =>
      first.app.inject({ url: '/v1/packs', headers });
    const inside = await Promise.all(Array.from({ length: 620 }, () => send({})));
    expect(inside.every((response) => response.statusCode === 200)).toBe(true);

    const address = randomAddress();
    const outside = await Promise.all(
      Array.from({ length: 620 }, () => send({ 'x-forwarded-for': address })),
    );
    expect(outside.filter((response) => response.statusCode === 429)).toHaveLength(20);
    // Whatever the visitor claims, nginx adds the real address at the end.
    const spoofed = await send({ 'x-forwarded-for': `198.51.100.7, ${address}` });
    expect(spoofed.statusCode).toBe(429);
  });
});

describe('without Valkey', () => {
  it('requests are served, quickly, and the gauge says so', async () => {
    // Accepts connections and never answers: worse than a closed port.
    const silent = createServer(() => undefined);
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    const { port: silentPort } = silent.address() as AddressInfo;

    for (const url of ['redis://127.0.0.1:1', `redis://127.0.0.1:${silentPort}`]) {
      const changes: string[] = [];
      const valkey = createValkey(url, (state) => changes.push(state));
      const app = await startTestApp({ valkey, database: first.database });
      observeValkey(app.metrics, valkey);
      const person = new Visitor(app.app);
      const start = performance.now();
      const result = await person.practise();
      expect(result.passed).toBe(true);
      expect(performance.now() - start).toBeLessThan(2_500);
      expect(await metricValue(app.metrics, 'thw_valkey_up')).toBe(0);
      expect(changes).not.toContain('up');
      await app.close();
      valkey.disconnect();
    }
    silent.close();
  });

  it('is noticed again when it comes back', async () => {
    const valkey = await connected(VALKEY_URL);
    const app = await startTestApp({ valkey, database: first.database });
    observeValkey(app.metrics, valkey);
    expect(await metricValue(app.metrics, 'thw_valkey_up')).toBe(1);
    const back = new Promise((resolve) => valkey.once('ready', resolve));
    valkey.disconnect(true);
    expect((await new Visitor(app.app).get('/v1/packs')).statusCode).toBe(200);
    await back;
    expect(await metricValue(app.metrics, 'thw_valkey_up')).toBe(1);
    await app.close();
    valkey.disconnect();
  });
});
