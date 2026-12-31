import { z } from 'zod';
import { defineKind } from './define.ts';

/** Becomes a line to type or the title beside one, so it has to fit on one line. */
const phrase = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^\S(?:.*\S)?$/, 'one line, without spaces around it');

const entrySchema = z.strictObject({
  /** The word to learn. Nouns come with their article, if the language has one. */
  term: phrase(60),
  /** In the language of the lesson. Stays visible when the word is hidden. */
  meaning: phrase(80),
  /** What helps to use or to say the word. Accepts `inline code` for words. */
  note: z.string().min(1).max(300),
  /** A sentence with the word, and what the sentence means. */
  example: z.strictObject({ text: phrase(80), meaning: phrase(80) }),
});

const unique = (values: string[]) => new Set(values).size === values.length;

export const vocabulary = defineKind({
  id: 'vocabulary',
  label: 'Vocabulary',
  brief: z.strictObject({
    /** The language to learn, as a BCP 47 tag such as `it`. */
    language: z.string().min(2).max(35),
    direction: z.enum(['ltr', 'rtl']).default('ltr'),
    /** Pronunciation, grammar or manners that concern several of the words. */
    tips: z.array(z.string().min(1).max(400)).min(1).max(4),
    entries: z
      .array(entrySchema)
      .min(4)
      .max(20)
      // A meaning is all the learner sees in recall, so it must point to one word.
      .refine((entries) => unique(entries.map(({ term }) => term)), 'a term is listed twice')
      .refine((entries) => unique(entries.map(({ meaning }) => meaning)), 'two equal meanings'),
  }),

  /** The list is the only source: words and sentences can't drift apart from it. */
  exercises({ language, direction, entries }) {
    const list = (
      id: string,
      label: string,
      lines: { text: string; title: string; note: string }[],
    ) => ({
      id,
      label,
      format: 'prose' as const,
      language,
      direction,
      text: lines.map(({ text }) => text).join('\n'),
      segments: lines.map(({ title, note }, index) => ({
        lines: [index + 1, index + 1] as [number, number],
        title,
        note,
      })),
    });
    return [
      list(
        'words',
        'Words',
        entries.map(({ term, meaning, note }) => ({ text: term, title: meaning, note })),
      ),
      list(
        'sentences',
        'Sentences',
        entries.map(({ term, meaning, example }) => ({
          text: example.text,
          title: example.meaning,
          note: `\`${term}\`: ${meaning}`,
        })),
      ),
    ];
  },
});
