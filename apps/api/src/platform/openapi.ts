import { createHash } from 'node:crypto';
import swagger from '@fastify/swagger';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { isNotModified } from './http.ts';
import type { App } from './http.ts';

/** Must run before the routes are added: it collects them as they appear. */
export async function registerOpenApi(app: App, version: string): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Two-Hand Writing API',
        description:
          'Writes need a JSON body and must come from the site itself: ' +
          '`Sec-Fetch-Site: same-origin`, or an `Origin` header with the address of the site.',
        version,
      },
      // nginx removes /api before a request reaches this service.
      servers: [{ url: '/api' }],
    },
    transform: jsonSchemaTransform,
  });

  let document: { body: string; tag: string } | undefined;
  app.get('/v1/openapi.json', { schema: { hide: true } }, async (request, reply) => {
    if (!document) {
      const body = JSON.stringify(app.swagger());
      document = { body, tag: createHash('sha256').update(body).digest('hex').slice(0, 16) };
    }
    if (isNotModified(request, reply, document.tag)) return reply.code(304).send();
    return reply.type('application/json; charset=utf-8').send(document.body);
  });
}
