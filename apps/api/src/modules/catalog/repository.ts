import { lessonSummarySchema } from '@thw/contracts';
import type { LessonSummary, PackList } from '@thw/contracts';
import { lessonSchema } from '@thw/content-schema';
import type { Lesson } from '@thw/content-schema';
import type { Database, Queryable } from '../../platform/database.ts';
import { searchText } from './search.ts';
import type { CatalogEntry } from './search.ts';

export interface CatalogVersion {
  /** Hash of the whole catalog, from the newest import. */
  revision: string;
  commit: string | null;
}

export interface CatalogContent {
  version: CatalogVersion;
  packs: PackList['items'];
  /** In teaching order. */
  lessons: CatalogEntry[];
  /** Lessons this version of the API can't read. */
  skipped: string[];
}

export async function readVersion(db: Queryable): Promise<CatalogVersion> {
  const { rows } = await db.query<CatalogVersion>(
    `select catalog_revision as revision, git_commit as commit
     from content_imports order by id desc limit 1`,
  );
  return rows[0] ?? { revision: 'empty', commit: null };
}

interface LessonRow {
  id: number;
  slug: string;
  pack_id: string;
  pack_position: number;
  position: number;
  kind: string;
  title: string;
  summary: string;
  difficulty: string;
  tags: string[];
  revision: string;
  exercises: { id: string; label: string; language: string; length: number; revision: string }[];
}

/** Everything but the lesson texts, as one consistent snapshot. */
export async function readCatalog(db: Database): Promise<CatalogContent> {
  return db.transaction(async (client) => {
    await client.query('set transaction isolation level repeatable read, read only');
    const version = await readVersion(client);
    const packs = await client.query<Omit<PackList['items'][number], 'lessonCount'>>(
      `select id, title, description, license, attribution from packs order by position, id`,
    );
    const lessons = await client.query<LessonRow>(
      `select l.id, l.slug, l.pack_id, p.position as pack_position, l.position, l.kind, l.title,
              l.summary, l.difficulty, l.tags, l.revision,
              json_agg(json_build_object(
                'id', e.key, 'label', e.label, 'language', e.language,
                'length', r.length, 'revision', r.revision
              ) order by e.position) as exercises
       from lessons l
       join packs p on p.id = l.pack_id
       join exercises e on e.lesson_id = l.id and e.retired_at is null
       join exercise_revisions r on r.id = e.current_revision_id
       where l.retired_at is null
       group by l.id, p.position
       order by p.position, l.position, l.id`,
    );

    const entries: CatalogEntry[] = [];
    const skipped: string[] = [];
    for (const row of lessons.rows) {
      const summary = parseSummary(row);
      if (summary) entries.push(toEntry(row, summary));
      else skipped.push(row.slug);
    }

    const countIn = (packId: string) =>
      entries.filter(({ summary }) => summary.packId === packId).length;
    return {
      version,
      packs: packs.rows
        .map((pack) => ({ ...pack, lessonCount: countIn(pack.id) }))
        .filter((pack) => pack.lessonCount > 0),
      lessons: entries,
      skipped,
    };
  });
}

/**
 * During a release, old copies of the API see content made for the new one,
 * perhaps with a kind they don't know. They leave out that lesson and keep
 * serving the others.
 */
function parseSummary(row: LessonRow): LessonSummary | null {
  const result = lessonSummarySchema.safeParse({ ...row, packId: row.pack_id });
  return result.success ? result.data : null;
}

function toEntry(row: LessonRow, summary: LessonSummary): CatalogEntry {
  return {
    id: row.id,
    order: [row.pack_position, row.position, row.id],
    revision: row.revision,
    exerciseRevisions: Object.fromEntries(row.exercises.map(({ id, revision }) => [id, revision])),
    summary,
    searchText: searchText(summary),
  };
}

/** Null when the lesson was changed or removed after the snapshot was read. */
export async function readLesson(db: Queryable, entry: CatalogEntry): Promise<Lesson | null> {
  const { rows } = await db.query<{ document: unknown }>(
    'select document from lessons where id = $1 and revision = $2 and retired_at is null',
    [entry.id, entry.revision],
  );
  return rows[0] ? lessonSchema.parse(rows[0].document) : null;
}
