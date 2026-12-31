import type { ExerciseProgress, LessonSummary } from '@thw/contracts';
import { describe, expect, it } from 'vitest';
import { matchesFilter, readFilter, writeFilter } from '../src/learn/filter.ts';
import { exerciseHref, statusOf } from '../src/learn/lesson-status.ts';
import { niceTicks, scaleLinear } from '../src/progress/scale.ts';
import { formatAccuracy, formatDue, formatDuration } from '../src/shared/format.ts';
import {
  mostMissedKeys,
  slowestKeys,
  summarizeHands,
  summarizeKeys,
} from '../src/typing/key-stats.ts';

describe('key statistics', () => {
  const keys = summarizeKeys(
    {
      f: { hits: 9, misses: 1, totalMs: 900 },
      j: { hits: 4, misses: 0, totalMs: 1_200 },
      i: { hits: 1, misses: 3, totalMs: 5_000 },
      '☃': { hits: 1, misses: 0, totalMs: 100 },
    },
    'us-qwerty',
  );

  it('compares the hands by the key that was expected', () => {
    expect(summarizeHands(keys)).toEqual({
      left: { presses: 10, misses: 1, accuracy: 90 },
      right: { presses: 8, misses: 3, accuracy: 62.5 },
    });
  });

  it('has no accuracy for a hand that typed nothing', () => {
    expect(summarizeHands([]).left.accuracy).toBeNull();
  });

  it('leaves keys out of the slowest list that were typed only once', () => {
    expect(slowestKeys(keys).map(({ key }) => key)).toEqual(['j', 'f']);
  });

  it('lists the most missed keys first', () => {
    expect(mostMissedKeys(keys).map(({ key, misses }) => [key, misses])).toEqual([
      ['i', 3],
      ['f', 1],
    ]);
  });

  it('gives a key to the other hand on another layout', () => {
    const bracket = { '[': { hits: 2, misses: 0, totalMs: 10 } };
    expect(summarizeKeys(bracket, 'us-qwerty')[0]?.hand).toBe('right');
    expect(summarizeKeys(bracket, 'tr-q')[0]?.hand).toBe('right');
  });
});

const progress = (patch: Partial<ExerciseProgress>): ExerciseProgress => ({
  lesson: 'two-sum',
  exercise: 'python',
  attempts: 1,
  bestWpm: 40,
  bestAccuracy: 97,
  stagePassed: 'shadow',
  nextStage: 'fade',
  lastAttemptAt: '2026-01-02T10:00:00.000Z',
  reviewDueAt: null,
  ...patch,
});

describe('lesson status', () => {
  const now = Date.parse('2026-01-10T00:00:00.000Z');

  it('is empty for a lesson nobody started', () => {
    expect(statusOf('binary-search', [progress({})], now)).toBeNull();
  });

  it('shows the highest stage and opens the latest exercise', () => {
    const items = [
      progress({ stagePassed: 'recall', lastAttemptAt: '2026-01-01T10:00:00.000Z' }),
      progress({ exercise: 'java', stagePassed: null, nextStage: 'shadow' }),
    ];
    const status = statusOf('two-sum', items, now);
    expect(status).toMatchObject({ stagePassed: 'recall', isDue: false });
    expect(status && exerciseHref(status.next)).toBe('/learn/two-sum?exercise=java&stage=shadow');
  });

  it('opens the exercise that is due before the latest one', () => {
    const items = [
      progress({ reviewDueAt: '2026-01-05T00:00:00.000Z', lastAttemptAt: '2026-01-01T00:00:00Z' }),
      progress({ exercise: 'java', reviewDueAt: '2026-02-01T00:00:00.000Z' }),
    ];
    expect(statusOf('two-sum', items, now)).toMatchObject({
      isDue: true,
      next: { exercise: 'python' },
    });
  });
});

describe('lesson filter', () => {
  const lesson = {
    title: 'Two Sum',
    summary: 'Find two numbers.',
    difficulty: 'easy',
    tags: ['hash-map', 'array'],
  } as LessonSummary;

  it('finds every word in the title, summary or topics', () => {
    const matches = (q: string) => matchesFilter(lesson, { q, difficulty: '', topic: '' });
    expect(matches('')).toBe(true);
    expect(matches('SUM hash map')).toBe(true);
    expect(matches('sum tree')).toBe(false);
  });

  it('combines difficulty and topic', () => {
    expect(matchesFilter(lesson, { q: '', difficulty: 'easy', topic: 'array' })).toBe(true);
    expect(matchesFilter(lesson, { q: '', difficulty: 'hard', topic: 'array' })).toBe(false);
    expect(matchesFilter(lesson, { q: '', difficulty: '', topic: 'tree' })).toBe(false);
  });

  it('survives the address and leaves empty fields out', () => {
    const filter = { q: 'two & more', difficulty: '', topic: 'array' };
    expect(writeFilter({ q: '', difficulty: '', topic: '' })).toBe('');
    expect(readFilter(new URLSearchParams(writeFilter(filter)))).toEqual(filter);
  });
});

describe('charts', () => {
  it('uses round ticks that cover the data', () => {
    expect(niceTicks(0, 57)).toEqual([0, 20, 40, 60]);
    expect(niceTicks(93.4, 100)).toEqual([92, 94, 96, 98, 100]);
    expect(niceTicks(5, 5)).toEqual([5, 6]);
  });

  it('puts a single value in the middle', () => {
    expect(scaleLinear([3, 3], [0, 100])(3)).toBe(50);
    expect(scaleLinear([0, 10], [100, 0])(2.5)).toBe(75);
  });
});

describe('formats', () => {
  it('never rounds an accuracy up to a pass', () => {
    expect(formatAccuracy(94.97)).toBe('94.9%');
    expect(formatAccuracy(100)).toBe('100%');
    expect(formatAccuracy(94, true)).toBe('94.0%');
  });

  it('writes review dates the way people say them', () => {
    const now = new Date(2026, 0, 10, 23, 0);
    const at = (day: number) => new Date(2026, 0, day, 1, 0).toISOString();
    expect([8, 10, 11, 13].map((day) => formatDue(at(day), now))).toEqual([
      'today',
      'today',
      'tomorrow',
      'in 3 days',
    ]);
    expect(formatDue(new Date(2026, 2, 11, 1).toISOString(), now)).toBe('on 11 March');
  });

  it('writes durations', () => {
    expect(formatDuration(4_600)).toBe('5 s');
    expect(formatDuration(125_000)).toBe('2 min 5 s');
  });
});
