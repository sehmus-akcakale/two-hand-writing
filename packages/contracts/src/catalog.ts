import {
  difficultySchema,
  KIND_IDS,
  lessonSchema,
  packSchema,
  slugSchema,
} from '@thw/content-schema';
import { z } from 'zod';
import { revisionSchema } from './common.ts';

/** Public and identical for everyone, so every response here can be cached. */

export const kindSchema = z.enum(KIND_IDS);

export const lessonListQuerySchema = z.object({
  pack: slugSchema.optional(),
  kind: kindSchema.optional(),
  difficulty: difficultySchema.optional(),
  tag: slugSchema.optional(),
  q: z.string().trim().min(1).max(60).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type LessonListQuery = z.input<typeof lessonListQuerySchema>;

export const lessonSummarySchema = z.object({
  slug: slugSchema,
  packId: slugSchema,
  kind: kindSchema,
  title: z.string(),
  summary: z.string(),
  difficulty: difficultySchema,
  tags: z.array(z.string()),
  exercises: z.array(
    z.object({
      id: slugSchema,
      label: z.string(),
      language: z.string(),
      /** Key presses needed. */
      length: z.number().int(),
    }),
  ),
});
export type LessonSummary = z.infer<typeof lessonSummarySchema>;

export const lessonListSchema = z.object({
  items: z.array(lessonSummarySchema),
  nextCursor: z.string().nullable(),
});
export type LessonList = z.infer<typeof lessonListSchema>;

export const packListSchema = z.object({
  items: z.array(packSchema.omit({ lessons: true }).extend({ lessonCount: z.number().int() })),
});
export type PackList = z.infer<typeof packListSchema>;

export const lessonDetailSchema = z.object({
  revision: revisionSchema,
  /** Exercise id to the revision of its text. Sent back when an attempt starts. */
  exerciseRevisions: z.record(slugSchema, revisionSchema),
  packId: slugSchema,
  license: z.string(),
  attribution: z.string(),
  lesson: lessonSchema,
  /** Neighbours in the pack, in teaching order. */
  previous: z.object({ slug: slugSchema, title: z.string() }).nullable(),
  next: z.object({ slug: slugSchema, title: z.string() }).nullable(),
});
export type LessonDetail = z.infer<typeof lessonDetailSchema>;
