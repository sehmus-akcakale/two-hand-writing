import { createHash } from 'node:crypto';
import rateLimit, { normalizeIP } from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import type { Login } from '@thw/contracts';
import { AppError } from './errors.ts';
import type { App } from './http.ts';
import type { Metrics } from './metrics.ts';

const MINUTE = 60_000;

interface Limit {
  max: number;
  windowMs: number;
  key: (request: FastifyRequest) => string;
}

/** An IPv6 user owns a whole /64 network, so that counts as one address. */
const byAddress = (request: FastifyRequest) => normalizeIP(request.ip);
const byUser = (request: FastifyRequest) => request.session?.userId ?? byAddress(request);
/** Runs after validation, so the email is there and in lower case. */
const byAccount = (request: FastifyRequest) =>
  createHash('sha256')
    .update((request.body as Login).email)
    .digest('base64url');

/** Address limits are generous because a whole classroom can share one. */
const LIMITS = {
  general: { max: 600, windowMs: MINUTE, key: byAddress },
  attempt_start: { max: 60, windowMs: MINUTE, key: byUser },
  attempt_finish: { max: 60, windowMs: MINUTE, key: byUser },
  guest_create: { max: 120, windowMs: 10 * MINUTE, key: byAddress },
  login_account: { max: 5, windowMs: MINUTE, key: byAccount },
  login_address: { max: 20, windowMs: MINUTE, key: byAddress },
  register: { max: 10, windowMs: 60 * MINUTE, key: byAddress },
  telemetry: { max: 60, windowMs: MINUTE, key: byAddress },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;

export interface RateLimits {
  /** Counts the request and throws a 429 when it is one too many. */
  check(name: LimitName, request: FastifyRequest): Promise<void>;
  /** The same as a route hook. */
  hook(name: LimitName): (request: FastifyRequest) => Promise<void>;
}

/**
 * Counters are shared through Valkey, or kept per copy without it. If Valkey
 * does not answer, requests are allowed: nginx still has its own limits.
 */
export async function registerRateLimits(
  app: App,
  options: { valkey: Redis | null; metrics: Metrics; trustedProxyHops: number },
): Promise<RateLimits> {
  await app.register(rateLimit, {
    global: false,
    skipOnError: true,
    nameSpace: 'thw:limit:',
    ...(options.valkey ? { redis: options.valkey } : {}),
  });

  const names = Object.keys(LIMITS) as LimitName[];
  const counters = Object.fromEntries(
    names.map((name) => {
      const { max, windowMs, key } = LIMITS[name];
      options.metrics.rateLimited.inc({ limit: name }, 0);
      // The plugin stores all of these under one prefix, so the name is needed.
      const keyGenerator = (request: FastifyRequest) => `${name}:${key(request)}`;
      return [name, app.createRateLimit({ max, timeWindow: windowMs, keyGenerator })];
    }),
  ) as Record<LimitName, ReturnType<App['createRateLimit']>>;

  async function check(name: LimitName, request: FastifyRequest): Promise<void> {
    const count = await counters[name](request);
    if (count.isAllowed || !count.isExceeded) return;
    options.metrics.rateLimited.inc({ limit: name });
    throw new AppError(429, 'rate_limited', 'Too many requests. Please wait a moment.', {
      'retry-after': String(Math.max(1, count.ttlInSeconds)),
    });
  }

  app.addHook('onRequest', async (request) => {
    if (request.routeOptions.url === '/healthz' || request.routeOptions.url === '/readyz') return;
    if (isInternalRead(request, options.trustedProxyHops)) return;
    await check('general', request);
  });

  return { check, hook: (name) => (request) => check(name, request) };
}

/**
 * The web app reads content straight from the API, for all visitors at once,
 * so its address must not run into a limit meant for one visitor. Requests from
 * outside always pass nginx, which adds X-Forwarded-For.
 */
function isInternalRead(request: FastifyRequest, trustedProxyHops: number): boolean {
  return (
    trustedProxyHops > 0 &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    request.headers['x-forwarded-for'] === undefined
  );
}
