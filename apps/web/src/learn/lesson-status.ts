import type { ExerciseProgress } from '@thw/contracts';
import { STAGES, type Stage } from '@thw/typing-engine';

export interface LessonStatus {
  /** Highest stage passed in any exercise of the lesson. */
  stagePassed: Stage | null;
  /** The exercise to open next: the one due for review, else the latest one. */
  next: ExerciseProgress;
  isDue: boolean;
}

export function isDue(item: ExerciseProgress, now: number): boolean {
  return item.reviewDueAt !== null && Date.parse(item.reviewDueAt) <= now;
}

/** One line for a lesson that may have several exercises in progress. */
export function statusOf(
  slug: string,
  items: readonly ExerciseProgress[],
  now: number,
): LessonStatus | null {
  const own = items
    .filter((item) => item.lesson === slug)
    .sort((a, b) => Date.parse(b.lastAttemptAt) - Date.parse(a.lastAttemptAt));
  const latest = own[0];
  if (!latest) return null;
  const due = own.find((item) => isDue(item, now));
  const highest = Math.max(
    ...own.map((item) => (item.stagePassed ? STAGES.indexOf(item.stagePassed) : -1)),
  );
  return { stagePassed: STAGES[highest] ?? null, next: due ?? latest, isDue: due !== undefined };
}

export function exerciseHref(
  item: Pick<ExerciseProgress, 'lesson' | 'exercise' | 'nextStage'>,
): string {
  return `/learn/${item.lesson}?exercise=${item.exercise}&stage=${item.nextStage}`;
}
