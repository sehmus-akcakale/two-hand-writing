import type { KeyStats } from '@thw/typing-engine';

/** As stored: character to [hits, misses, total milliseconds]. See ADR 0005. */
export type KeyTotals = Record<string, readonly [hits: number, misses: number, totalMs: number]>;

/** Far more than a keyboard has. Keeps the row small whatever is sent. */
export const MAX_KEYS = 200;

/** Keys come from the browser, so they never index a plain object. */
export function mergeKeyTotals(stored: KeyTotals, added: KeyStats): KeyTotals {
  const totals = new Map(Object.entries(stored));
  for (const [key, stat] of Object.entries(added)) {
    const known = totals.get(key);
    if (!known && totals.size >= MAX_KEYS) continue;
    const [hits, misses, totalMs] = known ?? [0, 0, 0];
    totals.set(key, [hits + stat.hits, misses + stat.misses, totalMs + stat.totalMs]);
  }
  // Defines properties instead of assigning them, so "__proto__" is only a key.
  return Object.fromEntries(totals);
}
