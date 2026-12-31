import type { SessionResult } from '@thw/typing-engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, readPreferences } from '../src/client/preferences.ts';
import { Attempt } from '../src/typing/attempt.ts';

describe('stored preferences', () => {
  it('falls back to the defaults for missing or damaged entries', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{"values":7}']) {
      expect(readPreferences(raw).values).toEqual(DEFAULT_PREFERENCES);
    }
  });

  it('keeps good fields and drops bad ones', () => {
    const raw = JSON.stringify({
      values: { layout: 'tr-q', theme: 'neon', sound: 'yes', showKeyboard: false },
      unsent: { layout: 'tr-q', other: 1 },
    });
    expect(readPreferences(raw)).toEqual({
      values: { ...DEFAULT_PREFERENCES, layout: 'tr-q', showKeyboard: false },
      unsent: { layout: 'tr-q' },
    });
  });
});

describe('saving an attempt', () => {
  const info = {
    lesson: 'two-sum',
    exercise: 'python',
    revision: 'r1',
    stage: 'shadow',
    layout: 'us-qwerty',
    errorPolicy: 'advance',
  } as const;
  const result = { durationMs: 1_000, keyStats: {} } as SessionResult;
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const started = () => json(201, { attemptId: 'a1', ticket: 't1' });
  const unavailable = () => json(503, { error: { code: 'unavailable', message: 'Try later' } });
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  const finish = async (attempt: Attempt) => {
    const outcome = attempt.finish(result);
    await vi.runAllTimersAsync();
    return outcome;
  };

  it('starts once, however many keys are pressed', async () => {
    fetchMock.mockResolvedValueOnce(started()).mockResolvedValueOnce(json(200, { bestWpm: 40 }));
    const attempt = new Attempt(info);
    attempt.start();
    attempt.start();
    expect(await finish(attempt)).toMatchObject({ saved: true, result: { bestWpm: 40 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends the result once more after a server problem', async () => {
    fetchMock
      .mockResolvedValueOnce(started())
      .mockResolvedValueOnce(unavailable())
      .mockResolvedValueOnce(json(200, { bestWpm: 40 }));
    const attempt = new Attempt(info);
    attempt.start();
    expect(await finish(attempt)).toMatchObject({ saved: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives a reason when it could not be saved, and never throws', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const attempt = new Attempt(info);
    attempt.start();
    expect(await finish(attempt)).toEqual({
      saved: false,
      reason: expect.stringContaining('could not be reached') as string,
    });
  });

  it('does not repeat a result that the server refused', async () => {
    fetchMock
      .mockResolvedValueOnce(started())
      .mockResolvedValueOnce(json(422, { error: { code: 'invalid_result', message: 'Too fast' } }));
    const attempt = new Attempt(info);
    attempt.start();
    expect(await finish(attempt)).toMatchObject({ saved: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
