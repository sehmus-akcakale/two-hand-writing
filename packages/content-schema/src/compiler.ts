import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { LAYOUT_IDS, normalizeText, splitGraphemes, strokeFor } from '@thw/typing-engine';
import { parse } from 'yaml';
import { z } from 'zod';
import { packSchema } from './core.ts';
import { KINDS, type KindDefinition } from './kinds/index.ts';
import { lessonSchema } from './lesson.ts';
import type { Catalog, CompiledLesson, Lesson } from './lesson.ts';

/**
 * Turns the content folder into one checked catalog:
 *
 *   content/catalog.yaml                     packs in teaching order
 *   content/<pack>/pack.yaml                 lessons in teaching order
 *   content/<pack>/<lesson>/lesson.yaml
 *   content/<pack>/<lesson>/<exercise file>   referenced by `file:`, unless the
 *                                             kind builds its exercises itself
 *   content/<pack>/<lesson>/cases.json        test cases, never shipped
 */

export class ContentError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`Content has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    this.name = 'ContentError';
    this.problems = problems;
  }
}

/** The API accepts statistics for at most this many different characters per attempt. */
export const MAX_DIFFERENT_CHARACTERS = 200;

/** JSON with sorted keys, so a hash does not depend on key order. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : inner,
  );
}

export function hashOf(value: unknown): string {
  const input = typeof value === 'string' ? value : stableStringify(value);
  return createHash('sha256').update(input).digest('hex').slice(0, 16);
}

const sourceExercise = z.looseObject({ file: z.string().optional(), text: z.string().optional() });
const sourceLesson = z.looseObject({
  kind: z.string(),
  exercises: z.array(sourceExercise).optional(),
});

function buildExercises(kindId: string, brief: unknown) {
  const kind: KindDefinition<string, z.ZodType> | undefined = KINDS.find(({ id }) => id === kindId);
  if (!kind?.exercises) return null;
  const parsed = kind.brief.safeParse(brief);
  if (!parsed.success) throw new Error(`brief: ${z.prettifyError(parsed.error)}`);
  return kind
    .exercises(parsed.data)
    .map((exercise) => ({ ...exercise, text: normalizeText(exercise.text) }));
}

async function readLessonSource(lessonDir: string): Promise<unknown> {
  const raw: unknown = parse(await readFile(path.join(lessonDir, 'lesson.yaml'), 'utf8'));
  const source = sourceLesson.parse(raw);
  const built = buildExercises(source.kind, source['brief']);
  if (built) {
    if (source.exercises)
      throw new Error(`remove "exercises": a ${source.kind} lesson builds them from its brief`);
    return { ...source, exercises: built };
  }
  const exercises = await Promise.all(
    (source.exercises ?? []).map(async ({ file, ...exercise }) => {
      if (file === undefined) return { ...exercise, text: normalizeText(exercise.text ?? '') };
      if (path.basename(file) !== file)
        throw new Error(`"${file}" must be a file in the lesson folder`);
      return {
        ...exercise,
        text: normalizeText(await readFile(path.join(lessonDir, file), 'utf8')),
      };
    }),
  );
  return { ...source, exercises };
}

/** Rules a schema can't express. */
export function checkLesson(lesson: Lesson): string[] {
  const problems: string[] = [];
  const ids = lesson.exercises.map((exercise) => exercise.id);
  if (new Set(ids).size !== ids.length) problems.push('exercise ids must be unique');

  for (const exercise of lesson.exercises) {
    const lines = exercise.text.split('\n');
    const where = `exercise "${exercise.id}"`;

    if (exercise.text.includes('\t')) problems.push(`${where}: use spaces, not tabs`);
    const characters = new Set(splitGraphemes(exercise.text));
    if (characters.size > MAX_DIFFERENT_CHARACTERS) {
      problems.push(
        `${where}: ${characters.size} different characters, at most ${MAX_DIFFERENT_CHARACTERS}; split the text`,
      );
    }
    let previousEnd = 0;
    for (const {
      lines: [from, to],
      title,
    } of exercise.segments) {
      if (from > to || to > lines.length) {
        problems.push(`${where}: note "${title}" covers lines ${from}-${to} of ${lines.length}`);
      }
      if (from <= previousEnd)
        problems.push(`${where}: note "${title}" overlaps the one before it`);
      previousEnd = Math.max(previousEnd, to);
    }

    if (exercise.format === 'code') {
      const tooLong = lines.findIndex((text) => text.length > 80);
      if (tooLong >= 0) problems.push(`${where}: line ${tooLong + 1} is longer than 80 characters`);
      for (const ch of characters) {
        const untypeable = LAYOUT_IDS.filter((id) => strokeFor(id, ch) === null);
        if (untypeable.length > 0) {
          problems.push(`${where}: "${ch}" can't be typed on ${untypeable.join(', ')}`);
        }
      }
    }
  }
  return problems;
}

/** Which packs are published, in teaching order. */
const catalogFileSchema = z.strictObject({ packs: z.array(z.string()).min(1) });

async function foldersIn(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

export async function compileContent(contentDir: string): Promise<Catalog> {
  const problems: string[] = [];
  const packs: Catalog['packs'] = [];
  const lessons: CompiledLesson[] = [];
  const seen = new Map<string, string>();

  const { packs: folders } = catalogFileSchema.parse(
    parse(await readFile(path.join(contentDir, 'catalog.yaml'), 'utf8')),
  );
  for (const orphan of (await foldersIn(contentDir)).filter((name) => !folders.includes(name))) {
    problems.push(`${orphan}: not listed in catalog.yaml`);
  }

  for (const folder of folders) {
    const packDir = path.join(contentDir, folder);
    const parsedPack = packSchema.safeParse(
      parse(await readFile(path.join(packDir, 'pack.yaml'), 'utf8')),
    );
    if (!parsedPack.success) {
      problems.push(`${folder}/pack.yaml: ${z.prettifyError(parsedPack.error)}`);
      continue;
    }
    const pack = parsedPack.data;
    if (pack.id !== folder) problems.push(`${folder}/pack.yaml: id must be "${folder}"`);
    packs.push(pack);

    for (const orphan of (await foldersIn(packDir)).filter(
      (name) => !pack.lessons.includes(name),
    )) {
      problems.push(`${folder}/${orphan}: not listed in pack.yaml`);
    }

    for (const [position, slug] of pack.lessons.entries()) {
      const where = `${folder}/${slug}`;
      try {
        const parsed = lessonSchema.safeParse(await readLessonSource(path.join(packDir, slug)));
        if (!parsed.success) {
          problems.push(`${where}: ${z.prettifyError(parsed.error)}`);
          continue;
        }
        const lesson = parsed.data;
        if (lesson.slug !== slug) problems.push(`${where}: slug must be "${slug}"`);
        const duplicate = seen.get(lesson.slug);
        if (duplicate) problems.push(`${where}: slug is already used by ${duplicate}`);
        seen.set(lesson.slug, where);
        problems.push(...checkLesson(lesson).map((problem) => `${where}: ${problem}`));

        lessons.push({
          packId: pack.id,
          position,
          revision: hashOf(lesson),
          exerciseRevisions: Object.fromEntries(
            lesson.exercises.map((exercise) => [
              exercise.id,
              hashOf({ format: exercise.format, text: exercise.text }),
            ]),
          ),
          lesson,
        });
      } catch (error) {
        problems.push(`${where}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  if (problems.length > 0) throw new ContentError(problems);
  return { revision: hashOf({ packs, lessons }), packs, lessons };
}
