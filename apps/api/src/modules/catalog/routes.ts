import { z } from 'zod';
import {
  lessonDetailSchema,
  lessonListQuerySchema,
  lessonListSchema,
  packListSchema,
} from '@thw/contracts';
import { AppError } from '../../platform/errors.ts';
import { errorResponses, isNotModified } from '../../platform/http.ts';
import type { App } from '../../platform/http.ts';
import type { Catalog } from './catalog.ts';
import { listLessons } from './search.ts';

const notModified = z.undefined().describe('The copy you have is current');

export function registerCatalogRoutes(app: App, catalog: Catalog, version: string): void {
  // A new release may format the same content differently, so it is in the tag.
  const tagFor = (revision: string) => `${revision}-${version}`;

  app.get(
    '/v1/packs',
    {
      schema: {
        tags: ['catalog'],
        summary: 'Packs in teaching order',
        response: { 200: packListSchema, 304: notModified, ...errorResponses },
      },
    },
    async (request, reply) => {
      const { packs, version: current } = await catalog.snapshot();
      if (isNotModified(request, reply, tagFor(current.revision))) return reply.code(304).send();
      return { items: packs };
    },
  );

  app.get(
    '/v1/lessons',
    {
      schema: {
        tags: ['catalog'],
        summary: 'Lessons in teaching order, filtered and searched',
        querystring: lessonListQuerySchema,
        response: { 200: lessonListSchema, 304: notModified, ...errorResponses },
      },
    },
    async (request, reply) => {
      const { lessons, version: current } = await catalog.snapshot();
      const page = listLessons(lessons, request.query);
      if (isNotModified(request, reply, tagFor(current.revision))) return reply.code(304).send();
      return page;
    },
  );

  app.get(
    '/v1/lessons/:slug',
    {
      schema: {
        tags: ['catalog'],
        summary: 'One lesson with its texts',
        // Not checked against the slug pattern: an odd slug is just not found.
        params: z.object({ slug: z.string() }),
        response: { 200: lessonDetailSchema, 304: notModified, ...errorResponses },
      },
    },
    async (request, reply) => {
      const found = await catalog.lesson(request.params.slug);
      if (!found) {
        // Never cached: the body has the id of this request, not of the next one.
        throw new AppError(404, 'lesson_not_found', 'This lesson does not exist.');
      }
      if (isNotModified(request, reply, tagFor(found.version.revision))) {
        return reply.code(304).send();
      }
      return found.detail;
    },
  );
}
