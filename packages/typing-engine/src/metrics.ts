/**
 * Metric definitions. docs/architecture.md repeats these formulas; the server
 * recomputes them from the raw counts instead of trusting the browser's result.
 */

/** Conventional "word" length used by typing tests. */
export const CHARS_PER_WORD = 5;

/** A pause longer than this counts as reading or being away, not as typing. */
export const IDLE_CAP_MS = 5_000;

export interface KeyStat {
  /** Times the expected character was typed correctly. */
  hits: number;
  /** Times another key was pressed instead. */
  misses: number;
  /** Sum of the time taken for hits, each capped at IDLE_CAP_MS. */
  totalMs: number;
}

export type KeyStats = Record<string, KeyStat>;

/** (characters / 5) per minute. */
export function wordsPerMinute(characters: number, durationMs: number): number {
  if (characters <= 0 || durationMs <= 0) return 0;
  return characters / CHARS_PER_WORD / (durationMs / 60_000);
}

/** Correct key presses as a percentage of all key presses. */
export function accuracyPercent(correct: number, incorrect: number): number {
  const total = correct + incorrect;
  return total === 0 ? 100 : (correct / total) * 100;
}

/**
 * How even the rhythm is, from the number of key presses in each second.
 *
 * With c = standard deviation / mean, the score is
 * 100 x (1 - tanh(c + c^3/3 + c^5/5)): 100 is perfectly even and the score
 * falls quickly as speed varies. Fewer than two full seconds gives 100.
 */
export function consistencyPercent(pressesPerSecond: readonly number[]): number {
  const n = pressesPerSecond.length;
  if (n < 2) return 100;
  const mean = pressesPerSecond.reduce((a, b) => a + b, 0) / n;
  if (mean === 0) return 100;
  const variance = pressesPerSecond.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const c = Math.sqrt(variance) / mean;
  return 100 * (1 - Math.tanh(c + c ** 3 / 3 + c ** 5 / 5));
}

export function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
