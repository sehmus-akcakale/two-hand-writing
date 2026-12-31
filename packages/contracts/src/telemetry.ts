import { z } from 'zod';

/** Browser measurements. No user id, no typed text, no full URL. */
export const telemetrySchema = z.strictObject({
  events: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({
          type: z.literal('vital'),
          name: z.enum(['LCP', 'INP', 'CLS', 'TTFB', 'FCP']),
          value: z.number().min(0).max(600_000),
          route: z.enum(['home', 'learn', 'lesson', 'progress', 'account', 'other']),
        }),
        z.strictObject({
          type: z.literal('error'),
          message: z.string().max(300),
          stack: z.string().max(2_000).optional(),
          route: z.enum(['home', 'learn', 'lesson', 'progress', 'account', 'other']),
        }),
      ]),
    )
    .min(1)
    .max(20),
});
export type Telemetry = z.infer<typeof telemetrySchema>;
