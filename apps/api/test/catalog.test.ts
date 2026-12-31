import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LessonList } from '@thw/contracts';
import { metricValue, startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { catalogOf, drill, problem, TEXT } from './support/content.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

const PUBLIC_CACHE =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=86400, stale-if-error=86400';

const basics = [
  drill('home-row', { title: 'Home row' }),
  drill('top-row', { title: 'Top row', tags: ['basics', 'letters'], difficulty: 'medium' }),
  drill('numbers', { title: 'Numbers', summary: 'Digits, and the plus sign.' }),
];
const patterns = [
  problem('two-numbers', { title: 'Two numbers', tags: ['hashing'], difficulty: 'medium' }),
  problem('agacta-gezinti', { title: 'Ağaçta gezinti', tags: ['trees'], difficulty: 'hard' }),
];

let test: TestApp;
let visitor: Visitor;
beforeAll(async () => {
  test = await startTestApp({ catalog: catalogOf({ basics, patterns }) });
  visitor = new Visitor(test.app);
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

const slugs = (list: LessonList) => list.items.map((item) => item.slug);
const list = async (query: string): Promise<LessonList> => {
  const response = await visitor.get(`/v1/lessons?${query}`);
  expect(response.statusCode).toBe(200);
  return response.json();
};

describe('listing', () => {
  it('shows packs and lessons in teaching order', async () => {
    const packs = (await visitor.get('/v1/packs')).json().items;
    expect(packs).toMatchObject([
      { id: 'basics', lessonCount: 3, license: 'CC-BY-4.0' },
      { id: 'patterns', lessonCount: 2 },
    ]);
    const all = await list('');
    expect(slugs(all)).toEqual(['home-row', 'top-row', 'numbers', 'two-numbers', 'agacta-gezinti']);
    expect(all.items[0]).toMatchObject({
      packId: 'basics',
      kind: 'typing-drill',
      exercises: [{ id: 'python', label: 'Python', language: 'python', length: TEXT.length }],
    });
  });

  it('filters', async () => {
    expect(slugs(await list('pack=patterns'))).toEqual(['two-numbers', 'agacta-gezinti']);
    expect(slugs(await list('kind=code-problem&difficulty=hard'))).toEqual(['agacta-gezinti']);
    expect(slugs(await list('tag=letters'))).toEqual(['top-row']);
    expect(slugs(await list('difficulty=medium'))).toEqual(['top-row', 'two-numbers']);
    expect(slugs(await list('pack=unknown'))).toEqual([]);
  });

  it('searches title, summary and tags, all words, without accents', async () => {
    expect(slugs(await list('q=NUMBERS'))).toEqual(['numbers', 'two-numbers']);
    expect(slugs(await list('q=numbers+two'))).toEqual(['two-numbers']);
    expect(slugs(await list('q=plus+sign'))).toEqual(['numbers']);
    expect(slugs(await list('q=hashing'))).toEqual(['two-numbers']);
    expect(slugs(await list('q=agacta'))).toEqual(['agacta-gezinti']);
  });

  it('pages through every lesson once, with filters', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page: LessonList = await list(`limit=2${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...slugs(page));
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual(slugs(await list('')));

    const first = await list('difficulty=medium&limit=1');
    const second = await list(`difficulty=medium&limit=1&cursor=${first.nextCursor}`);
    expect([slugs(first), slugs(second), second.nextCursor]).toEqual([
      ['top-row'],
      ['two-numbers'],
      null,
    ]);
  });

  it('refuses invalid queries', async () => {
    for (const [query, code] of [
      ['limit=0', 'invalid_request'],
      ['limit=101', 'invalid_request'],
      ['difficulty=brutal', 'invalid_request'],
      ['cursor=!!', 'invalid_cursor'],
      [`cursor=${Buffer.from('1.2').toString('base64url')}`, 'invalid_cursor'],
    ]) {
      const response = await visitor.get(`/v1/lessons?${query}`);
      expect([query, response.statusCode, response.json().error.code]).toEqual([query, 400, code]);
      expect(response.headers['cache-control']).toBe('private, no-store');
    }
  });
});

describe('one lesson', () => {
  it('comes with its texts, licence and neighbours in the pack', async () => {
    const detail = (await visitor.get('/v1/lessons/top-row')).json();
    expect(detail).toMatchObject({
      packId: 'basics',
      license: 'CC-BY-4.0',
      attribution: 'The test authors',
      previous: { slug: 'home-row', title: 'Home row' },
      next: { slug: 'numbers', title: 'Numbers' },
    });
    expect(detail.lesson).toEqual(basics[1]);
    expect(Object.keys(detail.exerciseRevisions)).toEqual(['python']);
    // The next lesson in the list belongs to another pack.
    expect((await visitor.get('/v1/lessons/numbers')).json().next).toBeNull();
    expect((await visitor.get('/v1/lessons/home-row')).json().previous).toBeNull();
  });

  it('is a 404 that is never cached when there is none', async () => {
    for (const slug of ['no-such-lesson', 'Not%20A%20Slug', '__proto__']) {
      const response = await visitor.get(`/v1/lessons/${slug}`);
      expect([response.statusCode, response.json().error.code]).toEqual([404, 'lesson_not_found']);
      expect(response.headers['cache-control']).toBe('private, no-store');
      expect(response.headers.etag).toBeUndefined();
    }
  });
});

describe('caching', () => {
  it('answers a known ETag with an empty 304', async () => {
    for (const url of [
      '/v1/packs',
      '/v1/lessons?limit=1',
      '/v1/lessons/top-row',
      '/v1/openapi.json',
    ]) {
      const first = await visitor.get(url);
      expect(first.statusCode).toBe(200);
      expect(first.headers['cache-control']).toBe(PUBLIC_CACHE);
      expect(first.headers['set-cookie']).toBeUndefined();
      const etag = String(first.headers.etag);
      expect(etag).toMatch(/^"[^"]+"$/);

      for (const known of [etag, `W/${etag}`, `"other", ${etag}`, '*']) {
        const again = await visitor.get(url, { 'if-none-match': known });
        expect([again.statusCode, again.body, again.headers.etag]).toEqual([304, '', etag]);
        expect(again.headers['cache-control']).toBe(PUBLIC_CACHE);
      }
      expect((await visitor.get(url, { 'if-none-match': '"other"' })).statusCode).toBe(200);
    }
  });
});

describe('a new import', () => {
  it('replaces the content and the ETag, and retires what is gone', async () => {
    const own = await startTestApp({ catalog: catalogOf({ basics, patterns }) });
    try {
      const person = new Visitor(own.app);
      const before = await person.get('/v1/lessons/top-row');
      expect(before.json().next.slug).toBe('numbers');

      await own.database.import(catalogOf({ basics: basics.slice(0, 2) }));
      const etag = String(before.headers.etag);
      const after = await person.get('/v1/lessons/top-row', { 'if-none-match': etag });
      expect(after.statusCode).toBe(200);
      expect(after.headers.etag).not.toBe(etag);
      // The lesson itself is the same, but it is the last one now.
      expect(after.json()).toMatchObject({ revision: before.json().revision, next: null });
      expect((await person.get('/v1/lessons/numbers')).statusCode).toBe(404);
      expect(slugs((await person.get('/v1/lessons')).json())).toEqual(['home-row', 'top-row']);
      expect((await person.get('/v1/packs')).json().items).toHaveLength(1);

      await own.database.import(catalogOf({ basics, patterns }));
      expect((await person.get('/v1/lessons/numbers')).statusCode).toBe(200);
      expect(await metricValue(own.metrics, 'thw_content_info', { commit: 'commit2' })).toBe(1);
      const info = await own.metrics.registry.getSingleMetricAsString('thw_content_info');
      expect(info.match(/^thw_content_info\{/gm)).toHaveLength(1);
    } finally {
      await own.close();
    }
  });

  it('is only looked for every 30 seconds', async () => {
    const own = await startTestApp({ catalog: catalogOf({ basics }), catalogTtlMs: 30_000 });
    try {
      const person = new Visitor(own.app);
      expect((await person.get('/v1/lessons/numbers')).statusCode).toBe(200);
      await own.database.import(catalogOf({ basics: basics.slice(0, 1) }));
      expect((await person.get('/v1/lessons/numbers')).statusCode).toBe(200);
      // Not read yet, and changed since: worth looking earlier.
      expect((await person.get('/v1/lessons/top-row')).statusCode).toBe(404);
    } finally {
      await own.close();
    }
  });

  it('with a kind this version does not know only hides that lesson', async () => {
    const own = await startTestApp({ catalog: catalogOf({ basics }) });
    try {
      await own.database.admin.query(`update lessons set kind = 'hologram' where slug = 'top-row'`);
      const person = new Visitor(own.app);
      expect(slugs((await person.get('/v1/lessons')).json())).toEqual(['home-row', 'numbers']);
      expect((await person.get('/v1/lessons/top-row')).statusCode).toBe(404);
      expect(own.log.join('')).toContain('"lessons":["top-row"]');
    } finally {
      await own.close();
    }
  });
});

describe('without a database', () => {
  it('keeps serving what is in memory', async () => {
    const own = await startTestApp({ catalog: catalogOf({ basics }) });
    try {
      const person = new Visitor(own.app);
      expect((await person.get('/v1/lessons/home-row')).statusCode).toBe(200);
      await own.database.admin.query('revoke select on content_imports, lessons from thw_app');

      expect((await person.get('/v1/lessons/home-row')).statusCode).toBe(200);
      expect((await person.get('/v1/lessons')).json().items).toHaveLength(3);
      const notLoaded = await person.get('/v1/lessons/numbers');
      expect(notLoaded.statusCode).toBe(500);
      expect(notLoaded.headers['cache-control']).toBe('private, no-store');
      expect(notLoaded.body).not.toContain('permission denied');

      await own.database.admin.query('grant select on content_imports, lessons to thw_app');
      expect((await person.get('/v1/lessons/numbers')).statusCode).toBe(200);
    } finally {
      await own.close();
    }
  });
});
