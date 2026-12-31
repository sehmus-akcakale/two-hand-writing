import { z } from 'zod';
import { pageNameSchema, telemetrySchema } from '@thw/contracts';
import { errorResponses } from '../../platform/http.ts';
import type { App } from '../../platform/http.ts';
import type { Metrics } from '../../platform/metrics.ts';
import type { RateLimits } from '../../platform/rate-limits.ts';

/** Page speed and script errors measured in browsers. Never tied to a person. */
export function registerTelemetryRoutes(
  app: App,
  deps: { limits: RateLimits; metrics: Metrics },
): void {
  const { limits, metrics } = deps;
  for (const route of pageNameSchema.options) metrics.clientErrors.inc({ route }, 0);

  app.post(
    '/v1/telemetry',
    {
      schema: {
        tags: ['telemetry'],
        summary: 'Report page speed and script errors',
        body: telemetrySchema,
        response: { 204: z.undefined().describe('Counted'), ...errorResponses },
      },
      preHandler: limits.hook('telemetry'),
    },
    async (request, reply) => {
      for (const event of request.body.events) {
        const { route } = event;
        if (event.type === 'error') metrics.clientErrors.inc({ route });
        else if (event.name === 'CLS') metrics.layoutShift.observe({ route }, event.value);
        else metrics.webVital.observe({ name: event.name, route }, event.value / 1_000);
      }
      // One error per request: enough to find the bug, too little to flood the
      // logs. The text comes from outside, so it can claim anything.
      const error = request.body.events.find((event) => event.type === 'error');
      if (error) {
        request.log.warn(
          { client_error: { page: error.route, message: error.message, stack: error.stack } },
          'browser error',
        );
      }
      return reply.code(204).send();
    },
  );
}
