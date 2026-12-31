'use client';

import type { LayoutId } from '@thw/typing-engine';
import {
  memo,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, Ref } from 'react';
import { HandTrack } from './hand-track.tsx';
import { attachInput } from './input.ts';
import { Line } from './line.tsx';
import type { TypingModel } from './model.ts';
import type { PressedKeys } from './pressed-keys.ts';
import styles from './surface.module.css';

export type SurfaceNotice = 'paste' | 'no-hint' | null;

export interface TypingSurfaceHandle {
  focus(): void;
}

export interface TypingSurfaceProps {
  model: TypingModel;
  layout: LayoutId;
  /** Accessible name of the typing box, for example "Type Two Sum in Python". */
  label: string;
  pressed: PressedKeys;
  size?: 'normal' | 'hero';
  /** Take the focus on devices with a mouse and a real keyboard. */
  autoFocus?: boolean;
  onNotice(notice: SurfaceNotice): void;
  onHint?: () => void;
  onRestart?: () => void;
  /** Called after each accepted key, for the click sound. */
  onKey?: (wrong: boolean) => void;
  ref?: Ref<TypingSurfaceHandle>;
}

export function TypingSurface({
  model,
  layout,
  label,
  pressed,
  size = 'normal',
  autoFocus = false,
  onNotice,
  onHint,
  onRestart,
  onKey,
  ref,
}: TypingSurfaceProps) {
  const helpId = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const caretBox = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<boolean | null>(null);
  const [composition, setComposition] = useState<string | null>(null);
  const [spoken, setSpoken] = useState('');

  const started = useSyncExternalStore(
    model.subscribe,
    () => model.session.getSnapshot().started,
    () => false,
  );

  useImperativeHandle(ref, () => ({
    focus: () => textarea.current?.focus({ preventScroll: true }),
  }));

  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    return attachInput(element, {
      insert: (text, at) => {
        const missesBefore = model.session.getSnapshot().incorrect;
        model.insert(text, at);
        onNotice(null);
        onKey?.(model.session.getSnapshot().incorrect > missesBefore);
      },
      backspace: (at) => {
        model.backspace(at);
        onNotice(null);
      },
      deleteWord: (at) => {
        model.deleteWord(at);
        onNotice(null);
      },
      compose: setComposition,
      refusePaste: () => onNotice('paste'),
    });
  }, [model, onNotice, onKey]);

  useEffect(() => {
    if (!autoFocus) return;
    const hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const nothingFocused =
      document.activeElement === null || document.activeElement === document.body;
    if (hasMouse && nothingFocused) textarea.current?.focus({ preventScroll: true });
  }, [autoFocus, model]);

  // Keep the caret in view, and the text box on top of it: input methods and
  // phone browsers place their windows where the focused element is.
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      frame = 0;
      const box = scroller.current;
      const caret = box?.querySelector<HTMLElement>('[data-caret]');
      if (!box || !caret) return;
      const outer = box.getBoundingClientRect();
      const inner = caret.getBoundingClientRect();
      const top = inner.top - outer.top;
      caretBox.current?.style.setProperty(
        'transform',
        `translate(${inner.left - outer.left + box.scrollLeft}px, ${top + box.scrollTop}px)`,
      );
      if (box.scrollHeight <= box.clientHeight) return;
      // Leave room above for context and below to read ahead.
      if (top < box.clientHeight * 0.2 || top + inner.height > box.clientHeight * 0.6) {
        box.scrollTop += top - box.clientHeight * 0.35;
      }
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(follow);
    };
    schedule();
    const unsubscribe = model.subscribe(schedule);
    window.addEventListener('resize', schedule);
    return () => {
      unsubscribe();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [model]);

  // Say each new line once. Reading every key aloud would be unusable.
  useEffect(() => {
    let line = model.currentLine;
    return model.subscribe(() => {
      if (model.currentLine === line || model.session.getSnapshot().finished) return;
      line = model.currentLine;
      setSpoken(describeLine(model, line));
    });
  }, [model]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    pressed.down(event.code);
    const command = (event.ctrlKey || event.metaKey) && !event.altKey;
    if (command && event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) onRestart?.();
      else onHint?.();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      // The box looks empty to a screen reader, so arrows read the line instead.
      const text = describeLine(model, model.currentLine);
      setSpoken((before) => (before === text ? `${text} ` : text));
    }
  };

  return (
    <div
      className={styles.surface}
      data-size={size}
      data-focused={focused ?? undefined}
      style={{ '--cells': model.script.cells.length }}
      onClick={() => {
        if (!window.getSelection()?.toString()) textarea.current?.focus({ preventScroll: true });
      }}
    >
      <HandTrack model={model} layout={layout} />
      <div ref={scroller} className={styles.scroller} data-format={model.script.format}>
        <div ref={caretBox} className={styles.caretBox}>
          <textarea
            ref={textarea}
            className={styles.input}
            aria-label={label}
            aria-describedby={helpId}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="enter"
            data-gramm="false"
            rows={1}
            onKeyDown={onKeyDown}
            onKeyUp={(event) => pressed.up(event.code)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              pressed.clear();
            }}
          />
          {composition && (
            <span className={styles.composition} aria-hidden="true">
              {composition}
            </span>
          )}
        </div>
        <div
          className={styles.lines}
          data-list={model.exercise.isList || undefined}
          dir={model.exercise.direction}
          translate="no"
          aria-hidden="true"
          style={{ '--digits': String(model.script.lines.length).length }}
        >
          {model.script.lines.map((_, line) => (
            <Line
              key={line}
              model={model}
              line={line}
              layout={layout}
              showNumber={size === 'normal' && model.script.format === 'code'}
            />
          ))}
        </div>
      </div>
      <TargetText model={model} />
      <p id={helpId} className="visually-hidden">
        Press the up arrow key to hear the current line. Tab leaves the typing box.
      </p>
      <p className="visually-hidden" role="status">
        {spoken}
      </p>
      {focused !== true && (
        // On a phone, or when something else has the focus, typing starts here.
        // Until we know, it waits a moment, so it does not flash.
        <button type="button" className={styles.resume} data-early={focused === null || undefined}>
          {started ? 'Paused. Continue typing' : 'Start typing'}
        </button>
      )}
    </div>
  );
}

/** The text for screen readers. Hidden words are read as "blank". */
const TargetText = memo(function TargetText({ model }: { model: TypingModel }) {
  if (model.stage === 'recall') {
    return (
      <p className="visually-hidden">
        The text is hidden. It has {model.script.lines.length} lines. Type it from memory.
      </p>
    );
  }
  return (
    <div className="visually-hidden">
      <p>Text to type:</p>
      <ol>
        {model.script.lines.map((_, line) => (
          <li key={line}>
            {model.exercise.isList && `${model.titleOf(line)}: `}
            <span lang={model.script.format === 'prose' ? model.exercise.language : undefined}>
              {model.spokenLine(line) || 'Empty line'}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
});

function describeLine(model: TypingModel, line: number): string {
  const position = `Line ${line + 1} of ${model.script.lines.length}`;
  const text = model.spokenLine(line);
  const title = model.titleOf(line);
  if (model.exercise.isList && text) return `${position}: ${title}: ${text}`;
  return `${position}: ${text || title || 'Type from memory'}`;
}
