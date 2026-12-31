import { randomUUIDv7 } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AttemptTicket } from '@thw/contracts';
import { wordsPerMinute } from '@thw/typing-engine';
import type { SessionResult } from '@thw/typing-engine';
import { mergeKeyTotals } from '../src/modules/attempts/key-totals.ts';
import { signTicket, verifyTicket } from '../src/modules/attempts/ticket.ts';
import { metricValue, resign, startTestApp, TICKET_SECRETS, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { catalogOf, drill, TEXT, typeOut } from './support/content.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

const DAY_MS = 86_400_000;
const CHANGED_TEXT = 'let sum = 1;';

const firstCatalog = catalogOf({
  basics: [
    drill('home-row'),
    drill('changing'),
    drill('retiring'),
    drill('reviewed'),
    drill('two-exercises', { exercises: [{ text: TEXT }, { id: 'java', text: 'int total = 0;' }] }),
  ],
});

let test: TestApp;
beforeAll(async () => {
  test = await startTestApp({ catalog: firstCatalog });
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

const visitor = () => new Visitor(test.app);

async function userIdOf(person: Visitor): Promise<string> {
  const ticket = await person.start();
  const payload = Buffer.from(ticket.ticket.split('.')[0]!, 'base64url').toString();
  return JSON.parse(payload).userId;
}

async function count(sql: string, values: unknown[] = []): Promise<number> {
  const { rows } = await test.database.admin.query(
    `select count(*)::integer as n from ${sql}`,
    values,
  );
  return rows[0].n;
}

describe('from the first key to the result', () => {
  it('creates a guest, stores the result and shows it in progress and stats', async () => {
    const person = visitor();
    const ticket = await person.start();
    expect(person.cookie).toMatch(/^__Host-thw=[\w-]{43}$/);
    expect(Date.parse(ticket.expiresAt) - Date.now()).toBeGreaterThan(DAY_MS - 10_000);
    expect((await person.get('/v1/me')).json()).toMatchObject({ status: 'guest', email: null });

    const typed = typeOut(TEXT, { durationMs: 1_500 });
    const response = await person.finish(ticket, typed);
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    const result = response.json();
    const wpm = Math.round(wordsPerMinute(TEXT.length, 1_500) * 100) / 100;
    expect(result).toMatchObject({
      attemptId: ticket.attemptId,
      wpm,
      bestWpm: wpm,
      accuracy: 100,
      passed: true,
      personalBest: true,
      nextStage: 'fade',
    });
    expect(Date.parse(result.reviewDueAt) - Date.now()).toBeGreaterThan(DAY_MS - 10_000);

    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items).toEqual([
      {
        lesson: 'home-row',
        exercise: 'python',
        attempts: 1,
        bestWpm: wpm,
        bestAccuracy: 100,
        stagePassed: 'shadow',
        nextStage: 'fade',
        lastAttemptAt: expect.any(String),
        reviewDueAt: result.reviewDueAt,
      },
    ]);

    const stats = (await person.get('/v1/me/stats')).json();
    expect(stats.totals).toEqual({
      attempts: 1,
      characters: TEXT.length,
      minutes: 0.03,
      streakDays: 1,
    });
    expect(stats.days).toEqual([
      {
        date: new Date().toISOString().slice(0, 10),
        attempts: 1,
        characters: TEXT.length,
        minutes: 0.03,
        wpm,
        accuracy: 100,
      },
    ]);
    expect(stats.keys.t.hits).toBe([...TEXT].filter((ch) => ch === 't').length);
  });

  it('computes the speed itself and does not pass a careless attempt', async () => {
    const person = visitor();
    const result = await person.practise({}, typeOut(TEXT, { mistakes: 3 }));
    expect(result).toMatchObject({ accuracy: 82.35, passed: false, nextStage: 'shadow' });
    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items[0]).toMatchObject({ stagePassed: null, nextStage: 'shadow' });
  });

  it('only reports a personal best when it is one', async () => {
    const person = visitor();
    await person.practise({}, typeOut(TEXT, { durationMs: 1_000 }));
    const slower = await person.practise({}, typeOut(TEXT, { durationMs: 1_800 }));
    expect(slower.personalBest).toBe(false);
    expect(slower.bestWpm).toBeGreaterThan(slower.wpm);
    const faster = await person.practise({}, typeOut(TEXT, { durationMs: 800 }));
    expect(faster).toMatchObject({ personalBest: true, bestWpm: faster.wpm });
  });

  it('keeps exercises of one lesson apart', async () => {
    const person = visitor();
    await person.practise({ lesson: 'two-exercises', exercise: 'python' });
    await person.practise({ lesson: 'two-exercises', exercise: 'java' }, typeOut('int total = 0;'));
    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items.map((item: { exercise: string }) => item.exercise)).toEqual(['java', 'python']);
  });
});

describe('repeating a finish', () => {
  it('gives the same answer and counts once', async () => {
    const person = visitor();
    const ticket = await person.start();
    const typed = typeOut(TEXT, { mistakes: 1, durationMs: 1_234 });
    const first = await person.finish(ticket, typed);
    const before = await metricValue(test.metrics, 'thw_attempts_total', { outcome: 'repeated' });

    for (let i = 0; i < 3; i += 1) {
      const again = await person.finish(ticket, typed);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
    }
    const stats = (await person.get('/v1/me/stats')).json();
    expect(stats.totals.attempts).toBe(1);
    expect(stats.keys.l).toMatchObject({ hits: 2, misses: 1 });
    expect((await person.get('/v1/me/progress')).json().items[0].attempts).toBe(1);
    expect(await count('attempts where id = $1', [ticket.attemptId])).toBe(1);
    const after = await metricValue(test.metrics, 'thw_attempts_total', { outcome: 'repeated' });
    expect(after).toBe((before ?? 0) + 3);
  });

  it('stores it once when the same request arrives twice at the same time', async () => {
    const person = visitor();
    const ticket = await person.start();
    const answers = await Promise.all([person.finish(ticket), person.finish(ticket)]);
    expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200]);
    expect(answers[0].json()).toEqual(answers[1].json());
    expect((await person.get('/v1/me/stats')).json().totals.attempts).toBe(1);
  });
});

describe('results that are refused', () => {
  async function expectRefused(
    response: Awaited<ReturnType<Visitor['finish']>>,
    status: number,
    code: string,
  ) {
    expect(response.json().error).toMatchObject({ code });
    expect(response.statusCode).toBe(status);
    expect(response.headers['cache-control']).toBe('private, no-store');
    const rejected = await metricValue(test.metrics, 'thw_attempts_rejected_total', {
      reason: code,
    });
    expect(rejected).toBeGreaterThan(0);
  }

  it('a tampered ticket', async () => {
    const person = visitor();
    const ticket = await person.start();
    const [payload, signature] = ticket.ticket.split('.') as [string, string];
    const contents = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const easier = Buffer.from(JSON.stringify({ ...contents, length: 1 })).toString('base64url');
    const other = signature.startsWith('A') ? 'B' : 'A';
    for (const forged of [
      `${easier}.${signature}`,
      `${payload}.${other}${signature.slice(1)}`,
      `${payload}.`,
      payload,
      'x',
    ]) {
      await expectRefused(
        await person.finish({ ...ticket, ticket: forged }),
        422,
        'ticket_invalid',
      );
    }
    expect((await person.finish(ticket)).statusCode).toBe(200);
  });

  it('a ticket after 24 hours, but not just before', async () => {
    const person = visitor();
    const ticket = await person.start();
    const old = resign(ticket, { issuedAt: Date.now() - DAY_MS - 1_000 });
    await expectRefused(await person.finish(old), 410, 'ticket_expired');
    const nearlyOld = resign(ticket, { issuedAt: Date.now() - DAY_MS + 60_000 });
    expect((await person.finish(nearlyOld)).statusCode).toBe(200);
  });

  it('a ticket of somebody else', async () => {
    const ticket = await visitor().start();
    const thief = visitor();
    await thief.start();
    await expectRefused(await thief.finish(ticket), 403, 'ticket_foreign');
  });

  it('a ticket of another attempt', async () => {
    const person = visitor();
    const ticket = await person.start();
    const other = { ...ticket, attemptId: randomUUIDv7() };
    await expectRefused(await person.finish(other), 422, 'ticket_mismatch');
  });

  it('a request without a session', async () => {
    const response = await visitor().finish(await visitor().start());
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('session_required');
  });

  it('impossible times and counts', async () => {
    const person = visitor();
    const ticket = await person.start();
    const typed = typeOut(TEXT);
    const { t, ...withoutT } = typed.keyStats;
    expect(t).toBeDefined();
    const cases: [string, object][] = [
      ['duration_zero', { ...typed, durationMs: 0 }],
      ['duration_impossible', { ...typed, durationMs: 60_000 }],
      ['text_incomplete', typeOut(TEXT.slice(0, -1))],
      ['key_stats_mismatch', { ...typed, keyStats: withoutT }],
      ['key_stats_mismatch', { ...typed, incorrect: 1 }],
      ['speed_impossible', { ...typed, durationMs: 400 }],
    ];
    for (const [code, result] of cases) {
      await expectRefused(await person.finish(ticket, result), 422, code);
    }
    expect(await count('attempts where id = $1', [ticket.attemptId])).toBe(0);
  });

  it('accepts a ticket signed with the previous secret', async () => {
    const person = visitor();
    const ticket = await person.start();
    const contents = verifyTicket(ticket.ticket, TICKET_SECRETS)!;
    const older = signTicket(contents, [TICKET_SECRETS[1]!]);
    expect((await person.finish({ ...ticket, ticket: older })).statusCode).toBe(200);
  });
});

describe('starting', () => {
  it('refuses unknown texts without leaving a guest behind', async () => {
    const guests = await count('users');
    const person = visitor();
    const body = {
      lesson: 'home-row',
      exercise: 'python',
      revision: '0'.repeat(16),
      stage: 'shadow',
      layout: 'us-qwerty',
      errorPolicy: 'stop',
    };
    const unknown = await person.post('/v1/attempts', body);
    expect([unknown.statusCode, unknown.json().error.code]).toEqual([409, 'unknown_revision']);
    const missing = await person.post('/v1/attempts', { ...body, lesson: 'no-such-lesson' });
    expect([missing.statusCode, missing.json().error.code]).toEqual([404, 'exercise_not_found']);
    expect(person.cookie).toBeNull();
    expect(await count('users')).toBe(guests);
  });
});

describe('totals', () => {
  it('add up exactly when one person finishes 20 attempts at once', async () => {
    const person = visitor();
    await person.start();
    // Different exercises share the totals per key and per day, but not the
    // progress row, so nothing but the lock on the person keeps them in order.
    const lessons = ['home-row', 'reviewed', 'two-exercises', 'changing'];
    const attempts: { ticket: AttemptTicket; typed: SessionResult }[] = [];
    for (let i = 0; i < 20; i += 1) {
      attempts.push({
        ticket: await person.start({ lesson: lessons[i % lessons.length]! }),
        typed: typeOut(TEXT, { mistakes: 1, durationMs: 1_000 + i * 40 }),
      });
    }
    const answers = await Promise.all(
      attempts.map(({ ticket, typed }) => person.finish(ticket, typed)),
    );
    expect(answers.map((answer) => answer.statusCode)).toEqual(Array(20).fill(200));

    const stats = (await person.get('/v1/me/stats')).json();
    expect(stats.totals).toMatchObject({ attempts: 20, characters: 20 * TEXT.length });
    const sum = (key: string, field: 'hits' | 'misses' | 'totalMs') =>
      attempts.reduce((total, { typed }) => total + typed.keyStats[key]![field], 0);
    for (const key of Object.keys(attempts[0]!.typed.keyStats)) {
      expect(stats.keys[key]).toEqual({
        hits: sum(key, 'hits'),
        misses: sum(key, 'misses'),
        totalMs: sum(key, 'totalMs'),
      });
    }
    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items).toHaveLength(lessons.length);
    lessons.forEach((lesson, index) => {
      const item = items.find((entry: { lesson: string }) => entry.lesson === lesson);
      const fastest = wordsPerMinute(TEXT.length, attempts[index]!.typed.durationMs);
      expect(item).toMatchObject({ attempts: 5, bestWpm: Math.round(fastest * 100) / 100 });
    });
  });

  it('treat "__proto__" and "constructor" as ordinary keys', async () => {
    const stored = JSON.parse('{"__proto__": [1, 2, 3], "a": [1, 0, 5]}');
    const added = JSON.parse(
      '{"__proto__": {"hits": 1, "misses": 1, "totalMs": 1}, "constructor": {"hits": 2, "misses": 0, "totalMs": 9}}',
    );
    const merged = JSON.stringify(mergeKeyTotals(stored, added));
    expect(merged).toBe('{"__proto__":[2,3,4],"a":[1,0,5],"constructor":[2,0,9]}');
    expect(Object.prototype).not.toHaveProperty('hits');

    const person = visitor();
    const ticket = await person.start();
    const typed = typeOut(TEXT);
    const { t, ...rest } = typed.keyStats;
    const renamed = { ...typed, keyStats: { ...rest, constructor: t } };
    expect((await person.finish(ticket, renamed)).statusCode).toBe(200);
    const keys = (await person.get('/v1/me/stats')).json().keys;
    expect(Object.hasOwn(keys, 'constructor') && keys.constructor).toEqual(t);

    // The JSON parser refuses this one before any of our code sees it.
    const poisoned = JSON.stringify({ ticket: ticket.ticket, ...typed }).replace(
      '"keyStats":{',
      '"keyStats":{"__proto__":{"hits":0,"misses":0,"totalMs":0},',
    );
    const refused = await test.app.inject({
      method: 'POST',
      url: `/v1/attempts/${ticket.attemptId}/finish`,
      headers: {
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        cookie: person.cookie!,
      },
      payload: poisoned,
    });
    expect([refused.statusCode, refused.json().error.code]).toEqual([400, 'bad_request']);
  });

  it('keep at most 200 different keys', () => {
    const stat = { hits: 1, misses: 0, totalMs: 1 };
    const full = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`k${i}`, [1, 0, 1] as const]),
    );
    const merged = mergeKeyTotals(full, { k0: stat, extra: stat });
    expect(Object.keys(merged)).toHaveLength(200);
    expect(merged.k0).toEqual([2, 0, 2]);
    expect(merged).not.toHaveProperty('extra');
  });
});

describe('review dates', () => {
  it('move further away only when a review is due and passed from memory', async () => {
    const person = visitor();
    const lesson = 'reviewed';
    const daysUntil = (date: string | null) =>
      Math.round((Date.parse(date ?? '') - Date.now()) / DAY_MS);
    const userId = await userIdOf(person);
    const makeDue = () =>
      test.database.admin.query(
        `update exercise_progress set review_due_at = now() - interval '1 minute' where user_id = $1`,
        [userId],
      );

    const copied = await person.practise({ lesson, stage: 'shadow' });
    expect(daysUntil(copied.reviewDueAt)).toBe(1);
    const early = await person.practise({ lesson, stage: 'recall' });
    expect(early.reviewDueAt).toBe(copied.reviewDueAt);

    for (const days of [1, 3, 7]) {
      await makeDue();
      const reviewed = await person.practise({ lesson, stage: 'recall' });
      expect(daysUntil(reviewed.reviewDueAt)).toBe(days);
    }
    const failed = await person.practise(
      { lesson, stage: 'recall' },
      typeOut(TEXT, { mistakes: 5 }),
    );
    expect(daysUntil(failed.reviewDueAt)).toBe(1);
    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items[0]).toMatchObject({ stagePassed: 'recall', nextStage: 'recall' });
  });
});

describe('when the content changes', () => {
  it('restarts bests for a new text, keeps the stage, and hides retired lessons', async () => {
    const person = visitor();
    const started = await person.start({ lesson: 'changing', stage: 'fade' });
    const fast = await person.practise(
      { lesson: 'changing', stage: 'fade' },
      typeOut(TEXT, { durationMs: 600 }),
    );
    await person.practise({ lesson: 'retiring' });

    const { lessons } = firstCatalog;
    await test.database.import(
      catalogOf({
        basics: lessons
          .map(({ lesson }) => lesson)
          .filter(({ slug }) => slug !== 'retiring')
          .map((lesson) =>
            lesson.slug === 'changing'
              ? drill('changing', { exercises: [{ text: CHANGED_TEXT }] })
              : lesson,
          ),
      }),
    );

    // Started before the change, finished after it.
    expect((await person.finish(started)).statusCode).toBe(200);

    const slow = await person.practise(
      { lesson: 'changing', stage: 'shadow' },
      typeOut(CHANGED_TEXT, { durationMs: 1_900 }),
    );
    expect(slow).toMatchObject({ personalBest: true, bestWpm: slow.wpm });
    expect(slow.wpm).toBeLessThan(fast.wpm);

    const { items } = (await person.get('/v1/me/progress')).json();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ lesson: 'changing', attempts: 3, stagePassed: 'fade' });

    // An older page may still show the previous text.
    const oldRevision = lessons.find(({ lesson }) => lesson.slug === 'changing')!.exerciseRevisions;
    await person.start({ lesson: 'changing', revision: oldRevision.python! });

    await expect(
      person.start({ lesson: 'retiring', revision: oldRevision.python! }),
    ).rejects.toThrow('exercise_not_found');
    expect((await person.get('/v1/lessons/retiring')).statusCode).toBe(404);
  });
});
