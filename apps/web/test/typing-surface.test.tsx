// @vitest-environment jsdom
import { CellState } from '@thw/typing-engine';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CODE, renderSurface, sendInput, typeText } from './helpers.tsx';

afterEach(cleanup);

const visibleText = (container: HTMLElement) =>
  container.querySelector('[translate="no"]')?.textContent ?? '';

describe('typing', () => {
  it('finishes a text and fills in the indentation after Enter', () => {
    const { model, box } = renderSurface();
    typeText(box, 'if a:\n');
    expect(model.session.getSnapshot().cursor).toBe(CODE.indexOf('b'));
    typeText(box, 'b = 1');
    expect(model.session.getSnapshot()).toMatchObject({ finished: true, incorrect: 0 });
  });

  it('shows the wrong character in place of the expected one', () => {
    const { model, box, container } = renderSurface();
    typeText(box, 'ix');
    expect(model.session.stateAt(1)).toBe(CellState.Wrong);
    expect(visibleText(container)).toContain('x');
  });

  it('marks a corrected mistake after Backspace', () => {
    const { model, box } = renderSurface();
    typeText(box, 'ix');
    sendInput(box, 'deleteContentBackward');
    expect(model.cursor).toBe(1);
    typeText(box, 'f');
    expect(model.session.stateAt(1)).toBe(CellState.Corrected);
  });

  it('deletes back to the start of the word with Ctrl+Backspace', () => {
    const { model, box } = renderSurface({ text: 'let total = 1' });
    typeText(box, 'let totl');
    sendInput(box, 'deleteWordBackward');
    expect(model.cursor).toBe('let '.length);
    sendInput(box, 'deleteWordBackward');
    expect(model.cursor).toBe(0);
  });

  it('holds the caret with the stop policy and shows the refused key', () => {
    const { model, box, container } = renderSurface({ errorPolicy: 'stop' });
    typeText(box, 'x');
    expect(model.cursor).toBe(0);
    expect(container.querySelector('[data-refused]')?.textContent).toContain('x');
    typeText(box, 'i');
    expect(container.querySelector('[data-refused]')).toBeNull();
  });

  it('redraws only the line that changed', () => {
    const { model, box } = renderSurface({ text: 'ab\ncd\nef' });
    const before = [0, 1, 2].map((line) => model.lineVersion(line));
    typeText(box, 'a');
    expect([0, 1, 2].map((line) => model.lineVersion(line))).toEqual([
      (before[0] ?? 0) + 1,
      before[1],
      before[2],
    ]);
  });
});

describe('keyboards and input methods', () => {
  it('accepts AltGr characters, which Windows reports as Ctrl+Alt', () => {
    const { model, box } = renderSurface({ text: '{}', layout: 'tr-q' });
    const key = { key: '{', code: 'Digit7', ctrlKey: true, altKey: true };
    expect(fireEvent.keyDown(box, key)).toBe(true);
    typeText(box, '{');
    expect(model.session.getSnapshot()).toMatchObject({ cursor: 1, incorrect: 0 });
  });

  it('waits for the end of a dead key and counts no mistake on the way', () => {
    const { model, box } = renderSurface({ text: 'â^' });
    act(() => {
      fireEvent.keyDown(box, { key: 'Dead' });
      fireEvent.compositionStart(box);
      fireEvent.compositionUpdate(box, { data: '^' });
    });
    expect(model.session.getSnapshot()).toMatchObject({ cursor: 0, incorrect: 0 });
    expect(screen.getByText('^', { ignore: '[translate="no"] *' })).toBeDefined();
    act(() => void fireEvent.compositionEnd(box, { data: 'â' }));
    expect(model.session.getSnapshot()).toMatchObject({ cursor: 1, incorrect: 0 });
  });

  it('takes letters at once from phone keyboards that compose whole words', () => {
    const { model, box } = renderSurface({ text: 'for' });
    act(() => {
      fireEvent.keyDown(box, { key: 'Unidentified' });
      fireEvent.compositionStart(box);
      fireEvent.compositionUpdate(box, { data: 'f' });
      fireEvent.compositionUpdate(box, { data: 'fo' });
    });
    expect(model.cursor).toBe(2);
    act(() => {
      fireEvent.compositionUpdate(box, { data: 'for' });
      fireEvent.compositionEnd(box, { data: 'for' });
    });
    expect(model.session.getSnapshot()).toMatchObject({ finished: true, incorrect: 0 });
  });

  it('works when the browser only sends `input`', () => {
    const { model, box } = renderSurface();
    act(() => void fireEvent.input(box, { target: { value: ' i' } }));
    expect(model.cursor).toBe(1);
    act(() => void fireEvent.input(box, { target: { value: '' } }));
    expect(model.cursor).toBe(0);
  });

  it.each(['insertFromPaste', 'insertFromDrop'])('refuses %s with an explanation', (type) => {
    const { model, box, onNotice } = renderSurface();
    expect(sendInput(box, type, 'if a:')).toBe(false);
    expect(model.cursor).toBe(0);
    expect(onNotice).toHaveBeenLastCalledWith('paste');
  });

  it('leaves Tab and Escape to the browser', () => {
    const { model, box } = renderSurface();
    typeText(box, 'if');
    expect(fireEvent.keyDown(box, { key: 'Tab', code: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(box, { key: 'Escape', code: 'Escape' })).toBe(true);
    expect(model.cursor).toBe(2);
  });

  it('has shortcuts for a hint and a restart that do not type anything', () => {
    const { model, box, onHint, onRestart } = renderSurface({ stage: 'recall' });
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true });
    expect(onHint).toHaveBeenCalledOnce();
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true, shiftKey: true });
    expect(onRestart).toHaveBeenCalledOnce();
    expect(model.cursor).toBe(0);
  });
});

describe('hidden text', () => {
  it('never puts recall text on the page, visible or not', () => {
    const { container, box } = renderSurface({ text: 'total = 1', stage: 'recall' });
    expect(container.innerHTML).not.toContain('total');
    typeText(box, 'x');
    expect(container.innerHTML).not.toMatch(/otal/);
    // Not even the one letter that the mistake stands on.
    expect(visibleText(container)).not.toContain('t');
    expect(screen.getByText(/Type it from memory/)).toBeDefined();
  });

  it('shows a hidden word after a hint and counts the hint', () => {
    const { model, container, box } = renderSurface({ text: 'total = 1', stage: 'recall' });
    act(() => void fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true }));
    expect(visibleText(container)).toContain('otal');
    expect(model.session.getSnapshot().hintsUsed).toBe(1);
  });

  it('says "blank" for the gaps', () => {
    const { model, container } = renderSurface({ text: 'alpha beta gamma delta', stage: 'fade' });
    const list = container.querySelector('ol')?.textContent ?? '';
    expect(list).toContain('blank');
    const spoken = model.spokenLine(0).split(' ');
    expect(spoken.filter((word) => /^(alpha|beta|gamma|delta)$/.test(word)).length).toBeLessThan(4);
  });
});

describe('screen readers and focus', () => {
  it('offers the text as real text', () => {
    renderSurface();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'if a:',
      'b = 1',
    ]);
  });

  it('announces a new line, not every key', () => {
    const { box } = renderSurface();
    const status = screen.getByRole('status');
    typeText(box, 'if a:');
    expect(status.textContent).toBe('');
    typeText(box, '\n');
    expect(status.textContent).toBe('Line 2 of 2: b = 1');
  });

  it('shows how to continue after the focus is lost', () => {
    const { box } = renderSurface();
    act(() => box.focus());
    typeText(box, 'i');
    expect(screen.queryByRole('button')).toBeNull();
    act(() => box.blur());
    fireEvent.click(screen.getByRole('button', { name: 'Paused. Continue typing' }));
    expect(document.activeElement).toBe(box);
  });
});
