import { connect } from 'node:net';
import type { AddressInfo } from 'node:net';
import { fastify } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorSchema } from '@thw/contracts';
import { createDatabase } from '../src/platform/database.ts';
import { registerErrorHandling } from '../src/platform/errors.ts';
import { registerHealthRoutes } from '../src/platform/health.ts';
import type { App } from '../src/platform/http.ts';
import { metricValue, ORIGIN, startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { TEXT, typeOut } from './support/content.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

let test: TestApp;
beforeAll(async () => {
  test = await startTestApp();
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

const visitor = () => new Visitor(test.app);

describe('cross-site writes', () => {
  const vital = { type: 'vital', name: 'LCP', value: 900, route: 'home' };
  const send = (headers: Record<string, string>) =>
    test.app.inject({
      method: 'POST',
      url: '/v1/telemetry',
      headers,
      payload: { events: [vital] },
    });

  it('are refused', async () => {
    for (const headers of [
      {},
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { 'sec-fetch-site': 'none' },
      { 'sec-fetch-site': 'cross-site', origin: ORIGIN },
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { origin: `${ORIGIN}.evil.example` },
    ]) {
      const response = await send(headers as Record<string, string>);
      expect([headers, response.statusCode]).toEqual([headers, 403]);
      expect(response.json().error.code).toBe('cross_site_request');
    }
  });

  it('are refused for every route that writes', async () => {
    const person = visitor();
    await person.start();
    for (const [method, url] of [
      ['POST', '/v1/attempts'],
      ['POST', '/v1/auth/login'],
      ['POST', '/v1/auth/logout'],
      ['POST', '/v1/auth/register'],
      ['PATCH', '/v1/me/preferences'],
      ['DELETE', '/v1/me'],
    ] as const) {
      const response = await person.send(method, url, {
        headers: { 'sec-fetch-site': 'cross-site' },
      });
      expect([url, response.statusCode]).toEqual([url, 403]);
    }
    expect((await person.get('/v1/me')).json().status).toBe('guest');
  });

  it('are told apart from our own by Sec-Fetch-Site, or by Origin in older browsers', async () => {
    expect((await send({ 'sec-fetch-site': 'same-origin' })).statusCode).toBe(204);
    expect((await send({ origin: ORIGIN })).statusCode).toBe(204);
  });

  it('do not matter for reading', async () => {
    const response = await test.app.inject({
      url: '/v1/packs',
      headers: { origin: 'https://evil.example' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('request bodies', () => {
  it('must be JSON', async () => {
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
      const response = await visitor().post('/v1/auth/login', 'email=a', { 'content-type': type });
      expect([type, response.statusCode]).toEqual([type, 415]);
      expect(response.json().error.code).toBe('unsupported_media_type');
    }
  });

  it('must be complete, known and small', async () => {
    const json = { 'content-type': 'application/json' };
    const broken = await visitor().post('/v1/auth/login', '{"email": "secret@', json);
    expect([broken.statusCode, broken.json().error.code]).toEqual([400, 'bad_request']);
    expect(broken.body).not.toContain('secret@');

    const missing = await visitor().post('/v1/auth/login', undefined, json);
    expect(missing.statusCode).toBe(400);

    const extra = { email: 'a@example.org', password: 'x', admin: true };
    expect((await visitor().post('/v1/auth/login', extra)).statusCode).toBe(400);

    const large = await visitor().post('/v1/auth/login', { email: 'x'.repeat(65 * 1024) });
    expect([large.statusCode, large.json().error.code]).toEqual([413, 'body_too_large']);
  });
});

describe('errors', () => {
  it('always have the shape of the contract, a request id and no caching', async () => {
    const urls = [
      '/nothing',
      '/v1/nothing',
      '/v1/me/stats',
      '/v1/lessons/%zz',
      `/v1/lessons/${'x'.repeat(150)}`,
    ];
    const statuses: number[] = [];
    for (const url of urls) {
      const response = await visitor().get(url);
      statuses.push(response.statusCode);
      const body = errorSchema.parse(response.json());
      expect(body.error.requestId).toBe(response.headers['x-request-id']);
      expect(response.headers['cache-control']).toBe('private, no-store');
    }
    expect(statuses).toEqual([404, 404, 401, 400, 414]);
  });

  it('never show what went wrong inside', async () => {
    const own = await startTestApp();
    try {
      await own.database.admin.query('drop table users cascade');
      const person = new Visitor(own.app);
      const response = await person.get('/v1/me', { cookie: `__Host-thw=${'a'.repeat(43)}` });
      expect(response.statusCode).toBe(500);
      expect(response.json().error).toMatchObject({ code: 'internal_error' });
      expect(response.body).not.toMatch(/users|relation|sql/i);
      const line = own.log.map((entry) => JSON.parse(entry)).find((entry) => entry.err);
      expect(line).toMatchObject({
        level: 'error',
        error_code: 'internal_error',
        request_id: response.json().error.requestId,
        err: { message: 'relation "users" does not exist' },
      });
    } finally {
      await own.close();
    }
  });
});

describe('request ids', () => {
  it('come from nginx when they look like one', async () => {
    const id = '4f9c0a51e2b84c7d9f00aa11bb22cc33';
    expect((await visitor().get('/v1/packs', { 'x-request-id': id })).headers['x-request-id']).toBe(
      id,
    );
    for (const bad of ['short', 'x'.repeat(65), 'has spaces in it', 'new\\nline-in-it']) {
      const response = await visitor().get('/v1/packs', { 'x-request-id': bad });
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe('the log', () => {
  it('has one line per request with exactly the documented fields', async () => {
    const own = await startTestApp({ database: test.database });
    const person = new Visitor(own.app);
    await person.get('/v1/lessons/home-row?utm=secret');
    await person.get('/v1/lessons/none');
    await own.app.inject('/healthz');
    await own.app.inject('/readyz');
    const lines = own.log.map((line) => JSON.parse(line));
    await own.close();

    const shared = {
      level: 'info',
      time: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
      service: 'api',
      version: 'test',
      msg: 'request completed',
      request_id: expect.any(String),
      method: 'GET',
      route: '/v1/lessons/:slug',
      duration_ms: expect.any(Number),
    };
    expect(lines).toEqual([
      { ...shared, status: 200 },
      { ...shared, status: 404, error_code: 'lesson_not_found' },
    ]);
  });

  it('never contains an email, password, cookie, token or ticket', async () => {
    const own = await startTestApp({ config: { logLevel: 'trace' } });
    const person = new Visitor(own.app);
    const email = 'private.person@example.org';
    const password = 'my very secret password';
    const secrets = [email, email.toUpperCase(), password, 'Private Name'];
    const remember = () => secrets.push(person.cookie!.split('=')[1]!);

    const ticket = await person.start();
    remember();
    secrets.push(ticket.ticket, ...ticket.ticket.split('.'));
    await person.finish(ticket);
    await person.finish({ ...ticket, ticket: `${ticket.ticket}x` });
    const account = { email, password, displayName: 'Private Name' };
    await person.post('/v1/auth/register', account);
    remember();
    await new Visitor(own.app).post('/v1/auth/register', account);
    await person.post('/v1/auth/login', { email, password: `${password}!` });
    await person.post('/v1/auth/login', { email, password });
    remember();
    await person.post('/v1/auth/login', `{"email":"${email}", "password":"${password}`, {
      'content-type': 'application/json',
      authorization: `Bearer ${password}`,
    });
    await person.get(`/v1/${encodeURIComponent(email)}?password=${encodeURIComponent(password)}`);

    // PostgreSQL quotes the whole row in the details of such an error.
    await own.database.admin.query('alter table users add check (false) not valid');
    const second = { ...account, email: 'second.person@example.org' };
    secrets.push(second.email);
    const failed = await new Visitor(own.app).post('/v1/auth/register', second);
    expect(failed.statusCode).toBe(500);
    own.app.log.info({ email, headers: { cookie: person.cookie }, body: account }, 'careless');

    const log = own.log.join('');
    await own.close();
    expect(own.log.length).toBeGreaterThan(10);
    expect(log).toContain('"status":500');
    for (const secret of secrets) expect(log).not.toContain(secret);
  });
});

describe('metrics', () => {
  it('use route templates and count what happened', async () => {
    const person = visitor();
    await person.practise();
    await person.get('/v1/lessons/some-unknown-lesson');
    await person.get('/wp-login.php');
    const text = await test.metrics.registry.metrics();
    expect(text).toContain('route="/v1/attempts/:id/finish"');
    expect(text).toContain('route="unmatched"');
    expect(text).not.toMatch(/some-unknown-lesson|wp-login|healthz/);
    expect(text).toMatch(/http_request_duration_seconds_bucket\{le="0.3"/);
    for (const outcome of ['started', 'passed']) {
      const labels = { kind: 'typing-drill', stage: 'shadow', outcome };
      expect(await metricValue(test.metrics, 'thw_attempts_total', labels)).toBeGreaterThan(0);
    }
    expect(await metricValue(test.metrics, 'thw_guests_total')).toBeGreaterThan(0);
  });

  it('take browser measurements in seconds, and log one browser error per request', async () => {
    const own = await startTestApp({ database: test.database });
    // There before the first event, or Prometheus misses it.
    expect(await metricValue(own.metrics, 'thw_client_errors_total', { route: 'lesson' })).toBe(0);
    const unseen = { kind: 'code-problem', stage: 'recall', outcome: 'failed' };
    expect(await metricValue(own.metrics, 'thw_attempts_total', unseen)).toBe(0);
    const error = (message: string) => ({ type: 'error', message, route: 'lesson' });
    const response = await new Visitor(own.app).post('/v1/telemetry', {
      events: [
        { type: 'vital', name: 'LCP', value: 2_400, route: 'lesson' },
        { type: 'vital', name: 'CLS', value: 0.04, route: 'lesson' },
        error('first'),
        error('second'),
      ],
    });
    expect([response.statusCode, response.body]).toEqual([204, '']);
    const text = await own.metrics.registry.metrics();
    const lines = own.log.filter((line) => line.includes('browser error'));
    await own.close();
    expect(text).toContain('thw_web_vital_seconds_sum{name="LCP",route="lesson"} 2.4');
    expect(text).toContain('thw_web_vital_cls_sum{route="lesson"} 0.04');
    expect(text).toContain('thw_client_errors_total{route="lesson"} 2');
    expect(lines).toHaveLength(1);
  });
});

describe('health', () => {
  it('is ready until shutdown begins, and alive all the time', async () => {
    expect((await test.app.inject('/readyz')).statusCode).toBe(200);
    test.lifecycle.shuttingDown = true;
    const ready = await test.app.inject('/readyz');
    const alive = await test.app.inject('/healthz');
    test.lifecycle.shuttingDown = false;
    expect([ready.statusCode, ready.json().error.code, alive.statusCode]).toEqual([
      503,
      'not_ready',
      200,
    ]);
  });

  it('is not ready when the database does not answer within a second', async () => {
    const config = { ...test.database.config, poolMax: 1 };
    const db = createDatabase(config, () => undefined);
    const app: App = fastify().withTypeProvider<ZodTypeProvider>();
    app.setValidatorCompiler(validatorCompiler).setSerializerCompiler(serializerCompiler);
    registerErrorHandling(app);
    registerHealthRoutes(app, db, { shuttingDown: false });
    const busy = db.query('select pg_sleep(2)');
    const start = performance.now();
    const response = await app.inject('/readyz');
    expect(response.statusCode).toBe(503);
    expect(performance.now() - start).toBeLessThan(1_500);
    await busy;
    await db.close();
  });
});

describe('the API description', () => {
  it('lists every public route', async () => {
    const document = (await visitor().get('/v1/openapi.json')).json();
    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual([
      '/v1/attempts',
      '/v1/attempts/{id}/finish',
      '/v1/auth/login',
      '/v1/auth/logout',
      '/v1/auth/register',
      '/v1/lessons',
      '/v1/lessons/{slug}',
      '/v1/me',
      '/v1/me/preferences',
      '/v1/me/progress',
      '/v1/me/stats',
      '/v1/packs',
      '/v1/telemetry',
    ]);
    const start = document.paths['/v1/attempts'].post;
    expect(start.requestBody.content['application/json'].schema.required).toContain('revision');
    expect(Object.keys(start.responses)).toEqual(expect.arrayContaining(['201', '4XX']));
  });
});

describe('a lost database connection', () => {
  it('does not take the process down', async () => {
    const person = visitor();
    const ticket = await person.start();
    await test.database.admin.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
       where datname = current_database() and usename = 'thw_app'`,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await person.finish(ticket, typeOut(TEXT))).statusCode).toBe(200);
  });
});

describe('a request that is not HTTP', () => {
  it('only costs its own connection', async () => {
    const own = await startTestApp({ database: test.database });
    await own.app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = own.app.server.address() as AddressInfo;
    const answer = await new Promise<string>((resolve) => {
      let text = '';
      const socket = connect(port, '127.0.0.1', () => socket.write('hello\r\n\r\n'));
      socket.on('data', (chunk) => (text += chunk)).on('close', () => resolve(text));
    });
    expect(answer).toContain('400 Bad Request');
    expect((await fetch(`http://127.0.0.1:${port}/healthz`)).status).toBe(200);
    await own.close();
  });
});
