import type { Catalog, Lesson } from '@thw/content-schema';
import { hashOf } from '@thw/content-schema/compiler';
import { compileScript, TypingSession } from '@thw/typing-engine';
import type { SessionResult } from '@thw/typing-engine';

/** Short enough to finish within the server's two seconds of tolerance. */
export const TEXT = 'let total = 0;';

type Exercise = Partial<Lesson['exercises'][number]> & { text: string };

export function drill(
  slug: string,
  options: {
    title?: string;
    summary?: string;
    difficulty?: Lesson['difficulty'];
    tags?: string[];
    exercises?: Exercise[];
  } = {},
): Lesson {
  return {
    kind: 'typing-drill',
    slug,
    title: options.title ?? `Lesson ${slug}`,
    summary: options.summary ?? 'A short drill.',
    difficulty: options.difficulty ?? 'easy',
    locale: 'en',
    tags: options.tags ?? ['basics'],
    references: [],
    exercises: (options.exercises ?? [{ text: TEXT }]).map((exercise) => ({
      id: 'python',
      label: 'Python',
      format: 'code',
      language: 'python',
      direction: 'ltr',
      segments: [],
      ...exercise,
    })),
    brief: { technique: ['Rest on the home row.'], focusKeys: ['f', 'j'], goal: 'Stay relaxed.' },
  };
}

export function problem(slug: string, options: Parameters<typeof drill>[1] = {}): Lesson {
  return {
    ...drill(slug, options),
    kind: 'code-problem',
    brief: {
      problem: ['Add the numbers.'],
      examples: [{ input: '1 2', output: '3' }],
      constraints: [],
      pattern: 'Loop',
      approach: ['Keep a running total.'],
      complexity: { time: 'O(n)', space: 'O(1)', why: 'One pass.' },
      pitfalls: [],
    },
  };
}

/** Stamps lessons with hashes the way the content compiler does. */
export function catalogOf(packs: Record<string, Lesson[]>): Catalog {
  const content = {
    packs: Object.entries(packs).map(([id, lessons]) => ({
      id,
      title: `Pack ${id}`,
      description: 'For tests.',
      license: 'CC-BY-4.0',
      attribution: 'The test authors',
      lessons: lessons.map((lesson) => lesson.slug),
    })),
    lessons: Object.entries(packs).flatMap(([packId, lessons]) =>
      lessons.map((lesson, position) => ({
        packId,
        position,
        revision: hashOf(lesson),
        exerciseRevisions: Object.fromEntries(
          lesson.exercises.map(({ id, format, text }) => [id, hashOf({ format, text })]),
        ),
        lesson,
      })),
    ),
  };
  return { revision: hashOf(content), ...content };
}

/** Types a text with the real engine, as the browser does. */
export function typeOut(
  text: string,
  options: { durationMs?: number; mistakes?: number } = {},
): SessionResult {
  const session = new TypingSession(compileScript(text, 'code'));
  const keys = session.script.cells.filter((cell) => !cell.auto);
  const presses = [
    ...Array.from({ length: options.mistakes ?? 0 }, () => '\u00a7'),
    ...keys.map((cell) => cell.ch),
  ];
  const step = (options.durationMs ?? 1_400) / (presses.length - 1);
  presses.forEach((ch, index) => session.insert(ch, index * step));
  return session.result();
}
