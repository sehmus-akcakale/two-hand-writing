import type { Stage } from './mask.ts';

/**
 * Spaced review. Passing an exercise pushes its next review further away;
 * failing brings it back to the next day. The research behind the gaps is in
 * docs/research/01-learning-and-product.md; the exact numbers are our default.
 */
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 21, 60] as const;

/** An attempt passes at this accuracy or better... */
export const PASS_ACCURACY = 95;
/** ...with at most one hint per this many typed characters. */
export const CHARS_PER_HINT = 100;

const DAY_MS = 86_400_000;

export interface ReviewState {
  /** Successful reviews in a row; an index into REVIEW_INTERVALS_DAYS. */
  streak: number;
  dueAt: Date | null;
}

export interface AttemptOutcome {
  stage: Stage;
  accuracy: number;
  hintsUsed: number;
  characters: number;
}

export function isPass(outcome: AttemptOutcome): boolean {
  return (
    outcome.accuracy >= PASS_ACCURACY &&
    outcome.hintsUsed <= Math.floor(outcome.characters / CHARS_PER_HINT)
  );
}

/**
 * Copying the shadow is practice, not proof of memory, so only `fade` and
 * `recall` attempts lengthen the interval. An early review does not: otherwise
 * repeating an exercise ten times in one evening would look like mastery.
 */
export function scheduleReview(
  previous: ReviewState,
  outcome: AttemptOutcome,
  now: Date,
): ReviewState {
  const isDue = previous.dueAt === null || previous.dueAt.getTime() <= now.getTime();

  if (!isPass(outcome)) {
    if (outcome.stage === 'shadow') return withDue(previous, now);
    return { streak: 0, dueAt: addDays(now, REVIEW_INTERVALS_DAYS[0]) };
  }
  if (outcome.stage === 'shadow' || !isDue) return withDue(previous, now);

  const interval =
    REVIEW_INTERVALS_DAYS[Math.min(previous.streak, REVIEW_INTERVALS_DAYS.length - 1)] ?? 1;
  return { streak: previous.streak + 1, dueAt: addDays(now, interval) };
}

/** The stage to suggest next: move on after a pass, otherwise stay. */
export function suggestStage(outcome: AttemptOutcome): Stage {
  if (!isPass(outcome)) return outcome.stage;
  return outcome.stage === 'shadow' ? 'fade' : 'recall';
}

function withDue(previous: ReviewState, now: Date): ReviewState {
  return previous.dueAt ? previous : { ...previous, dueAt: addDays(now, REVIEW_INTERVALS_DAYS[0]) };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
