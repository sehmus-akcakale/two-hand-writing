/**
 * Development stand-in for the API: real content, attempts kept in memory.
 *
 *   node apps/web/dev/mock-api.ts            (port 4100, or MOCK_API_PORT)
 *
 * It follows packages/contracts closely enough to work on every page. It does
 * not check tickets, passwords or limits. Never run it for real visitors.
 *
 * Add `?` settings with POST /v1/dev { "fail": "start" | "finish" | "all" | null }
 * to see how the pages behave when the API has problems, and
 * POST /v1/dev { "seed": true } to fill the current session with practice.
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { compileContent } from '@thw/content-schema/compiler';
import {
  finishAttemptSchema,
  loginSchema,
  meSchema,
  preferencesPatchSchema,
  preferencesSchema,
  progressSchema,
  registerSchema,
  startAttemptSchema,
  statsSchema,
  telemetrySchema,
  type ExerciseProgress,
  type Preferences,
  type StartAttempt,
  type Stats,
} from '@thw/contracts';
import {
  accuracyPercent,
  compileScript,
  isPass,
  scheduleReview,
  STAGES,
  strokeFor,
  suggestStage,
  wordsPerMinute,
  type ReviewState,
} from '@thw/typing-engine';

interface Session {
  email: string | null;
  displayName: string | null;
  preferences: Preferences;
  progress: Map<string, ExerciseProgress & { review: ReviewState }>;
  days: Map<string, Stats['days'][number]>;
  keys: Stats['keys'];
}

const port = Number(process.env.MOCK_API_PORT ?? 4100);
const catalog = await compileContent(path.resolve(import.meta.dirname, '../../../content'));
const sessions = new Map<string, Session>();
const accounts = new Map<string, { password: string; session: Session }>();
const attempts = new Map<string, StartAttempt>();
let failing: string | null = null;

const summaries = catalog.lessons.map(({ packId, lesson }) => ({
  slug: lesson.slug,
  packId,
  kind: lesson.kind,
  title: lesson.title,
  summary: lesson.summary,
  difficulty: lesson.difficulty,
  tags: lesson.tags,
  exercises: lesson.exercises.map((exercise) => ({
    id: exercise.id,
    label: exercise.label,
    language: exercise.language,
    length: compileScript(exercise.text, exercise.format).typeableCount,
  })),
}));

function newSession(): Session {
  return {
    email: null,
    displayName: null,
    preferences: preferencesSchema.parse({}),
    progress: new Map(),
    days: new Map(),
    keys: {},
  };
}

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as unknown) : {};
}

interface Result<T> {
  success: boolean;
  data?: T;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}
function valid<T>(result: Result<T>): T {
  if (result.success) return result.data as T;
  const fields = Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
  );
  throw new HttpError(400, 'validation_failed', 'Some fields are not valid', fields);
}

function record(session: Session, start: StartAttempt, body: unknown, now = new Date()) {
  const finish = valid(finishAttemptSchema.safeParse(body));
  const lesson = catalog.lessons.find((item) => item.lesson.slug === start.lesson);
  const exercise = lesson?.lesson.exercises.find((item) => item.id === start.exercise);
  if (!exercise) throw new HttpError(404, 'not_found', 'No such exercise');
  const characters = compileScript(exercise.text, exercise.format).typeableCount;
  const wpm = wordsPerMinute(characters, finish.durationMs);
  const accuracy = accuracyPercent(finish.correct, finish.incorrect);
  const outcome = { stage: start.stage, accuracy, hintsUsed: finish.hintsUsed, characters };
  const passed = isPass(outcome);

  const id = `${start.lesson}/${start.exercise}`;
  const before = session.progress.get(id);
  const review = scheduleReview(before?.review ?? { streak: 0, dueAt: null }, outcome, now);
  const stagePassed =
    passed &&
    STAGES.indexOf(start.stage) > (before?.stagePassed ? STAGES.indexOf(before.stagePassed) : -1)
      ? start.stage
      : (before?.stagePassed ?? null);
  session.progress.set(id, {
    lesson: start.lesson,
    exercise: start.exercise,
    attempts: (before?.attempts ?? 0) + 1,
    bestWpm: Math.max(before?.bestWpm ?? 0, wpm),
    bestAccuracy: Math.max(before?.bestAccuracy ?? 0, accuracy),
    stagePassed,
    nextStage: suggestStage(outcome),
    lastAttemptAt: now.toISOString(),
    reviewDueAt: review.dueAt?.toISOString() ?? null,
    review,
  });

  const date = now.toISOString().slice(0, 10);
  const day = session.days.get(date);
  const minutes = finish.durationMs / 60_000;
  const share = (day?.minutes ?? 0) / ((day?.minutes ?? 0) + minutes || 1);
  session.days.set(date, {
    date,
    attempts: (day?.attempts ?? 0) + 1,
    characters: (day?.characters ?? 0) + characters,
    minutes: (day?.minutes ?? 0) + minutes,
    wpm: (day?.wpm ?? 0) * share + wpm * (1 - share),
    accuracy: (day?.accuracy ?? 0) * share + accuracy * (1 - share),
  });
  for (const [key, stat] of Object.entries(finish.keyStats)) {
    const total = (session.keys[key] ??= { hits: 0, misses: 0, totalMs: 0 });
    total.hits += stat.hits;
    total.misses += stat.misses;
    total.totalMs += stat.totalMs;
  }

  return {
    attemptId: randomUUID(),
    wpm,
    accuracy,
    consistency: finish.consistency,
    passed,
    personalBest: before !== undefined && passed && wpm > before.bestWpm,
    bestWpm: Math.max(before?.bestWpm ?? 0, wpm),
    nextStage: suggestStage(outcome),
    reviewDueAt: review.dueAt?.toISOString() ?? null,
  };
}

/** Three weeks of made-up practice, always the same. For looking at pages only. */
function seed(session: Session): void {
  let state = 7;
  const random = () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  const plan: [number, string, string, StartAttempt['stage']][] = [
    [24, 'home-row', 'first-keys', 'shadow'],
    [24, 'home-row', 'words', 'shadow'],
    [23, 'top-row', 'reaches', 'shadow'],
    [21, 'top-row', 'words', 'shadow'],
    [20, 'bottom-row', 'words', 'shadow'],
    [17, 'both-hands', 'flow', 'shadow'],
    [16, 'both-hands', 'flow', 'fade'],
    [14, 'two-sum', 'python', 'shadow'],
    [14, 'two-sum', 'python', 'fade'],
    [13, 'valid-palindrome', 'python', 'shadow'],
    [10, 'two-sum', 'python', 'recall'],
    [9, 'binary-search', 'python', 'shadow'],
    [8, 'binary-search', 'python', 'fade'],
    [6, 'brackets-and-symbols', 'brackets', 'shadow'],
    [5, 'valid-parentheses', 'python', 'shadow'],
    [3, 'climbing-stairs', 'python', 'shadow'],
    [2, 'climbing-stairs', 'python', 'fade'],
    [1, 'merge-intervals', 'python', 'shadow'],
    [0, 'reverse-linked-list', 'python', 'shadow'],
  ];
  for (const [daysAgo, lesson, exerciseId, stage] of plan) {
    const compiled = catalog.lessons.find((item) => item.lesson.slug === lesson);
    const exercise = compiled?.lesson.exercises.find((item) => item.id === exerciseId);
    if (!compiled || !exercise) continue;
    const script = compileScript(exercise.text, exercise.format);
    const skill = 1 - daysAgo / 40;
    const keyStats: Stats['keys'] = {};
    let correct = 0;
    let incorrect = 0;
    let durationMs = 0;
    for (const cell of script.cells) {
      if (cell.auto) continue;
      const stat = (keyStats[cell.ch] ??= { hits: 0, misses: 0, totalMs: 0 });
      const stroke = strokeFor('us-qwerty', cell.ch);
      const reach = stroke?.finger === 'pinky' ? 2.2 : stroke?.finger === 'ring' ? 1.5 : 1;
      const symbol = /[a-z ]/i.test(cell.ch) ? 1 : 2.4;
      const left = stroke?.hand === 'left' ? 0.8 : 1.15;
      const ms = Math.round((230 + random() * 160) * (0.7 + 0.3 * reach * symbol) * (1.6 - skill));
      stat.hits += 1;
      stat.totalMs += ms;
      durationMs += ms;
      correct += 1;
      if (random() < 0.022 * reach * symbol * left * (1.7 - skill)) {
        stat.misses += 1;
        incorrect += 1;
      }
    }
    const now = new Date(Date.now() - daysAgo * 86_400_000);
    record(
      session,
      {
        lesson,
        exercise: exerciseId,
        revision: compiled.exerciseRevisions[exerciseId] ?? '',
        stage,
        layout: 'us-qwerty',
        errorPolicy: 'advance',
      },
      { ticket: 'seed', durationMs, correct, incorrect, hintsUsed: 0, consistency: 71, keyStats },
      now,
    );
  }
}

function stats(session: Session): Stats {
  const days = [...session.days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-90);
  let streakDays = 0;
  const cursor = new Date();
  if (!session.days.has(cursor.toISOString().slice(0, 10)))
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (session.days.has(cursor.toISOString().slice(0, 10))) {
    streakDays += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  const sum = (key: 'attempts' | 'characters' | 'minutes') =>
    days.reduce((total, day) => total + day[key], 0);
  return {
    totals: {
      attempts: sum('attempts'),
      characters: sum('characters'),
      minutes: sum('minutes'),
      streakDays,
    },
    days,
    keys: session.keys,
  };
}

function requireSession(session: Session | undefined): Session {
  if (!session) throw new HttpError(401, 'session_required', 'Start practising or sign in first');
  return session;
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const route = `${request.method} ${url.pathname}`;
  const cookie = /(?:^|;\s*)thw_mock=([^;]+)/.exec(request.headers.cookie ?? '')?.[1];
  let session = cookie ? sessions.get(cookie) : undefined;

  const send = (status: number, body?: unknown) => {
    response.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': url.pathname.startsWith('/v1/lessons') ? 'public, max-age=60' : 'no-store',
    });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const openSession = (next: Session) => {
    const token = randomUUID();
    sessions.set(token, next);
    session = next;
    response.setHeader('Set-Cookie', `thw_mock=${token}; Path=/; HttpOnly; SameSite=Lax`);
  };
  const me = () =>
    meSchema.parse({
      status: session ? (session.email ? 'member' : 'guest') : 'none',
      displayName: session?.displayName ?? null,
      email: session?.email ?? null,
      preferences: session?.preferences ?? {},
    });

  if (route === 'POST /v1/dev') {
    const body = (await readBody(request)) as { fail?: string | null; seed?: boolean };
    if (body.fail !== undefined) failing = body.fail;
    if (body.seed) {
      if (!session) openSession(newSession());
      if (session) seed(session);
    }
    return send(200, { failing });
  }
  const isWrite = request.method === 'POST' && url.pathname.startsWith('/v1/attempts');
  const isFinish = isWrite && url.pathname.endsWith('/finish');
  if (failing === 'all' || (failing === 'start' && isWrite) || (failing === 'finish' && isFinish)) {
    throw new HttpError(503, 'unavailable', 'The mock API was told to fail');
  }

  if (route === 'GET /v1/packs') {
    return send(200, {
      items: catalog.packs.map(({ lessons, ...pack }) => ({
        ...pack,
        lessonCount: lessons.length,
      })),
    });
  }
  if (route === 'GET /v1/lessons') {
    const start = Number(url.searchParams.get('cursor') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 50);
    const end = start + limit;
    return send(200, {
      items: summaries.slice(start, end),
      nextCursor: end < summaries.length ? String(end) : null,
    });
  }
  const slug = /^\/v1\/lessons\/([^/]+)$/.exec(url.pathname)?.[1];
  if (request.method === 'GET' && slug) {
    const index = catalog.lessons.findIndex((item) => item.lesson.slug === slug);
    const found = catalog.lessons[index];
    if (!found) throw new HttpError(404, 'not_found', 'No such lesson');
    const pack = catalog.packs.find((item) => item.id === found.packId);
    const neighbour = (offset: number) => {
      const other = catalog.lessons[index + offset];
      return other?.packId === found.packId
        ? { slug: other.lesson.slug, title: other.lesson.title }
        : null;
    };
    return send(200, {
      revision: found.revision,
      exerciseRevisions: found.exerciseRevisions,
      packId: found.packId,
      license: pack?.license,
      attribution: pack?.attribution,
      lesson: found.lesson,
      previous: neighbour(-1),
      next: neighbour(1),
    });
  }

  if (route === 'POST /v1/attempts') {
    const start = valid(startAttemptSchema.safeParse(await readBody(request)));
    if (!session) openSession(newSession());
    const attemptId = randomUUID();
    attempts.set(attemptId, start);
    return send(201, {
      attemptId,
      ticket: `mock.${attemptId}`,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
  }
  const attemptId = /^\/v1\/attempts\/([^/]+)\/finish$/.exec(url.pathname)?.[1];
  if (request.method === 'POST' && attemptId) {
    const start = attempts.get(attemptId);
    if (!start) throw new HttpError(400, 'ticket_invalid', 'Unknown attempt');
    return send(200, record(requireSession(session), start, await readBody(request)));
  }

  if (route === 'GET /v1/me') return send(200, me());
  if (route === 'PATCH /v1/me/preferences') {
    const patch = valid(preferencesPatchSchema.safeParse(await readBody(request)));
    const current = requireSession(session);
    current.preferences = preferencesSchema.parse({ ...current.preferences, ...patch });
    return send(200, current.preferences);
  }
  if (route === 'GET /v1/me/progress') {
    return send(
      200,
      progressSchema.parse({ items: [...requireSession(session).progress.values()] }),
    );
  }
  if (route === 'GET /v1/me/stats') {
    return send(200, statsSchema.parse(stats(requireSession(session))));
  }
  if (route === 'DELETE /v1/me') {
    const current = requireSession(session);
    if (current.email) accounts.delete(current.email);
    if (cookie) sessions.delete(cookie);
    response.setHeader('Set-Cookie', 'thw_mock=; Path=/; Max-Age=0');
    return send(204);
  }
  if (route === 'POST /v1/auth/register') {
    const body = valid(registerSchema.safeParse(await readBody(request)));
    if (accounts.has(body.email)) {
      throw new HttpError(409, 'email_taken', 'An account with this email already exists', {
        email: 'An account with this email already exists',
      });
    }
    const next = session ?? newSession();
    next.email = body.email;
    next.displayName = body.displayName;
    accounts.set(body.email, { password: body.password, session: next });
    openSession(next);
    return send(201, me());
  }
  if (route === 'POST /v1/auth/login') {
    const body = valid(loginSchema.safeParse(await readBody(request)));
    const account = accounts.get(body.email);
    if (account?.password !== body.password) {
      throw new HttpError(401, 'invalid_credentials', 'Email or password is wrong');
    }
    openSession(account.session);
    return send(200, me());
  }
  if (route === 'POST /v1/auth/logout') {
    if (cookie) sessions.delete(cookie);
    response.setHeader('Set-Cookie', 'thw_mock=; Path=/; Max-Age=0');
    return send(204);
  }
  if (route === 'POST /v1/telemetry') {
    valid(telemetrySchema.safeParse(await readBody(request)));
    return send(204);
  }
  throw new HttpError(404, 'not_found', 'No such address');
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    const known = error instanceof HttpError ? error : null;
    response.writeHead(known?.status ?? 500, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({
        error: {
          code: known?.code ?? 'internal',
          message: known?.message ?? String(error),
          requestId: 'mock',
          ...(known?.fields ? { fields: known.fields } : {}),
        },
      }),
    );
  });
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Mock API with ${summaries.length} lessons on http://127.0.0.1:${port}\n`);
});
