import { readFile } from 'node:fs/promises';
import type { Client } from 'pg';
import { z } from 'zod';
import { lessonSchema, packSchema } from '@thw/content-schema';
import type { Catalog } from '@thw/content-schema';
import { compileScript } from '@thw/typing-engine';
import { inTransaction } from '../../platform/migrations.ts';

const revision = z.string().regex(/^[0-9a-f]{16}$/);

/** An empty catalog would retire every lesson, so it is refused. */
const catalogSchema: z.ZodType<Catalog> = z.object({
  revision,
  packs: z.array(packSchema).min(1),
  lessons: z
    .array(
      z.object({
        packId: z.string(),
        position: z.int(),
        revision,
        exerciseRevisions: z.record(z.string(), revision),
        lesson: lessonSchema,
      }),
    )
    .min(1),
});

export async function readCatalogFile(file: string): Promise<Catalog> {
  const result = catalogSchema.safeParse(JSON.parse(await readFile(file, 'utf8')));
  if (!result.success) throw new Error(`${file}: ${z.prettifyError(result.error)}`);
  return result.data;
}

/**
 * Makes the content tables match the catalog, in one transaction. It always
 * runs in full but only writes rows that differ, so running it again changes
 * nothing. Content that disappeared is retired, not deleted: results refer to it.
 */
export async function importCatalog(
  client: Client,
  catalog: Catalog,
  gitCommit: string | null,
): Promise<{ changed: boolean }> {
  const packs = catalog.packs.map(({ lessons: _lessons, ...pack }, position) => ({
    ...pack,
    position,
  }));
  const lessons = catalog.lessons.map(({ packId, position, revision, lesson }) => ({
    slug: lesson.slug,
    pack_id: packId,
    position,
    kind: lesson.kind,
    title: lesson.title,
    summary: lesson.summary,
    difficulty: lesson.difficulty,
    tags: lesson.tags,
    revision,
    document: lesson,
  }));
  const exercises = catalog.lessons.flatMap(({ exerciseRevisions, lesson }) =>
    lesson.exercises.map((exercise, position) => ({
      slug: lesson.slug,
      key: exercise.id,
      position,
      label: exercise.label,
      language: exercise.language,
      revision: exerciseRevisions[exercise.id],
      length: compileScript(exercise.text, exercise.format).typeableCount,
    })),
  );

  return inTransaction(client, async () => {
    await client.query(UPSERT_PACKS, [JSON.stringify(packs)]);
    await client.query(UPSERT_LESSONS, [JSON.stringify(lessons)]);
    await client.query(RETIRE_LESSONS, [lessons.map((lesson) => lesson.slug)]);

    const exercisesJson = [JSON.stringify(exercises)];
    await client.query(UPSERT_EXERCISES, exercisesJson);
    await client.query(ADD_REVISIONS, exercisesJson);
    await client.query(SET_CURRENT_REVISIONS, exercisesJson);
    await client.query(RETIRE_EXERCISES, exercisesJson);

    // Compared with the newest import only: going back to older content is a
    // change too, and the API looks at the newest row.
    const { rowCount } = await client.query(
      `insert into content_imports (catalog_revision, git_commit, lessons)
       select $1, $2, $3
       where $1 is distinct from
         (select catalog_revision from content_imports order by id desc limit 1)`,
      [catalog.revision, gitCommit, lessons.length],
    );
    return { changed: rowCount === 1 };
  });
}

const UPSERT_PACKS = `
  insert into packs (id, title, description, license, attribution, position)
  select id, title, description, license, attribution, position
  from jsonb_to_recordset($1::jsonb) as new(
    id text, title text, description text, license text, attribution text, position integer)
  on conflict (id) do update set
    title = excluded.title, description = excluded.description, license = excluded.license,
    attribution = excluded.attribution, position = excluded.position, updated_at = now()
  where (packs.title, packs.description, packs.license, packs.attribution, packs.position)
    is distinct from (excluded.title, excluded.description, excluded.license,
                      excluded.attribution, excluded.position)`;

/** The revision covers every column but the pack and the position. */
const UPSERT_LESSONS = `
  insert into lessons (slug, pack_id, position, kind, title, summary, difficulty, tags,
                       revision, document)
  select slug, pack_id, position, kind, title, summary, difficulty, tags, revision, document
  from jsonb_to_recordset($1::jsonb) as new(
    slug text, pack_id text, position integer, kind text, title text, summary text,
    difficulty text, tags text[], revision text, document jsonb)
  on conflict (slug) do update set
    pack_id = excluded.pack_id, position = excluded.position, kind = excluded.kind,
    title = excluded.title, summary = excluded.summary, difficulty = excluded.difficulty,
    tags = excluded.tags, revision = excluded.revision, document = excluded.document,
    retired_at = null, updated_at = now()
  where lessons.retired_at is not null
    or (lessons.pack_id, lessons.position, lessons.revision)
      is distinct from (excluded.pack_id, excluded.position, excluded.revision)`;

const RETIRE_LESSONS = `
  update lessons set retired_at = now(), updated_at = now()
  where retired_at is null and slug <> all($1::text[])`;

const EXERCISES = `
  jsonb_to_recordset($1::jsonb) as new(
    slug text, key text, position integer, label text, language text, revision text,
    length integer)`;

const UPSERT_EXERCISES = `
  insert into exercises (lesson_id, key, position, label, language)
  select lessons.id, new.key, new.position, new.label, new.language
  from ${EXERCISES} join lessons on lessons.slug = new.slug
  on conflict (lesson_id, key) do update set
    position = excluded.position, label = excluded.label, language = excluded.language,
    retired_at = null
  where exercises.retired_at is not null
    or (exercises.position, exercises.label, exercises.language)
      is distinct from (excluded.position, excluded.label, excluded.language)`;

/** The length of a known text only changes when the typing engine counts anew. */
const ADD_REVISIONS = `
  insert into exercise_revisions (exercise_id, revision, length)
  select exercises.id, new.revision, new.length
  from ${EXERCISES}
  join lessons on lessons.slug = new.slug
  join exercises on exercises.lesson_id = lessons.id and exercises.key = new.key
  on conflict (exercise_id, revision) do update set length = excluded.length
  where exercise_revisions.length <> excluded.length`;

const SET_CURRENT_REVISIONS = `
  update exercises set current_revision_id = known.id
  from ${EXERCISES}
  join lessons on lessons.slug = new.slug
  join exercise_revisions known on known.revision = new.revision
  where exercises.lesson_id = lessons.id and exercises.key = new.key
    and known.exercise_id = exercises.id
    and exercises.current_revision_id is distinct from known.id`;

const RETIRE_EXERCISES = `
  update exercises set retired_at = now()
  from lessons
  where lessons.id = exercises.lesson_id and exercises.retired_at is null
    and not exists (
      select from ${EXERCISES} where new.slug = lessons.slug and new.key = exercises.key)`;
