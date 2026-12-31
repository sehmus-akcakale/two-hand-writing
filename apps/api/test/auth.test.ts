import { argon2Sync, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { metricValue, startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

const PASSWORD = 'correct horse battery';

let test: TestApp;
beforeAll(async () => {
  test = await startTestApp();
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

const visitor = () => new Visitor(test.app);
const newEmail = () => `${randomBytes(6).toString('hex')}@example.org`;

async function register(person: Visitor, email = newEmail()) {
  const response = await person.post('/v1/auth/register', {
    email,
    password: PASSWORD,
    displayName: 'Ada',
  });
  return { email, response };
}

/** The same browser with another cookie, as if it had kept the old one. */
function withCookie(cookie: string | null): Visitor {
  const copy = visitor();
  copy.cookie = cookie;
  return copy;
}

const statusOf = async (person: Visitor) => (await person.get('/v1/me')).json().status;

describe('registering', () => {
  it('turns a guest into a member, keeps the progress and ends the old token', async () => {
    const person = visitor();
    await person.practise();
    const guestCookie = person.cookie;
    const progress = (await person.get('/v1/me/progress')).json();
    const registrations = (await metricValue(test.metrics, 'thw_registrations_total')) ?? 0;

    const { email, response } = await register(person);
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ status: 'member', email, displayName: 'Ada' });
    expect(person.cookie).not.toBe(guestCookie);
    expect(await statusOf(person)).toBe('member');
    expect((await person.get('/v1/me/progress')).json()).toEqual(progress);
    expect(await statusOf(withCookie(guestCookie))).toBe('none');
    expect(await metricValue(test.metrics, 'thw_registrations_total')).toBe(registrations + 1);
  });

  it('works without practising first', async () => {
    const person = visitor();
    expect((await register(person)).response.statusCode).toBe(201);
    expect(await statusOf(person)).toBe('member');
  });

  it('stores an argon2id hash and only the hash of the token', async () => {
    const person = visitor();
    const { email } = await register(person);
    const { rows } = await test.database.admin.query(
      `select password_hash, encode(token_hash, 'hex') as token_hash, expires_at
       from users join sessions on user_id = id where email = $1`,
      [email],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(rows[0].token_hash).toHaveLength(64);
    const days = (rows[0].expires_at.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(30, 1);
  });

  it('refuses a known email, also in other letter case and at the same moment', async () => {
    const { email } = await register(visitor());
    const again = await register(visitor(), email.toUpperCase());
    expect([again.response.statusCode, again.response.json().error.code]).toEqual([
      409,
      'email_taken',
    ]);

    const wanted = newEmail();
    const both = await Promise.all([register(visitor(), wanted), register(visitor(), wanted)]);
    expect(both.map(({ response }) => response.statusCode).sort()).toEqual([201, 409]);
  });

  it('refuses somebody who is signed in, and a form that is sent twice', async () => {
    const member = visitor();
    await register(member);
    const again = await register(member);
    expect(again.response.json().error.code).toBe('already_signed_in');

    const guest = visitor();
    await guest.start();
    const first = withCookie(guest.cookie);
    const second = withCookie(guest.cookie);
    const both = await Promise.all([register(first), register(second)]);
    expect(both.map(({ response }) => response.statusCode).sort()).toEqual([201, 409]);
  });

  it('explains which values are wrong without repeating them', async () => {
    const response = await visitor().post('/v1/auth/register', {
      email: 'not-an-email',
      password: 'short-pw',
      displayName: '  ',
    });
    expect(response.statusCode).toBe(400);
    const { code, fields } = response.json().error;
    expect(code).toBe('invalid_request');
    expect(Object.keys(fields).sort()).toEqual(['displayName', 'email', 'password']);
    expect(fields.password).toBe('Use at least 10 characters');
    expect(response.body).not.toContain('short-pw');
  });
});

describe('signing in and out', () => {
  it('replaces the session of the browser and leaves the guest behind', async () => {
    const { email } = await register(visitor());
    const person = visitor();
    await person.practise();
    const guestCookie = person.cookie;

    const response = await person.post('/v1/auth/login', {
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'member', email });
    expect(person.cookie).not.toBe(guestCookie);
    expect((await person.get('/v1/me/progress')).json().items).toEqual([]);
    expect(await statusOf(withCookie(guestCookie))).toBe('none');
  });

  it('keeps other browsers signed in', async () => {
    const first = visitor();
    const { email } = await register(first);
    const second = visitor();
    await second.post('/v1/auth/login', { email, password: PASSWORD });
    await second.post('/v1/auth/logout');
    expect([await statusOf(first), await statusOf(second)]).toEqual(['member', 'none']);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const { email } = await register(visitor());
    const denied =
      (await metricValue(test.metrics, 'thw_logins_total', { outcome: 'denied' })) ?? 0;
    const wrong = await visitor().post('/v1/auth/login', { email, password: 'wrong password' });
    const unknown = await visitor().post('/v1/auth/login', {
      email: newEmail(),
      password: 'wrong password',
    });
    for (const response of [wrong, unknown]) {
      expect(response.statusCode).toBe(401);
      expect(response.headers['set-cookie']).toBeUndefined();
    }
    const withoutId = (body: { error: object }) => ({ ...body.error, requestId: '' });
    expect(withoutId(wrong.json())).toEqual(withoutId(unknown.json()));
    expect(withoutId(wrong.json())).toMatchObject({ code: 'invalid_login' });
    expect(await metricValue(test.metrics, 'thw_logins_total', { outcome: 'denied' })).toBe(
      denied + 2,
    );
  });

  it('upgrades a hash with old parameters', async () => {
    const { email } = await register(visitor());
    const salt = Buffer.alloc(16, 7);
    const weak = argon2Sync('argon2id', {
      message: PASSWORD,
      nonce: salt,
      memory: 8_192,
      passes: 1,
      parallelism: 1,
      tagLength: 32,
    });
    const encode = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');
    await test.database.admin.query('update users set password_hash = $2 where email = $1', [
      email,
      `$argon2id$v=19$m=8192,t=1,p=1$${encode(salt)}$${encode(weak)}`,
    ]);
    const login = () => visitor().post('/v1/auth/login', { email, password: PASSWORD });
    expect((await login()).statusCode).toBe(200);
    const { rows } = await test.database.admin.query(
      'select password_hash from users where email = $1',
      [email],
    );
    expect(rows[0].password_hash).toContain('m=19456,t=2,p=1');
    expect((await login()).statusCode).toBe(200);
  });

  it('ends the session on logout, which works without a body or a session', async () => {
    const person = visitor();
    await register(person);
    const cookie = person.cookie;
    const response = await person.post('/v1/auth/logout', undefined, {
      'content-type': 'application/json',
    });
    expect([response.statusCode, response.body]).toEqual([204, '']);
    expect(person.cookie).toBeNull();
    expect(await statusOf(withCookie(cookie))).toBe('none');
    expect((await visitor().post('/v1/auth/logout')).statusCode).toBe(204);
  });
});

describe('the session cookie', () => {
  it('is protected, and has the __Host- prefix on HTTPS only', async () => {
    const response = await visitor().post('/v1/auth/register', {
      email: newEmail(),
      password: PASSWORD,
      displayName: 'Ada',
    });
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toMatch(
      /^__Host-thw=[\w-]{43}; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );

    const plain = await startTestApp({
      database: test.database,
      config: { publicOrigin: 'http://localhost:8080' },
    });
    const person = new Visitor(plain.app);
    await person.start();
    expect(person.cookie).toMatch(/^thw=/);
    await plain.close();
  });

  it('is renewed once a day and dies after 30 days without a visit', async () => {
    const person = visitor();
    await person.start();
    const setExpiry = (interval: string) =>
      test.database.admin.query(
        `update sessions set expires_at = now() + $2::interval
         where token_hash = sha256(convert_to($1, 'UTF8'))`,
        [person.cookie!.split('=')[1], interval],
      );

    expect((await person.get('/v1/me')).headers['set-cookie']).toBeUndefined();
    await setExpiry('28 days 23 hours');
    expect((await person.get('/v1/me')).headers['set-cookie']).toContain('Max-Age=2592000');
    expect((await person.get('/v1/me')).headers['set-cookie']).toBeUndefined();

    await setExpiry('-1 second');
    const late = await person.get('/v1/me');
    expect(late.json().status).toBe('none');
    // The dead cookie is removed, so it isn't looked up again.
    expect(person.cookie).toBeNull();
  });

  it('is ignored when it is not one of ours', async () => {
    for (const value of ['x', 'a'.repeat(43), '%00', "' or 1=1 --"]) {
      expect(await statusOf(withCookie(`__Host-thw=${encodeURIComponent(value)}`))).toBe('none');
    }
  });
});
