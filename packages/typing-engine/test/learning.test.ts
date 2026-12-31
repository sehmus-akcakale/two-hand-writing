import { describe, expect, it } from 'vitest';
import {
  accuracyPercent,
  buildMask,
  compileScript,
  consistencyPercent,
  isPass,
  scheduleReview,
  suggestStage,
  wordsPerMinute,
} from '../src/index.ts';
import type { AttemptOutcome } from '../src/index.ts';

const DAY = 86_400_000;
const now = new Date('2027-01-01T00:00:00Z');
const pass: AttemptOutcome = { stage: 'recall', accuracy: 98, hintsUsed: 0, characters: 300 };

describe('metrics', () => {
  it('computes words per minute from characters', () => {
    expect(wordsPerMinute(250, 60_000)).toBe(50);
    expect(wordsPerMinute(10, 0)).toBe(0);
  });
  it('computes accuracy and consistency', () => {
    expect(accuracyPercent(9, 1)).toBe(90);
    expect(consistencyPercent([100, 100, 100])).toBe(100);
    expect(consistencyPercent([4, 6])).toBeCloseTo(80, 1); // c = 0.2
    expect(consistencyPercent([0, 10, 0, 10])).toBeLessThan(10);
  });
});

describe('buildMask', () => {
  const script = compileScript('return seen\n    left right middle total', 'code');

  it('hides nothing, some words, or all typeable cells', () => {
    const count = (stage: 'shadow' | 'fade' | 'recall') =>
      buildMask(script, stage, 7).reduce((sum, hidden) => sum + hidden, 0);
    expect(count('shadow')).toBe(0);
    expect(count('fade')).toBeGreaterThan(0);
    expect(count('recall')).toBe(script.typeableCount - 1); // the newline stays visible
    expect(count('fade')).toBeLessThan(count('recall'));
  });

  it('is repeatable for a seed and keeps first letters', () => {
    expect(buildMask(script, 'fade', 3)).toEqual(buildMask(script, 'fade', 3));
    for (let seed = 0; seed < 20; seed += 1) expect(buildMask(script, 'fade', seed)[0]).toBe(0);
  });
});

describe('review schedule', () => {
  it('requires accuracy and few hints to pass', () => {
    expect(isPass(pass)).toBe(true);
    expect(isPass({ ...pass, accuracy: 94.9 })).toBe(false);
    expect(isPass({ ...pass, hintsUsed: 4 })).toBe(false);
  });

  it('grows the interval on due passes and resets on a failure', () => {
    const first = scheduleReview({ streak: 0, dueAt: null }, pass, now);
    expect(first).toEqual({ streak: 1, dueAt: new Date(now.getTime() + DAY) });
    const second = scheduleReview(first, pass, new Date(now.getTime() + DAY));
    expect(second.streak).toBe(2);
    expect(second.dueAt?.getTime()).toBe(now.getTime() + 4 * DAY);
    expect(scheduleReview(second, { ...pass, accuracy: 50 }, now).streak).toBe(0);
  });

  it('does not reward early repeats or copying the shadow', () => {
    const state = { streak: 1, dueAt: new Date(now.getTime() + DAY) };
    expect(scheduleReview(state, pass, now)).toEqual(state);
    expect(
      scheduleReview({ streak: 0, dueAt: null }, { ...pass, stage: 'shadow' }, now).streak,
    ).toBe(0);
  });

  it('suggests the next stage only after a pass', () => {
    expect(suggestStage({ ...pass, stage: 'shadow' })).toBe('fade');
    expect(suggestStage({ ...pass, stage: 'fade' })).toBe('recall');
    expect(suggestStage({ ...pass, stage: 'shadow', accuracy: 80 })).toBe('shadow');
  });
});
