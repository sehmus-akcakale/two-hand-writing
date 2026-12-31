import type { ErrorPolicy, LayoutId, Stage } from '@thw/typing-engine';
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { TypingModel, type ExerciseData } from '../src/typing/model.ts';
import { PressedKeys } from '../src/typing/pressed-keys.ts';
import { TypingSurface } from '../src/typing/typing-surface.tsx';

export const CODE = 'if a:\n    b = 1';

export function exerciseOf(text: string, patch: Partial<ExerciseData> = {}): ExerciseData {
  return {
    id: 'python',
    label: 'Python',
    format: 'code',
    language: 'python',
    direction: 'ltr',
    text,
    revision: 'r1',
    segments: [],
    tokens: null,
    isList: false,
    ...patch,
  };
}

interface Options {
  text?: string;
  stage?: Stage;
  errorPolicy?: ErrorPolicy;
  layout?: LayoutId;
}

export function renderSurface({
  text = CODE,
  stage = 'shadow',
  errorPolicy = 'advance',
  layout = 'us-qwerty',
}: Options = {}) {
  const model = new TypingModel({ exercise: exerciseOf(text), stage, errorPolicy, seed: 1 });
  const onNotice = vi.fn();
  const onHint = vi.fn(() => void model.hint());
  const onRestart = vi.fn();
  const view = render(
    <TypingSurface
      model={model}
      layout={layout}
      label="Type the example"
      pressed={new PressedKeys()}
      onNotice={onNotice}
      onHint={onHint}
      onRestart={onRestart}
    />,
  );
  const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Type the example' });
  return { ...view, model, box, onNotice, onHint, onRestart };
}

/** What a browser sends for one change. Returns false when it was prevented. */
export function sendInput(box: HTMLElement, inputType: string, data: string | null = null) {
  let accepted = true;
  act(() => {
    accepted = box.dispatchEvent(
      new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true }),
    );
  });
  return accepted;
}

export function typeText(box: HTMLElement, text: string): void {
  for (const ch of text) {
    if (ch === '\n') sendInput(box, 'insertLineBreak');
    else sendInput(box, 'insertText', ch);
  }
}
