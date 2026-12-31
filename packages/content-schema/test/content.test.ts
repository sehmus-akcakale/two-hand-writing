import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { compileContent } from '../src/compiler.ts';
import { defineKind, lessonBaseSchema, lessonSchema } from '../src/index.ts';

const PACK = `id: demo
title: Demo
description: A pack for tests
license: CC-BY-4.0
attribution: Test authors
lessons: [first]
`;

const LESSON = `slug: first
kind: typing-drill
title: First
summary: Short
difficulty: easy
tags: [home-row]
brief:
  technique: [Rest on F and J]
  focusKeys: [f, j]
  goal: Even rhythm
exercises:
  - id: main
    label: Drill
    format: code
    language: text
    file: main.txt
    segments:
      - { lines: [1, 1], title: Index fingers, note: Both hands }
`;

let dir: string;
const write = async (name: string, body: string) => {
  const target = path.join(dir, name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body);
};

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'thw-content-'));
  await write('catalog.yaml', 'packs: [demo]\n');
  await write('demo/pack.yaml', PACK);
  await write('demo/first/lesson.yaml', LESSON);
  await write('demo/first/main.txt', 'ff jj\nfj fj\n');
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('compileContent', () => {
  it('reads packs and inlines exercise files', async () => {
    const catalog = await compileContent(dir);
    expect(catalog.lessons).toHaveLength(1);
    expect(catalog.lessons[0]?.lesson.exercises[0]?.text).toBe('ff jj\nfj fj');
  });

  it('orders packs as catalog.yaml lists them and reports a pack it does not list', async () => {
    await write('another/pack.yaml', PACK.replace('demo', 'another').replace('first', 'second'));
    await write('another/second/lesson.yaml', LESSON.replace('slug: first', 'slug: second'));
    await write('another/second/main.txt', 'ff jj\n');
    await expect(compileContent(dir)).rejects.toThrow('another: not listed in catalog.yaml');

    await write('catalog.yaml', 'packs: [demo, another]\n');
    expect((await compileContent(dir)).packs.map((pack) => pack.id)).toEqual(['demo', 'another']);
  });

  it('keeps the exercise revision when only an explanation changes', async () => {
    const before = await compileContent(dir);
    await write('demo/first/lesson.yaml', LESSON.replace('Both hands', 'Reworded'));
    const after = await compileContent(dir);
    expect(after.lessons[0]?.revision).not.toBe(before.lessons[0]?.revision);
    expect(after.lessons[0]?.exerciseRevisions).toEqual(before.lessons[0]?.exerciseRevisions);
    expect(after.revision).not.toBe(before.revision);
  });

  it('gives the same revisions for Windows line endings', async () => {
    const before = await compileContent(dir);
    await write('demo/first/main.txt', 'ff jj\r\nfj fj\r\n');
    expect((await compileContent(dir)).revision).toBe(before.revision);
  });

  it.each([
    ['notes outside the text', LESSON.replace('[1, 1]', '[1, 9]'), /covers lines 1-9 of 2/],
    ['unknown fields', `${LESSON}extra: 1\n`, /extra/],
    ['unknown kinds', LESSON.replace('typing-drill', 'poem'), /demo\/first/],
    [
      'files outside the lesson',
      LESSON.replace('main.txt', '../../secret'),
      /must be a file in the lesson/,
    ],
  ])('rejects %s', async (_name, lesson, message) => {
    await write('demo/first/lesson.yaml', lesson);
    await expect(compileContent(dir)).rejects.toThrow(message);
  });

  it('rejects characters a supported keyboard cannot type', async () => {
    await write('demo/first/main.txt', 'x → y');
    await expect(compileContent(dir)).rejects.toThrow(/"→" can't be typed/);
  });

  it('rejects a text with more different characters than the API accepts', async () => {
    const text = Array.from({ length: 201 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join('');
    await write('demo/first/lesson.yaml', LESSON.replace('format: code', 'format: prose'));
    await write('demo/first/main.txt', text);
    await expect(compileContent(dir)).rejects.toThrow(/201 different characters/);
  });

  it('rejects lesson folders the pack does not list', async () => {
    await write('demo/second/lesson.yaml', LESSON);
    await expect(compileContent(dir)).rejects.toThrow(/second: not listed/);
  });
});

describe('extensibility', () => {
  it('a vocabulary kind needs only its own brief', () => {
    const vocabulary = defineKind({
      id: 'vocabulary',
      label: 'Vocabulary',
      brief: z.strictObject({ from: z.string(), to: z.string() }),
    });
    const schema = lessonBaseSchema.extend({
      kind: z.literal(vocabulary.id),
      brief: vocabulary.brief,
    });
    const lesson = schema.parse({
      slug: 'greetings',
      kind: 'vocabulary',
      title: 'Greetings',
      summary: 'Ten Turkish greetings',
      difficulty: 'easy',
      tags: ['turkish'],
      brief: { from: 'tr', to: 'en' },
      exercises: [
        {
          id: 'words',
          label: 'Words',
          format: 'prose',
          language: 'tr',
          text: 'merhaba\ngünaydın',
          segments: [{ lines: [1, 1], title: 'merhaba', note: 'hello' }],
        },
      ],
    });
    expect(lesson.exercises[0]?.direction).toBe('ltr');
    expect(lessonSchema.safeParse(lesson).success).toBe(false); // not registered yet
  });
});
