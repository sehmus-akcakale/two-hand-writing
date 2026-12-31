import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { BlockList, isIPv6 } from 'node:net';
import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { RawServerDefault } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorSchema } from '@thw/contracts';
import { AppError } from './errors.ts';

export type App = FastifyInstance<
  RawServerDefault,
  IncomingMessage,
  ServerResponse,
  FastifyBaseLogger,
  ZodTypeProvider
>;

/** Public content: docs/architecture.md, "Caching". */
const PUBLIC_CACHE =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=86400, stale-if-error=86400';
const PRIVATE_CACHE = 'private, no-store';

/** Documents the error shape for every route. */
export const errorResponses = { '4xx': errorSchema, '5xx': errorSchema } as const;

/** nginx creates the id. Anything that doesn't look like one is replaced. */
export function requestId(request: IncomingMessage): string {
  const given = request.headers['x-request-id'];
  return typeof given === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(given) ? given : randomUUID();
}

const privateAddresses = new BlockList();
privateAddresses.addSubnet('10.0.0.0', 8);
privateAddresses.addSubnet('172.16.0.0', 12);
privateAddresses.addSubnet('192.168.0.0', 16);
privateAddresses.addSubnet('127.0.0.0', 8);
privateAddresses.addSubnet('fc00::', 7, 'ipv6');
privateAddresses.addAddress('::1', 'ipv6');

/**
 * Trusts X-Forwarded-For for a fixed number of proxies. The nearest one must
 * have a private address: somebody who reaches the API directly from outside
 * could otherwise invent an address and avoid the rate limits.
 */
export function trustProxies(hops: number): false | ((address: string, hop: number) => boolean) {
  if (hops === 0) return false;
  return (address, hop) =>
    hop < hops && (hop > 0 || privateAddresses.check(address, isIPv6(address) ? 'ipv6' : 'ipv4'));
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Defaults for every response, and protection against cross-site writes. */
export function registerRequestGuards(app: App, publicOrigin: string): void {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
    // Private unless a route says otherwise, so forgetting it is harmless.
    reply.header('cache-control', PRIVATE_CACHE);
    if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request, publicOrigin)) {
      throw new AppError(403, 'cross_site_request', 'This request must come from the site itself.');
    }
  });

  // JSON only: a cross-site form can send text/plain without a preflight.
  app.removeAllContentTypeParsers();
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    // Clients often send the header with an empty body, for example on logout.
    if (body === '') done(null, undefined);
    else parseJson(request, body as string, done);
  });
}

function isSameOrigin(request: FastifyRequest, publicOrigin: string): boolean {
  const fetchSite = request.headers['sec-fetch-site'];
  if (fetchSite !== undefined) return fetchSite === 'same-origin';
  return request.headers.origin === publicOrigin;
}

/**
 * Marks a response as public and answers the browser's revalidation. Returns
 * true when the caller should send an empty 304.
 */
export function isNotModified(request: FastifyRequest, reply: FastifyReply, tag: string): boolean {
  const etag = `"${tag}"`;
  reply.header('cache-control', PUBLIC_CACHE).header('etag', etag);
  const known = request.headers['if-none-match'];
  if (known === undefined) return false;
  // nginx makes the tag weak when it compresses; If-None-Match ignores that.
  return known.split(',').some((candidate) => {
    const value = candidate.trim();
    return value === '*' || value.replace(/^W\//, '') === etag;
  });
}
