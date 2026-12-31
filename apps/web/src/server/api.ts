import {
  lessonDetailSchema,
  lessonListSchema,
  packListSchema,
  type LessonDetail,
  type LessonList,
  type LessonSummary,
  type PackList,
} from '@thw/contracts';
import { headers } from 'next/headers';
import { cache } from 'react';
import { API_UNAVAILABLE } from '../shared/errors.ts';
import { readEnv } from './env.ts';

export type PackSummary = PackList['items'][number];

/** The API could not answer, or answered with something we can't read. */
export class ApiUnavailableError extends Error {
  readonly digest = API_UNAVAILABLE;
  constructor(path: string, cause: unknown) {
    super(`GET ${path} failed: ${cause instanceof Error ? cause.message : String(cause)}`, {
      cause,
    });
    this.name = 'ApiUnavailableError';
  }
}

const TIMEOUT_MS = 5_000;

/** Structural, so this file does not need zod itself. */
interface Schema<T> {
  parse(value: unknown): T;
}

/** Public content only. Returns null for 404 and throws for everything else. */
async function get<T>(path: string, schema: Schema<T>): Promise<T | null> {
  const { apiInternalUrl } = readEnv();
  // The request id is the only header we read. It links our logs to the API's.
  const requestId = (await headers()).get('x-request-id');
  try {
    const response = await fetch(`${apiInternalUrl}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`status ${response.status}`);
    return schema.parse(await response.json());
  } catch (error) {
    throw new ApiUnavailableError(path, error);
  }
}

async function getRequired<T>(path: string, schema: Schema<T>): Promise<T> {
  const result = await get(path, schema);
  if (result === null) throw new ApiUnavailableError(path, 'status 404');
  return result;
}

export const getPacks = cache(async (): Promise<PackSummary[]> => {
  const { items } = await getRequired('/v1/packs', packListSchema);
  return items;
});

/** Every lesson, in the order the API gives: by pack, then teaching order. */
export const getLessons = cache(async (): Promise<LessonSummary[]> => {
  const lessons: LessonSummary[] = [];
  let cursor: string | null = null;
  do {
    const query: URLSearchParams = new URLSearchParams({
      limit: '100',
      ...(cursor ? { cursor } : {}),
    });
    const page: LessonList = await getRequired(`/v1/lessons?${query}`, lessonListSchema);
    lessons.push(...page.items);
    // An empty page always ends the loop, whatever the cursor says.
    cursor = page.items.length > 0 ? page.nextCursor : null;
  } while (cursor !== null);
  return lessons;
});

/** Null when there is no such lesson. */
export const getLesson = cache(async (slug: string): Promise<LessonDetail | null> => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  return get(`/v1/lessons/${slug}`, lessonDetailSchema);
});
