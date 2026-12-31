// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PracticeRun } from '../src/lesson/practice-run.tsx';
import type { LessonData } from '../src/lesson/types.ts';
import { exerciseOf, sendInput, typeText } from './helpers.tsx';

const exercise = exerciseOf('ab', {
  segments: [{ lines: [1, 1], title: 'The first step', note: 'Uses `ab` here.' }],
});
const lesson: LessonData = {
  slug: 'example',
  title: 'Example',
  difficulty: 'easy',
  afterPass: 'stage',
  exercises: [exercise],
  next: { slug: 'other', title: 'Other' },
};

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function start(stage: 'shadow' | 'fade' = 'shadow') {
  const onOpen = vi.fn();
  render(
    <PracticeRun
      lesson={lesson}
      exercise={exercise}
      stage={stage}
      seed={1}
      onRestart={vi.fn()}
      onOpen={onOpen}
    />,
  );
  return { onOpen, box: screen.getByRole('textbox', { name: 'Type Example, Python' }) };
}

it('shows the local result and says so when it could not be saved', async () => {
  const { box, onOpen } = start();
  typeText(box, 'ab');
  const heading = screen.getByRole('heading', { name: 'Shadow passed' });
  expect(document.activeElement).toBe(heading);
  await waitFor(() => expect(screen.getByText('This result was not saved.')).toBeDefined());

  act(() => screen.getByRole('button', { name: 'Continue with Gaps' }).click());
  expect(onOpen).toHaveBeenCalledWith({ stage: 'fade' });
  expect(screen.getByRole('link', { name: 'Next lesson: Other' })).toBeDefined();
});

it('says what a pass needs after too many mistakes', () => {
  const { box } = start();
  typeText(box, 'x');
  sendInput(box, 'deleteContentBackward');
  typeText(box, 'ab');
  expect(screen.getByRole('heading', { name: 'Finished, not passed yet' })).toBeDefined();
  expect(screen.getByText(/reach 95% accuracy/)).toBeDefined();
});

it('explains a paste without typing anything', () => {
  const { box } = start();
  sendInput(box, 'insertFromPaste', 'ab');
  expect(screen.getByText(/Pasting is off here/)).toBeDefined();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('does not give hidden words away in the note', () => {
  start('fade');
  const note = screen.getByText('The first step').parentElement;
  expect(note?.textContent).toContain('Uses __blank here.');
});
