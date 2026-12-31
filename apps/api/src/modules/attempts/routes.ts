import { randomUUIDv7 } from 'node:crypto';
import { z } from 'zod';
import {
  attemptResultSchema,
  attemptTicketSchema,
  finishAttemptSchema,
  kindSchema,
  stageSchema,
  startAttemptSchema,
} from '@thw/contracts';
import type { Database } from '../../platform/database.ts';
import { AppError } from '../../platform/errors.ts';
import { errorResponses } from '../../platform/http.ts';
import type { App } from '../../platform/http.ts';
import type { Metrics } from '../../platform/metrics.ts';
import type { RateLimits } from '../../platform/rate-limits.ts';
import { currentSession } from '../auth/sessions.ts';
import type { Sessions } from '../auth/sessions.ts';
import { findProblem, REJECTIONS } from './checks.ts';
import type { Rejection } from './checks.ts';
import { findExercise, recordAttempt } from './repository.ts';
import { signTicket, TICKET_LIFETIME_MS, verifyTicket } from './ticket.ts';

export function registerAttemptRoutes(
  app: App,
  deps: {
    db: Database;
    sessions: Sessions;
    limits: RateLimits;
    metrics: Metrics;
    ticketSecrets: readonly string[];
  },
): void {
  const { db, sessions, limits, metrics, ticketSecrets } = deps;
  // Prometheus only sees a counter grow when it was there before the first event.
  for (const reason of Object.keys(REJECTIONS)) metrics.attemptsRejected.inc({ reason }, 0);
  for (const kind of kindSchema.options) {
    for (const stage of stageSchema.options) {
      for (const outcome of ['started', 'passed', 'failed', 'repeated']) {
        metrics.attempts.inc({ kind, stage, outcome }, 0);
      }
    }
  }

  app.post(
    '/v1/attempts',
    {
      schema: {
        tags: ['attempts'],
        summary: 'Start an attempt; creates a guest when there is no session',
        body: startAttemptSchema,
        response: { 201: attemptTicketSchema, ...errorResponses },
      },
      preHandler: [sessions.load, limits.hook('attempt_start')],
    },
    async (request, reply) => {
      const { lesson, exercise, revision, stage, layout, errorPolicy } = request.body;
      const found = await findExercise(db, lesson, exercise, revision);
      if (!found) {
        throw new AppError(404, 'exercise_not_found', 'This exercise does not exist.');
      }
      if (found.revisionId === null || found.length === null) {
        throw new AppError(409, 'unknown_revision', 'This text has changed. Reload the page.');
      }

      // Last, so that a request that fails never leaves a guest behind.
      const userId = request.session?.userId ?? (await createGuest());
      const kind = kindSchema.parse(found.kind);
      const issuedAt = Date.now();
      const id = randomUUIDv7();
      const ticket = signTicket(
        {
          id,
          userId,
          revisionId: found.revisionId,
          exerciseId: found.exerciseId,
          kind,
          length: found.length,
          stage,
          layout,
          errorPolicy,
          issuedAt,
        },
        ticketSecrets,
      );
      metrics.attempts.inc({ kind, stage, outcome: 'started' });
      return reply.code(201).send({
        attemptId: id,
        ticket,
        expiresAt: new Date(issuedAt + TICKET_LIFETIME_MS).toISOString(),
      });

      async function createGuest(): Promise<string> {
        await limits.check('guest_create', request);
        const guestId = await sessions.createGuest(reply);
        metrics.guests.inc();
        return guestId;
      }
    },
  );

  app.post(
    '/v1/attempts/:id/finish',
    {
      schema: {
        tags: ['attempts'],
        summary: 'Store the result of an attempt; safe to repeat',
        params: z.object({ id: z.uuid() }),
        body: finishAttemptSchema,
        response: { 200: attemptResultSchema, ...errorResponses },
      },
      preHandler: [sessions.require, limits.hook('attempt_finish')],
    },
    async (request) => {
      const { userId } = currentSession(request);
      const ticket = verifyTicket(request.body.ticket, ticketSecrets);
      const now = new Date();
      const problem = findProblem(request.params.id, ticket, userId, request.body, now.getTime());
      if (problem || !ticket) throw reject(problem ?? 'ticket_invalid');

      const { result, repeated } = await recordAttempt(db, ticket, request.body, now);
      const outcome = repeated ? 'repeated' : result.passed ? 'passed' : 'failed';
      metrics.attempts.inc({ kind: ticket.kind, stage: ticket.stage, outcome });
      return result;
    },
  );

  function reject(reason: Rejection): AppError {
    metrics.attemptsRejected.inc({ reason });
    const [status, message] = REJECTIONS[reason];
    return new AppError(status, reason, message);
  }
}
