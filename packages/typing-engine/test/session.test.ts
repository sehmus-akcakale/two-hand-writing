import { describe, expect, it, vi } from 'vitest';
import { CellState, IDLE_CAP_MS, TypingSession, compileScript } from '../src/index.ts';

function typeAll(session: TypingSession, text: string, stepMs = 100): void {
  Array.from(text).forEach((ch, i) => session.insert(ch, i * stepMs));
}

describe('TypingSession', () => {
  it('finishes when the text is typed and skips indentation', () => {
    const session = new TypingSession(compileScript('if x:\n    y', 'code'));
    typeAll(session, 'if x:\ny');
    const snapshot = session.getSnapshot();
    expect(snapshot.finished).toBe(true);
    expect(snapshot.correct).toBe(7);
    expect(snapshot.accuracy).toBe(100);
    expect(snapshot.durationMs).toBe(600);
    expect(snapshot.wpm).toBeCloseTo(7 / 5 / (0.6 / 60));
  });

  it('waits for the right key with the stop policy', () => {
    const session = new TypingSession(compileScript('ab', 'code'));
    session.insert('x', 0);
    expect(session.getSnapshot()).toMatchObject({ cursor: 0, blocked: true, incorrect: 1 });
    session.insert('a', 100);
    expect(session.stateAt(0)).toBe(CellState.Corrected);
    expect(session.getSnapshot()).toMatchObject({ cursor: 1, blocked: false });
  });

  it('moves on with the advance policy and lets Backspace repair', () => {
    const session = new TypingSession(compileScript('ab', 'prose'), { errorPolicy: 'advance' });
    session.insert('x', 0);
    expect(session.stateAt(0)).toBe(CellState.Wrong);
    expect(session.wrongCharAt(0)).toBe('x');
    expect(session.getSnapshot().openMistakes).toBe(1);
    session.backspace(50);
    expect(session.wrongCharAt(0)).toBeNull();
    expect(session.getSnapshot().openMistakes).toBe(0);
    session.insert('ab', 100);
    expect(session.getSnapshot().finished).toBe(true);
    expect(session.stateAt(0)).toBe(CellState.Corrected);
  });

  it('keeps Enter closed until the line is right', () => {
    const session = new TypingSession(compileScript('ab\nc', 'code'), { errorPolicy: 'advance' });
    session.insert('xb\n', 0);
    expect(session.getSnapshot()).toMatchObject({ cursor: 2, blocked: true, openMistakes: 1 });
    session.backspace(10);
    session.backspace(20);
    session.insert('ab\nc', 30);
    expect(session.getSnapshot()).toMatchObject({ finished: true, incorrect: 1 });
  });

  it('is no longer blocked once the caret moves on, even with a wrong character', () => {
    const session = new TypingSession(compileScript('abc', 'prose'), { errorPolicy: 'advance' });
    session.insert('\n', 0);
    expect(session.getSnapshot()).toMatchObject({ cursor: 0, blocked: true });
    session.insert('x', 10);
    expect(session.getSnapshot()).toMatchObject({ cursor: 1, blocked: false, openMistakes: 1 });
  });

  it('does not finish on a mistake in the last line', () => {
    const session = new TypingSession(compileScript('ab', 'prose'), { errorPolicy: 'advance' });
    session.insert('ax', 0);
    expect(session.getSnapshot().finished).toBe(false);
    session.insert('!', 10);
    expect(session.getSnapshot()).toMatchObject({ blocked: true, incorrect: 1 });
    session.backspace(20);
    session.insert('b', 30);
    expect(session.getSnapshot().finished).toBe(true);
  });

  it('stops a few characters after a mistake that was not noticed', () => {
    const session = new TypingSession(compileScript('abcdefghijklmnop', 'prose'), {
      errorPolicy: 'advance',
    });
    session.insert('aXcdefghijklmnop', 0);
    expect(session.getSnapshot()).toMatchObject({ cursor: 9, openMistakes: 1, blocked: true });
    for (let i = 0; i < 8; i += 1) session.backspace(i);
    expect(session.getSnapshot()).toMatchObject({ cursor: 1, openMistakes: 0, blocked: false });
  });

  it('does not raise speed for typing the same text twice', () => {
    const session = new TypingSession(compileScript('ab', 'prose'));
    session.insert('a', 0);
    session.backspace(100);
    session.insert('a', 200);
    session.insert('b', 1_000);
    expect(session.getSnapshot().correct).toBe(3);
    expect(session.getSnapshot().wpm).toBeCloseTo(2 / 5 / (1 / 60));
  });

  it('never lets a line break drift, even with the advance policy', () => {
    const session = new TypingSession(compileScript('a\nb', 'code'), { errorPolicy: 'advance' });
    session.insert('\n', 0);
    expect(session.getSnapshot().cursor).toBe(0);
    session.insert('a', 10);
    session.insert('b', 20);
    expect(session.getSnapshot().cursor).toBe(1);
  });

  it('steps back over filled-in indentation', () => {
    const session = new TypingSession(compileScript('a\n  b', 'code'));
    session.insert('a\n', 0);
    expect(session.getSnapshot().cursor).toBe(4);
    session.backspace(10);
    expect(session.getSnapshot().cursor).toBe(1);
    expect(session.stateAt(2)).toBe(CellState.Pending);
  });

  it('does not count long breaks as typing time', () => {
    const session = new TypingSession(compileScript('ab', 'prose'));
    session.insert('a', 0);
    session.insert('b', 600_000);
    expect(session.getSnapshot().durationMs).toBe(IDLE_CAP_MS);
  });

  it('accepts several characters from one IME commit', () => {
    const session = new TypingSession(compileScript('こんにちは', 'prose'));
    session.insert('こんにちは', 0);
    expect(session.getSnapshot().finished).toBe(true);
  });

  it('collects statistics for the expected key', () => {
    const session = new TypingSession(compileScript('aa', 'prose'));
    session.insert('a', 0);
    session.insert('s', 100);
    session.insert('a', 250);
    expect(session.result().keyStats).toEqual({ a: { hits: 2, misses: 1, totalMs: 150 } });
  });

  it('is safe for characters that are also object property names', () => {
    const session = new TypingSession(compileScript('__proto__', 'code'));
    typeAll(session, '__proto__');
    expect(session.result().keyStats['_']?.hits).toBe(4);
  });

  it('reveals a hidden cell after two misses and a word on a hint', () => {
    const session = new TypingSession(compileScript('cat dog', 'prose'));
    session.insert('x', 0);
    expect(session.isRevealed(0)).toBe(false);
    session.insert('x', 10);
    expect(session.isRevealed(0)).toBe(true);
    expect(session.hint(() => true)).toBe(true);
    expect([0, 1, 2, 3].map((i) => session.isRevealed(i))).toEqual([true, true, true, false]);
    expect(session.hint(() => true)).toBe(false);
    expect(session.getSnapshot().hintsUsed).toBe(1);
  });

  it('notifies subscribers once per change and keeps snapshots stable', () => {
    const session = new TypingSession(compileScript('ab', 'prose'));
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    const before = session.getSnapshot();
    expect(session.getSnapshot()).toBe(before);
    session.insert('ab', 0);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    session.backspace(10);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
