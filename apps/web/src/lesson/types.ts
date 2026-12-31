import type { Difficulty } from '@thw/content-schema';
import type { AfterPass } from '../kinds/registry.tsx';
import type { ExerciseData } from '../typing/model.ts';

export interface LessonLink {
  slug: string;
  title: string;
}

/** Everything the lesson page needs in the browser. After this, no API to type. */
export interface LessonData {
  slug: string;
  title: string;
  difficulty: Difficulty;
  exercises: readonly ExerciseData[];
  next: LessonLink | null;
  /** See kinds/registry.tsx. */
  afterPass: AfterPass;
}
