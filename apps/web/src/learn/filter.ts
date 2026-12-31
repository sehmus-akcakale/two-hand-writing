import type { LessonSummary } from '@thw/contracts';

export interface LessonFilter {
  q: string;
  difficulty: string;
  topic: string;
}

export function readFilter(params: { get(name: string): string | null }): LessonFilter {
  return {
    q: params.get('q') ?? '',
    difficulty: params.get('difficulty') ?? '',
    topic: params.get('topic') ?? '',
  };
}

/** Empty fields are left out, so an unfiltered list has a clean address. */
export function writeFilter(filter: LessonFilter): string {
  return new URLSearchParams(
    Object.entries(filter).filter(([, value]) => value !== '') as [string, string][],
  ).toString();
}

/** Every word has to appear somewhere in the title, summary or topics. */
export function matchesFilter(lesson: LessonSummary, filter: LessonFilter): boolean {
  if (filter.difficulty && lesson.difficulty !== filter.difficulty) return false;
  if (filter.topic && !lesson.tags.includes(filter.topic)) return false;
  const words = filter.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [lesson.title, lesson.summary, ...lesson.tags.map((tag) => tag.replaceAll('-', ' '))]
    .join(' ')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}
