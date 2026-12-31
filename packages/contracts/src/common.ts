import { z } from 'zod';

export const stageSchema = z.enum(['shadow', 'fade', 'recall']);
export const layoutSchema = z.enum(['us-qwerty', 'tr-q']);
export const errorPolicySchema = z.enum(['stop', 'advance']);

/** Content hash made by the content compiler. */
export const revisionSchema = z.string().regex(/^[0-9a-f]{16}$/);

/** Every error response has this shape. `requestId` finds the matching log lines. */
export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});
export type ApiError = z.infer<typeof errorSchema>;
