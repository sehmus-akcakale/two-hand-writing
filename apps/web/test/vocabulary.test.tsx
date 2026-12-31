// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StageContext } from '../src/kinds/spoiler.tsx';
import { VocabularyBrief } from '../src/kinds/vocabulary.tsx';
import { PracticeRun } from '../src/lesson/practice-run.tsx';
import type { LessonData } from '../src/lesson/types.ts';
import { shuffleList } from '../src/typing/model.ts';
import { exerciseOf, sendInput, typeText } from './helpers.tsx';

const WORDS = { bread: 'pane', apple: 'mela', wine: 'vino', meat: 'carne', milk: 'latte' };

const words = exerciseOf(Object.values(WORDS).join('\n'), {
  id: 'words',
  label: 'Words',
  format: 'prose',
  language: 'it',
  isList: true,
  segments: Object.entries(WORDS).map(([meaning, word], index) => ({
    lines: [index + 1, index + 1],
    title: meaning,
    note: `Remember \`${word}\`.`,
  })),
});
const lesson: LessonData = {
  slug: 'food',
  title: 'Food',
  difficulty: 'easy',
  afterPass: 'stage-then-exercise',
  exercises: [words, { ...words, id: 'sentences', label: 'Sentences' }],
  next: null,
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')));
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function start(stage: 'shadow' | 'fade' | 'recall', seed = 1) {
  const onOpen = vi.fn();
  const { container } = render(
    <PracticeRun
      lesson={lesson}
      exercise={words}
      stage={stage}
      seed={seed}
      onRestart={vi.fn()}
      onOpen={onOpen}
    />,
  );
  const meanings = [...container.querySelectorAll('[data-list] > div > :first-child')].map(
    (cue) => cue.textContent as keyof typeof WORDS,
  );
  return { container, meanings, onOpen, box: screen.getByRole('textbox') };
}

it('shuffles whole items: every word keeps its own meaning and note', () => {
  const orders = [1, 2, 3, 4].map((seed) => {
    const { text, segments } = shuffleList(words, seed);
    const lines = text.split('\n');
    expect([...lines].sort()).toEqual(Object.values(WORDS).sort());
    segments.forEach(({ title, note, lines: [from, to] }, index) => {
      expect([from, to]).toEqual([index + 1, index + 1]);
      expect(lines[index]).toBe(WORDS[title as keyof typeof WORDS]);
      expect(note).toContain(lines[index]);
    });
    return text;
  });
  expect(new Set(orders).size).toBeGreaterThan(2);
  expect(shuffleList(words, 3)).toEqual(shuffleList(words, 3));
});

it('keeps the order of the lesson while the learner copies', () => {
  expect(start('shadow').meanings).toEqual(Object.keys(WORDS));
});

it('shows only the meanings in recall, and accepts the words in the order shown', () => {
  const { container, meanings, onOpen, box } = start('recall', 7);
  expect(meanings).not.toEqual(Object.keys(WORDS));
  for (const word of Object.values(WORDS)) expect(container.textContent).not.toContain(word);

  typeText(box, meanings.map((meaning) => WORDS[meaning]).join('\n'));
  expect(screen.getByRole('heading', { name: 'Recall passed' })).toBeDefined();
  screen.getByRole('button', { name: 'Next: Sentences' }).click();
  expect(onOpen).toHaveBeenCalledWith({ exercise: 'sentences', stage: 'shadow' });
});

it('offers the next stage before the next exercise', () => {
  const { box } = start('shadow');
  typeText(box, words.text);
  expect(screen.getByRole('button', { name: 'Continue with Gaps' })).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Next: Sentences' })).toBeNull();
});

it('reads the meaning and the word to a screen reader, each in its language', () => {
  const { container, box } = start('shadow');
  const first = screen.getAllByRole('listitem').find((item) => /bread/.test(item.textContent));
  expect(first?.textContent).toBe('bread: pane');
  expect(first?.querySelector('[lang="it"]')?.textContent).toBe('pane');
  typeText(box, 'pane');
  sendInput(box, 'insertLineBreak');
  expect(container.textContent).toContain('Line 2 of 5: apple: mela');
});

it('keeps the word list closed once words are hidden', () => {
  const brief = {
    language: 'it',
    direction: 'ltr' as const,
    tips: ['Say `ciao`.'],
    entries: [
      { term: 'pane', meaning: 'bread', note: 'x', example: { text: 'Ecco!', meaning: 'Here!' } },
    ],
  };
  const show = (stage: 'shadow' | 'recall') =>
    render(
      <StageContext value={stage}>
        <VocabularyBrief brief={brief} />
      </StageContext>,
    ).container.querySelector('details');
  expect(show('shadow')).toBeNull();
  expect(show('recall')?.open).toBe(false);
});
