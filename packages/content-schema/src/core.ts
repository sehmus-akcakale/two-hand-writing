import { z } from 'zod';

/**
 * The generic part of every lesson. The typing engine, the API and the
 * database only ever deal with what is in this file. Anything that belongs to
 * one subject lives in a kind's `brief` (see kinds/).
 */

export const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase words joined by hyphens');

export const difficultySchema = z.enum(['easy', 'medium', 'hard']);
export type Difficulty = z.infer<typeof difficultySchema>;

/** An explanation attached to a range of lines, shown while they are typed. */
export const segmentSchema = z.strictObject({
  /** First and last line, counted from 1, both included. */
  lines: z.tuple([z.int().positive(), z.int().positive()]),
  title: z.string().min(1).max(80),
  note: z.string().min(1).max(600),
});
export type Segment = z.infer<typeof segmentSchema>;

/** One text to type. */
export const exerciseSchema = z.strictObject({
  id: slugSchema,
  label: z.string().min(1).max(60),
  /** `code` fills in indentation and blank lines; `prose` does not. */
  format: z.enum(['code', 'prose']),
  /** Highlighter language for code, BCP 47 tag for prose. */
  language: z.string().min(1).max(35),
  direction: z.enum(['ltr', 'rtl']).default('ltr'),
  text: z.string().min(1).max(5_000),
  segments: z.array(segmentSchema).max(40).default([]),
});
export type Exercise = z.infer<typeof exerciseSchema>;

/** Where the idea came from. A link and a name, never copied text. */
export const referenceSchema = z.strictObject({
  label: z.string().min(1).max(80),
  url: z.url({ protocol: /^https$/ }),
});

export const lessonBaseSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(240),
  difficulty: difficultySchema,
  /** Language the lesson is explained in. */
  locale: z.string().min(2).max(35).default('en'),
  tags: z.array(slugSchema).min(1).max(8),
  references: z.array(referenceSchema).max(5).default([]),
  exercises: z.array(exerciseSchema).min(1).max(12),
});

export const packSchema = z.strictObject({
  id: slugSchema,
  title: z.string().min(1).max(80),
  description: z.string().min(1).max(300),
  /** SPDX identifier. Every pack states its own licence. */
  license: z.string().min(1).max(60),
  attribution: z.string().min(1).max(300),
  /** Lesson slugs in teaching order. */
  lessons: z.array(slugSchema).min(1),
});
export type Pack = z.infer<typeof packSchema>;
