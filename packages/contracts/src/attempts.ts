import { slugSchema } from '@thw/content-schema';
import { z } from 'zod';
import { errorPolicySchema, layoutSchema, revisionSchema, stageSchema } from './common.ts';

/**
 * An attempt is two calls. Start returns a signed ticket and stores nothing
 * about the attempt; finish sends the ticket back with the counts. The ticket
 * makes finish safe to retry and lets the server check the claimed time.
 */

export const startAttemptSchema = z.strictObject({
  lesson: slugSchema,
  exercise: slugSchema,
  /** Exercise revision the page shows; it may be older than the newest one. */
  revision: revisionSchema,
  stage: stageSchema,
  layout: layoutSchema,
  errorPolicy: errorPolicySchema,
});
export type StartAttempt = z.infer<typeof startAttemptSchema>;

export const attemptTicketSchema = z.object({
  attemptId: z.uuid(),
  ticket: z.string(),
  expiresAt: z.iso.datetime(),
});
export type AttemptTicket = z.infer<typeof attemptTicketSchema>;

const count = z.int().min(0).max(100_000);

export const keyStatSchema = z.strictObject({
  hits: count,
  misses: count,
  totalMs: z.int().min(0).max(36_000_000),
});

export const finishAttemptSchema = z.strictObject({
  ticket: z.string().min(1).max(2_000),
  durationMs: z.int().min(0).max(36_000_000),
  correct: count,
  incorrect: count,
  hintsUsed: z.int().min(0).max(1_000),
  consistency: z.number().min(0).max(100),
  /** Keyed by the expected character. */
  keyStats: z
    .record(z.string().min(1).max(32), keyStatSchema)
    .refine((stats) => Object.keys(stats).length <= 200, 'too many keys'),
});
export type FinishAttempt = z.infer<typeof finishAttemptSchema>;

export const attemptResultSchema = z.object({
  attemptId: z.uuid(),
  wpm: z.number(),
  accuracy: z.number(),
  consistency: z.number(),
  passed: z.boolean(),
  personalBest: z.boolean(),
  bestWpm: z.number(),
  nextStage: stageSchema,
  reviewDueAt: z.iso.datetime().nullable(),
});
export type AttemptResult = z.infer<typeof attemptResultSchema>;
