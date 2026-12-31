import { z } from 'zod';
import {
  meSchema,
  preferencesPatchSchema,
  preferencesSchema,
  progressSchema,
  statsSchema,
} from '@thw/contracts';
import type { Database } from '../../platform/database.ts';
import { errorResponses } from '../../platform/http.ts';
import type { App } from '../../platform/http.ts';
import { currentSession } from '../auth/sessions.ts';
import type { Sessions } from '../auth/sessions.ts';
import { describePerson, readPreferences } from './preferences.ts';
import { changePreferences, deletePerson, readProgress, readStats } from './repository.ts';

export function registerMeRoutes(app: App, deps: { db: Database; sessions: Sessions }): void {
  const { db, sessions } = deps;

  app.get(
    '/v1/me',
    {
      schema: {
        tags: ['me'],
        summary: 'Who is using this browser',
        response: { 200: meSchema, ...errorResponses },
      },
      preHandler: sessions.load,
    },
    async (request) => describePerson(request.session),
  );

  app.patch(
    '/v1/me/preferences',
    {
      schema: {
        tags: ['me'],
        summary: 'Change some preferences; returns all of them',
        body: preferencesPatchSchema,
        response: { 200: preferencesSchema, ...errorResponses },
      },
      preHandler: sessions.require,
    },
    async (request) => changePreferences(db, currentSession(request).userId, request.body),
  );

  app.get(
    '/v1/me/progress',
    {
      schema: {
        tags: ['me'],
        summary: 'Best results, stage and review date per exercise',
        response: { 200: progressSchema, ...errorResponses },
      },
      preHandler: sessions.require,
    },
    async (request) => ({ items: await readProgress(db, currentSession(request).userId) }),
  );

  app.get(
    '/v1/me/stats',
    {
      schema: {
        tags: ['me'],
        summary: 'Totals, streak, last 90 days, and keys on the preferred layout',
        response: { 200: statsSchema, ...errorResponses },
      },
      preHandler: sessions.require,
    },
    async (request) => {
      const session = currentSession(request);
      return readStats(db, session.userId, readPreferences(session.preferences).layout);
    },
  );

  app.delete(
    '/v1/me',
    {
      schema: {
        tags: ['me'],
        summary: 'Delete the person and everything about them',
        response: { 204: z.undefined().describe('Deleted'), ...errorResponses },
      },
      preHandler: sessions.require,
    },
    async (request, reply) => {
      await deletePerson(db, currentSession(request).userId);
      sessions.clearCookie(reply);
      return reply.code(204).send();
    },
  );
}
