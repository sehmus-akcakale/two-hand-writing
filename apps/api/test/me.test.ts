import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

const DEFAULTS = {
  layout: 'us-qwerty',
  errorPolicy: 'advance',
  showKeyboard: true,
  sound: false,
  theme: 'system',
  preferredExercise: null,
};

let test: TestApp;
beforeAll(async () => {
  test = await startTestApp();
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

/** A guest and their id in the database. */
async function guest(): Promise<{ person: Visitor; id: string }> {
  const person = new Visitor(test.app);
  const { ticket } = await person.start();
  const contents = JSON.parse(Buffer.from(ticket.split('.')[0]!, 'base64url').toString());
  return { person, id: contents.userId };
}

const sql = (text: string, values: unknown[]) => test.database.admin.query(text, values);

describe('GET /v1/me', () => {
  it('does not create anybody', async () => {
    const response = await new Visitor(test.app).get('/v1/me');
    expect(response.json()).toEqual({
      status: 'none',
      displayName: null,
      email: null,
      preferences: DEFAULTS,
    });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('private, no-store');
  });
});

describe('preferences', () => {
  it('are changed one by one and survive changes at the same time', async () => {
    const { person } = await guest();
    const patch = (body: object) => person.send('PATCH', '/v1/me/preferences', { body });
    await Promise.all([
      patch({ theme: 'dark' }),
      patch({ sound: true }),
      patch({ layout: 'tr-q' }),
    ]);
    const last = await patch({ preferredExercise: 'python' });
    const expected = {
      ...DEFAULTS,
      theme: 'dark',
      sound: true,
      layout: 'tr-q',
      preferredExercise: 'python',
    };
    expect(last.json()).toEqual(expected);
    expect((await person.get('/v1/me')).json().preferences).toEqual(expected);
    expect((await patch({ theme: 'pink' })).statusCode).toBe(400);
    expect((await patch({ unknown: 1 })).statusCode).toBe(400);
  });

  it('tolerate stored values this version does not know', async () => {
    const { person, id } = await guest();
    const stored = { theme: 'sepia', sound: true, removed: 1, constructor: 2 };
    await sql('update users set preferences = $2 where id = $1', [id, JSON.stringify(stored)]);
    expect((await person.get('/v1/me')).json().preferences).toEqual({ ...DEFAULTS, sound: true });
  });

  it('need a session', async () => {
    const response = await new Visitor(test.app).send('PATCH', '/v1/me/preferences', { body: {} });
    expect([response.statusCode, response.json().error.code]).toEqual([401, 'session_required']);
  });
});

describe('stats', () => {
  async function withDays(daysAgo: number[]) {
    const { person, id } = await guest();
    for (const days of daysAgo) {
      await sql(
        `insert into daily_activity (user_id, day, attempts, characters, duration_ms, correct, incorrect)
         values ($1, (now() at time zone 'UTC')::date - $2::integer, 2, 500, 120000, 500, 25)`,
        [id, days],
      );
    }
    return { person, id, stats: (await person.get('/v1/me/stats')).json() };
  }

  it('count days in a row up to today or yesterday', async () => {
    expect((await withDays([0, 1, 2, 4, 5])).stats.totals.streakDays).toBe(3);
    expect((await withDays([1, 2])).stats.totals.streakDays).toBe(2);
    expect((await withDays([2, 3, 4])).stats.totals.streakDays).toBe(0);
    expect((await withDays([])).stats.totals).toEqual({
      attempts: 0,
      characters: 0,
      minutes: 0,
      streakDays: 0,
    });
  });

  it('show 90 days but add up all of them', async () => {
    const { stats } = await withDays([200, 90, 89, 0]);
    expect(stats.totals).toMatchObject({ attempts: 8, characters: 2_000, minutes: 8 });
    expect(stats.days).toHaveLength(2);
    expect(stats.days[1]).toEqual({
      date: new Date().toISOString().slice(0, 10),
      attempts: 2,
      characters: 500,
      minutes: 2,
      wpm: 50,
      accuracy: 95.24,
    });
    expect(stats.days[0].date < stats.days[1].date).toBe(true);
  });

  it('have no limit for lifetime key counts, and belong to one layout', async () => {
    const { person, id } = await withDays([0]);
    const keys = { e: [250_000, 900, 90_000_000] };
    await sql(`insert into key_totals (user_id, layout, keys) values ($1, 'us-qwerty', $2)`, [
      id,
      JSON.stringify(keys),
    ]);
    const { keys: shown } = (await person.get('/v1/me/stats')).json();
    expect(shown).toEqual({ e: { hits: 250_000, misses: 900, totalMs: 90_000_000 } });
    await person.send('PATCH', '/v1/me/preferences', { body: { layout: 'tr-q' } });
    expect((await person.get('/v1/me/stats')).json().keys).toEqual({});
  });
});

describe('DELETE /v1/me', () => {
  it('removes the person and everything about them, and nobody else', async () => {
    const { person, id } = await guest();
    const other = await guest();
    const running = await person.start();
    await person.practise();
    await other.person.practise();

    const response = await person.send('DELETE', '/v1/me');
    expect(response.statusCode).toBe(204);
    expect(person.cookie).toBeNull();
    const rows = async (userId: string) => {
      const tables = ['sessions', 'attempts', 'exercise_progress', 'key_totals', 'daily_activity'];
      const counts = [];
      for (const table of tables) {
        counts.push((await sql(`select from ${table} where user_id = $1`, [userId])).rowCount);
      }
      return counts;
    };
    expect(await rows(id)).toEqual([0, 0, 0, 0, 0]);
    expect(await rows(other.id)).toEqual([1, 1, 1, 1, 1]);
    expect((await person.finish(running)).statusCode).toBe(401);
    expect((await person.send('DELETE', '/v1/me')).statusCode).toBe(401);
  });
});
