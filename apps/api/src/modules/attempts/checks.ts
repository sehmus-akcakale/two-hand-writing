import type { FinishAttempt } from '@thw/contracts';
import { wordsPerMinute } from '@thw/typing-engine';
import { TICKET_LIFETIME_MS } from './ticket.ts';
import type { Ticket } from './ticket.ts';

/**
 * Cheap tests that a result is possible. They stop broken clients and lazy
 * cheating; a determined person can still invent a plausible result.
 */

/** Network delay and small differences between the clocks of API copies. */
const CLOCK_TOLERANCE_MS = 2_000;
const MAX_WPM = 350;

export const REJECTIONS = {
  ticket_invalid: [422, 'This attempt was not started here.'],
  ticket_mismatch: [422, 'The ticket belongs to another attempt.'],
  ticket_foreign: [403, 'This attempt was started by somebody else.'],
  ticket_expired: [410, 'This attempt was started too long ago.'],
  duration_zero: [422, 'An attempt takes longer than no time at all.'],
  duration_impossible: [422, 'The attempt took longer than the time since it started.'],
  text_incomplete: [422, 'The text was not typed to the end.'],
  key_stats_mismatch: [422, 'The counts per key do not add up.'],
  speed_impossible: [422, 'Nobody types that fast.'],
} as const satisfies Record<string, readonly [status: number, message: string]>;

export type Rejection = keyof typeof REJECTIONS;

export function findProblem(
  attemptId: string,
  ticket: Ticket | null,
  userId: string,
  result: FinishAttempt,
  now: number,
): Rejection | null {
  if (!ticket) return 'ticket_invalid';
  if (ticket.id !== attemptId) return 'ticket_mismatch';
  if (ticket.userId !== userId) return 'ticket_foreign';
  const elapsed = now - ticket.issuedAt;
  if (elapsed > TICKET_LIFETIME_MS) return 'ticket_expired';

  const { durationMs, correct, incorrect } = result;
  if (durationMs === 0) return 'duration_zero';
  if (durationMs > elapsed + CLOCK_TOLERANCE_MS) return 'duration_impossible';
  if (correct < ticket.length) return 'text_incomplete';

  let hits = 0;
  let misses = 0;
  for (const stat of Object.values(result.keyStats)) {
    hits += stat.hits;
    misses += stat.misses;
  }
  if (hits !== correct || misses !== incorrect) return 'key_stats_mismatch';
  if (wordsPerMinute(ticket.length, durationMs) > MAX_WPM) return 'speed_impossible';
  return null;
}
