import { randomInt } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Catalog } from '@thw/content-schema';
import type { AttemptResult, AttemptTicket, StartAttempt } from '@thw/contracts';
import { buildApp } from '../../src/app.ts';
import type { AppDependencies } from '../../src/app.ts';
import { signTicket, verifyTicket } from '../../src/modules/attempts/ticket.ts';
import type { Ticket } from '../../src/modules/attempts/ticket.ts';
import { createDatabase } from '../../src/platform/database.ts';
import type { Database } from '../../src/platform/database.ts';
import type { App } from '../../src/platform/http.ts';
import { createMetrics } from '../../src/platform/metrics.ts';
import type { Metrics } from '../../src/platform/metrics.ts';
import { catalogOf, drill, TEXT, typeOut } from './content.ts';
import { createTestDatabase } from './database.ts';
import type { TestDatabase } from './database.ts';

export const ORIGIN = 'https://typing.example';
export const TICKET_SECRETS = ['t'.repeat(32), 'old-'.repeat(8)];

export interface TestApp {
  app: App;
  db: Database;
  metrics: Metrics;
  database: TestDatabase;
  lifecycle: AppDependencies['lifecycle'];
  /** Everything written to the log, one JSON object per line. */
  log: string[];
  close(): Promise<void>;
}

export const DEFAULT_CATALOG = catalogOf({ basics: [drill('home-row')] });

/** The app on its own database, or on one shared with another app. */
export async function startTestApp(
  options: {
    catalog?: Catalog;
    database?: TestDatabase;
    valkey?: Redis | null;
    config?: Partial<AppDependencies['config']>;
    catalogTtlMs?: number;
  } = {},
): Promise<TestApp> {
  const database =
    options.database ?? (await createTestDatabase(options.catalog ?? DEFAULT_CATALOG));
  const db = createDatabase({ ...database.config, poolMax: 5 }, () => undefined);
  const metrics = createMetrics();
  const lifecycle = { shuttingDown: false };
  const log: string[] = [];
  const app = await buildApp({
    config: {
      publicOrigin: ORIGIN,
      ticketSecrets: TICKET_SECRETS,
      trustedProxyHops: 1,
      logLevel: 'info',
      version: 'test',
      ...options.config,
    },
    db,
    valkey: options.valkey ?? null,
    metrics,
    lifecycle,
    logStream: { write: (line) => log.push(line) },
    // 0: every request sees the newest import.
    catalogTtlMs: options.catalogTtlMs ?? 0,
  });
  return {
    app,
    db,
    metrics,
    database,
    lifecycle,
    log,
    close: async () => {
      await app.close();
      await db.close();
      if (!options.database) await database.drop();
    },
  };
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export function randomAddress(): string {
  return `203.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

/** One person's browser: has an address and keeps its cookie. */
export class Visitor {
  readonly #app: App;
  readonly address: string;
  /** `name=value`, or null when there is none. */
  cookie: string | null = null;

  constructor(app: App, address = randomAddress()) {
    this.#app = app;
    this.address = address;
  }

  async send(
    method: Method,
    url: string,
    options: { body?: unknown; headers?: Record<string, string> } = {},
  ) {
    const response = await this.#app.inject({
      method,
      url,
      headers: {
        'sec-fetch-site': 'same-origin',
        'x-forwarded-for': this.address,
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...options.headers,
      },
      ...(options.body === undefined ? {} : { payload: options.body as object }),
    });
    for (const { name, value } of response.cookies) {
      this.cookie = value === '' ? null : `${name}=${value}`;
    }
    return response;
  }

  get(url: string, headers: Record<string, string> = {}) {
    return this.send('GET', url, { headers });
  }

  post(url: string, body?: unknown, headers: Record<string, string> = {}) {
    return this.send('POST', url, { body, headers });
  }

  /** Starts an attempt at the lesson's current text. */
  async start(options: Partial<StartAttempt> = {}): Promise<AttemptTicket> {
    const lesson = options.lesson ?? 'home-row';
    const exercise = options.exercise ?? 'python';
    const revision =
      options.revision ??
      (await this.get(`/v1/lessons/${lesson}`)).json().exerciseRevisions[exercise];
    const response = await this.post('/v1/attempts', {
      stage: 'shadow',
      layout: 'us-qwerty',
      errorPolicy: 'stop',
      ...options,
      lesson,
      exercise,
      revision,
    });
    if (response.statusCode !== 201) throw new Error(`Start failed: ${response.body}`);
    return response.json();
  }

  finish(ticket: AttemptTicket, result: object = typeOut(TEXT)) {
    return this.post(`/v1/attempts/${ticket.attemptId}/finish`, {
      ticket: ticket.ticket,
      ...result,
    });
  }

  /** Starts and finishes, and expects both to work. */
  async practise(
    options: Partial<StartAttempt> = {},
    result: object = typeOut(TEXT),
  ): Promise<AttemptResult> {
    const response = await this.finish(await this.start(options), result);
    if (response.statusCode !== 200) throw new Error(`Finish failed: ${response.body}`);
    return response.json();
  }
}

/** A correctly signed ticket with other contents, for example an older one. */
export function resign(ticket: AttemptTicket, changes: Partial<Ticket>): AttemptTicket {
  const contents = verifyTicket(ticket.ticket, TICKET_SECRETS);
  if (!contents) throw new Error('Not a valid ticket');
  const changed = { ...contents, ...changes };
  return { ...ticket, attemptId: changed.id, ticket: signTicket(changed, TICKET_SECRETS) };
}

export async function metricValue(
  metrics: Metrics,
  name: string,
  labels: Record<string, string> = {},
): Promise<number | undefined> {
  const metric = (await metrics.registry.getMetricsAsJSON()).find((entry) => entry.name === name);
  const matching = metric?.values.filter((entry) =>
    Object.entries(labels).every(
      ([label, value]) => (entry.labels as Record<string, unknown>)[label] === value,
    ),
  );
  return matching?.length ? matching.reduce((sum, { value }) => sum + value, 0) : undefined;
}
