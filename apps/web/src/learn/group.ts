import type { LessonSummary } from '@thw/contracts';
import type { PackSummary } from '../server/api.ts';

export interface PackWithLessons {
  pack: PackSummary;
  lessons: LessonSummary[];
}

/** Packs and lessons arrive in teaching order and keep it. */
export function groupByPack(
  packs: readonly PackSummary[],
  lessons: readonly LessonSummary[],
): PackWithLessons[] {
  return packs
    .map((pack) => ({ pack, lessons: lessons.filter((lesson) => lesson.packId === pack.id) }))
    .filter((group) => group.lessons.length > 0);
}
