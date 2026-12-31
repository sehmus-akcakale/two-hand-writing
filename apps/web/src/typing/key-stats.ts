import { strokeFor, type Hand, type KeyStats, type LayoutId } from '@thw/typing-engine';

export interface KeySummary {
  key: string;
  hand: Hand | null;
  /** Average time for a correct press, in milliseconds. */
  averageMs: number;
  misses: number;
  /** Presses of another key, as a share of all presses, 0 to 1. */
  missRate: number;
  presses: number;
}

export function summarizeKeys(stats: KeyStats, layout: LayoutId): KeySummary[] {
  return Object.entries(stats).map(([key, { hits, misses, totalMs }]) => ({
    key,
    hand: strokeFor(layout, key)?.hand ?? null,
    averageMs: hits === 0 ? 0 : totalMs / hits,
    misses,
    missRate: hits + misses === 0 ? 0 : misses / (hits + misses),
    presses: hits + misses,
  }));
}

/** Keys pressed only once say more about chance than about the learner. */
const MIN_PRESSES = 2;

export function slowestKeys(keys: readonly KeySummary[], count = 5): KeySummary[] {
  return keys
    .filter((key) => key.presses - key.misses >= MIN_PRESSES)
    .sort((a, b) => b.averageMs - a.averageMs)
    .slice(0, count);
}

export function mostMissedKeys(keys: readonly KeySummary[], count = 5): KeySummary[] {
  return keys
    .filter((key) => key.misses > 0)
    .sort((a, b) => b.misses - a.misses || b.missRate - a.missRate)
    .slice(0, count);
}

export interface HandSummary {
  presses: number;
  misses: number;
  /** Percent, or null when this hand typed nothing. */
  accuracy: number | null;
}

/** Counted by the hand that should have typed the key. */
export function summarizeHands(keys: readonly KeySummary[]): Record<Hand, HandSummary> {
  const count = (hand: Hand): HandSummary => {
    const own = keys.filter((key) => key.hand === hand);
    const presses = own.reduce((sum, key) => sum + key.presses, 0);
    const misses = own.reduce((sum, key) => sum + key.misses, 0);
    return { presses, misses, accuracy: presses === 0 ? null : (1 - misses / presses) * 100 };
  };
  return { left: count('left'), right: count('right') };
}
