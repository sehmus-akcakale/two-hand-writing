import { describe, expect, it } from 'vitest';
import { TypingSession, compileScript } from '../src/index.ts';
import type { ErrorPolicy } from '../src/index.ts';

/**
 * The server rejects results whose counts don't add up, so they must add up
 * however chaotically someone types.
 */
const TEXT = 'def f(a, b):\n    if a:\n        return b\n\n    return [a, b]';

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

function typeWildly(seed: number, errorPolicy: ErrorPolicy): TypingSession {
  const script = compileScript(TEXT, 'code');
  const session = new TypingSession(script, { errorPolicy });
  const next = random(seed);
  let clock = 0;
  let repairing = false;
  for (let i = 0; i < 20_000 && !session.getSnapshot().finished; i += 1) {
    clock += Math.floor(next() * 300);
    const { cursor, blocked, openMistakes } = session.getSnapshot();
    const roll = next();
    // Like a person: once stopped, go back until the mistake is gone.
    repairing = blocked || (repairing && openMistakes > 0);
    if (repairing || roll < 0.08) session.backspace(clock);
    else if (roll < 0.2) session.insert(next() < 0.5 ? '\n' : 'q', clock);
    else session.insert(script.cells[cursor]?.ch ?? 'q', clock);
  }
  return session;
}

describe.each(['stop', 'advance'] as const)('random typing with the %s policy', (policy) => {
  it('always finishes with counts that add up', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const session = typeWildly(seed, policy);
      const snapshot = session.getSnapshot();
      const result = session.result();
      const stats = Object.values(result.keyStats);
      expect(snapshot.finished, `seed ${seed}`).toBe(true);
      expect(snapshot.openMistakes).toBe(0);
      expect(result.correct).toBeGreaterThanOrEqual(session.script.typeableCount);
      expect(stats.reduce((sum, stat) => sum + stat.hits, 0)).toBe(result.correct);
      expect(stats.reduce((sum, stat) => sum + stat.misses, 0)).toBe(result.incorrect);
      expect(snapshot.wpm).toBeCloseTo(
        session.script.typeableCount / 5 / (snapshot.durationMs / 60_000),
      );
    }
  });
});
