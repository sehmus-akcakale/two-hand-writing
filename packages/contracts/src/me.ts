import { slugSchema } from '@thw/content-schema';
import { z } from 'zod';
import { errorPolicySchema, layoutSchema, stageSchema } from './common.ts';

/** Private to one person: always `Cache-Control: no-store`. */

export const preferencesSchema = z.strictObject({
  layout: layoutSchema.default('us-qwerty'),
  errorPolicy: errorPolicySchema.default('advance'),
  showKeyboard: z.boolean().default(true),
  sound: z.boolean().default(false),
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  /** Exercise id preselected when a lesson offers it, e.g. `python`. */
  preferredExercise: slugSchema.nullable().default(null),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const preferencesPatchSchema = z.strictObject({
  layout: layoutSchema.optional(),
  errorPolicy: errorPolicySchema.optional(),
  showKeyboard: z.boolean().optional(),
  sound: z.boolean().optional(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
  preferredExercise: slugSchema.nullable().optional(),
});
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

/** `none`: this browser has no session yet. One starts with the first attempt. */
export const meSchema = z.object({
  status: z.enum(['none', 'guest', 'member']),
  displayName: z.string().nullable(),
  email: z.string().nullable(),
  preferences: preferencesSchema,
});
export type Me = z.infer<typeof meSchema>;

export const exerciseProgressSchema = z.object({
  lesson: slugSchema,
  exercise: slugSchema,
  attempts: z.number().int(),
  bestWpm: z.number(),
  bestAccuracy: z.number(),
  /** Highest stage passed, or null when none was. */
  stagePassed: stageSchema.nullable(),
  nextStage: stageSchema,
  lastAttemptAt: z.iso.datetime(),
  reviewDueAt: z.iso.datetime().nullable(),
});
export type ExerciseProgress = z.infer<typeof exerciseProgressSchema>;

export const progressSchema = z.object({ items: z.array(exerciseProgressSchema) });
export type Progress = z.infer<typeof progressSchema>;

/** Lifetime totals. The limits of a single attempt do not apply. */
const lifetimeCount = z.number().int().min(0);

export const statsSchema = z.object({
  totals: z.object({
    attempts: z.number().int(),
    characters: z.number().int(),
    minutes: z.number(),
    /** Days in a row with at least one attempt, up to today or yesterday (UTC). */
    streakDays: z.number().int(),
  }),
  /** Oldest first, only days with practice, at most 90. */
  days: z.array(
    z.object({
      date: z.iso.date(),
      attempts: z.number().int(),
      characters: z.number().int(),
      minutes: z.number(),
      wpm: z.number(),
      accuracy: z.number(),
    }),
  ),
  /** By key code, for the preferred layout only. */
  keys: z.record(
    z.string(),
    z.object({ hits: lifetimeCount, misses: lifetimeCount, totalMs: lifetimeCount }),
  ),
});
export type Stats = z.infer<typeof statsSchema>;
