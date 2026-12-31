import type { z } from 'zod';
import type { lessonListQuerySchema, LessonList, LessonSummary } from '@thw/contracts';
import { AppError } from '../../platform/errors.ts';

/** Pack position, lesson position, and the id so that no two are equal. */
export type Order = readonly [pack: number, lesson: number, id: number];

export interface CatalogEntry {
  id: number;
  order: Order;
  revision: string;
  exerciseRevisions: Record<string, string>;
  summary: LessonSummary;
  searchText: string;
}

type Query = z.output<typeof lessonListQuerySchema>;

/** Lower case without accents, so "Árvore" is found by "arvore". */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

export function searchText({ title, summary, tags }: LessonSummary): string {
  return fold([title, summary, ...tags].join('\n'));
}

/** `lessons` must be sorted by `order`. */
export function listLessons(lessons: readonly CatalogEntry[], query: Query): LessonList {
  const after = query.cursor === undefined ? null : decodeCursor(query.cursor);
  const words = query.q ? fold(query.q).split(/\s+/) : [];

  const found = lessons.filter(
    ({ order, summary, searchText: text }) =>
      (after === null || compare(order, after) > 0) &&
      (query.pack === undefined || summary.packId === query.pack) &&
      (query.kind === undefined || summary.kind === query.kind) &&
      (query.difficulty === undefined || summary.difficulty === query.difficulty) &&
      (query.tag === undefined || summary.tags.includes(query.tag)) &&
      words.every((word) => text.includes(word)),
  );
  const page = found.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map((entry) => entry.summary),
    nextCursor: last && found.length > page.length ? encodeCursor(last.order) : null,
  };
}

function compare(a: Order, b: Order): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/**
 * The position of the last item instead of a page number: lessons that are
 * added or removed between two pages never cause a repeated or skipped one.
 */
function encodeCursor(order: Order): string {
  return Buffer.from(order.join('.')).toString('base64url');
}

function decodeCursor(cursor: string): Order {
  const match = /^(\d{1,9})\.(\d{1,9})\.(\d{1,10})$/.exec(
    Buffer.from(cursor, 'base64url').toString('latin1'),
  );
  if (!match) throw new AppError(400, 'invalid_cursor', 'This page link is not valid.');
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
