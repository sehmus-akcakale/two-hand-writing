import { z } from 'zod';
import type { packSchema } from './core.ts';
import { lessonBaseSchema } from './core.ts';
import { KINDS } from './kinds/index.ts';

type LessonBase = z.infer<typeof lessonBaseSchema>;
type LessonOf<Kind> = Kind extends { id: infer Id; brief: infer Brief extends z.ZodType }
  ? LessonBase & { kind: Id; brief: z.infer<Brief> }
  : never;

/** A lesson, narrowed by its `kind`. */
export type Lesson = LessonOf<(typeof KINDS)[number]>;
export type LessonOfKind<Id extends Lesson['kind']> = Extract<Lesson, { kind: Id }>;

const variants = KINDS.map((kind) =>
  lessonBaseSchema.extend({ kind: z.literal(kind.id), brief: kind.brief }),
);

export const lessonSchema = z.discriminatedUnion(
  'kind',
  variants as unknown as [(typeof variants)[number], ...(typeof variants)[number][]],
) as unknown as z.ZodType<Lesson>;

/** A lesson as shipped: checked, normalised and stamped with content hashes. */
export interface CompiledLesson {
  packId: string;
  position: number;
  /** Changes when anything in the lesson changes. */
  revision: string;
  /** Per exercise: changes only when the text to type changes. */
  exerciseRevisions: Record<string, string>;
  lesson: Lesson;
}

export interface Catalog {
  /** Hash of everything below. Two equal catalogs have the same revision. */
  revision: string;
  packs: z.infer<typeof packSchema>[];
  lessons: CompiledLesson[];
}
