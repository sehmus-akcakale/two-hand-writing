'use client';

import type { Stage } from '@thw/typing-engine';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { practiceWasSaved } from '../client/account.ts';
import { getPreferences, usePreferences } from '../client/preferences.ts';
import { playKeySound } from '../client/sound.ts';
import { Inline } from '../components/inline.tsx';
import { PreferencesPopover } from '../components/preferences-popover.tsx';
import { Attempt, type SaveOutcome } from '../typing/attempt.ts';
import { Keyboard } from '../typing/keyboard.tsx';
import { TypingModel, type ExerciseData } from '../typing/model.ts';
import { PressedKeys } from '../typing/pressed-keys.ts';
import {
  TypingSurface,
  type SurfaceNotice,
  type TypingSurfaceHandle,
} from '../typing/typing-surface.tsx';
import { LiveStats } from './live-stats.tsx';
import styles from './practice.module.css';
import { ResultPanel } from './result-panel.tsx';
import type { LessonData } from './types.ts';

interface PracticeRunProps {
  lesson: LessonData;
  exercise: ExerciseData;
  stage: Stage;
  seed: number;
  onRestart(): void;
  onOpen(next: { exercise?: string; stage?: Stage }): void;
}

/** One attempt from the first key to the result. */
export function PracticeRun({
  lesson,
  exercise,
  stage,
  seed,
  onRestart,
  onOpen,
}: PracticeRunProps) {
  const { layout, showKeyboard, errorPolicy } = usePreferences();
  const [model] = useState(() => new TypingModel({ exercise, stage, errorPolicy, seed }));
  const [pressed] = useState(() => new PressedKeys());
  const [notice, setNotice] = useState<SurfaceNotice>(null);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const attempt = useRef<Attempt>(null);
  const saving = useRef<Promise<SaveOutcome>>(undefined);
  const surface = useRef<TypingSurfaceHandle>(null);
  const finished = useSyncExternalStore(
    model.subscribe,
    () => model.session.getSnapshot().finished,
    () => false,
  );

  const onKey = useCallback(
    (wrong: boolean) => {
      const preferences = getPreferences();
      if (preferences.sound) playKeySound(wrong);
      attempt.current ??= new Attempt({
        lesson: lesson.slug,
        exercise: exercise.id,
        revision: exercise.revision,
        stage,
        layout: preferences.layout,
        errorPolicy: preferences.errorPolicy,
      });
      attempt.current.start();
    },
    [lesson.slug, exercise, stage],
  );

  useEffect(() => {
    if (!finished) return;
    let isCurrent = true;
    // Kept, so running this effect twice does not send the result twice.
    saving.current ??= attempt.current?.finish(model.session.result()).then((saved) => {
      if (saved.saved) {
        practiceWasSaved({ lesson: lesson.slug, exercise: exercise.id, stage }, saved.result);
      }
      return saved;
    });
    void saving.current?.then((saved) => {
      if (isCurrent) setOutcome(saved);
    });
    return () => {
      isCurrent = false;
    };
  }, [finished, model, lesson.slug, exercise.id, stage]);

  const showHint = useCallback(() => {
    setNotice(model.hint() ? null : 'no-hint');
    surface.current?.focus();
  }, [model]);

  if (finished) {
    return (
      <ResultPanel
        model={model}
        lesson={lesson}
        exercise={exercise}
        stage={stage}
        layout={layout}
        outcome={outcome}
        onRestart={onRestart}
        onOpen={onOpen}
      />
    );
  }

  return (
    <div className={styles.run} data-keyboard={showKeyboard ? 'shown' : 'hidden'}>
      <div className={styles.tools}>
        <LiveStats model={model} />
        <div className={styles.actions}>
          {stage !== 'shadow' && (
            <button type="button" aria-keyshortcuts="Control+Enter" onClick={showHint}>
              Show word
            </button>
          )}
          <button type="button" aria-keyshortcuts="Control+Shift+Enter" onClick={onRestart}>
            Start again
          </button>
          <PreferencesPopover />
        </div>
      </div>

      <div className={styles.sheet}>
        <TypingSurface
          ref={surface}
          model={model}
          layout={layout}
          label={`Type ${lesson.title}, ${exercise.label}`}
          pressed={pressed}
          autoFocus
          onNotice={setNotice}
          onHint={showHint}
          onRestart={onRestart}
          onKey={onKey}
        />
        <Message model={model} notice={notice} />
      </div>

      <div className={styles.below}>
        <SegmentNote model={model} />
        <Shortcuts stage={stage} />
      </div>
      <p className={styles.touchNote}>
        Practising with ten fingers needs a physical keyboard. Reading and typing work here too.
      </p>
      {showKeyboard && (
        <div className={styles.keyboard}>
          <Keyboard model={model} layout={layout} pressed={pressed} />
        </div>
      )}
    </div>
  );
}

/** Lies over the lower edge of the text, where the learner is looking. */
function Message({ model, notice }: { model: TypingModel; notice: SurfaceNotice }) {
  const read = useCallback(() => explain(model, notice), [model, notice]);
  const message = useSyncExternalStore(model.subscribe, read, () => null);
  return (
    <p role="status" className={styles.message}>
      {message}
    </p>
  );
}

function explain(model: TypingModel, notice: SurfaceNotice): string | null {
  if (notice === 'paste') return 'Pasting is off here, because typing is the practice.';
  if (notice === 'no-hint') return 'The next word is not hidden.';
  const { blocked, openMistakes } = model.session.getSnapshot();
  if (!blocked) return null;
  if (openMistakes > 0) return 'Go back and fix the marked character to continue.';
  const next = model.getNextChar();
  if (next === '\n') return 'This line is complete. Press Enter.';
  if (model.getRefusedKey() === '\n') return 'This line is not complete yet.';
  if (next === null) return 'That is not the next character. Try again.';
  return next === ' ' ? 'Press Space to continue.' : `Press ${next} to continue.`;
}

/**
 * Why these lines are there. The notes name the very words that Gaps hides, so
 * their code is blank there. In recall only the title stays, as a cue. A list
 * has its titles beside the lines already.
 */
function SegmentNote({ model }: { model: TypingModel }) {
  const index = useSyncExternalStore(model.subscribe, model.getSegment, model.getSegment);
  const segment = model.exercise.segments[index];
  return (
    <div className={styles.note}>
      {segment && (
        <p>
          {!model.exercise.isList && <strong>{segment.title}</strong>}
          {model.stage !== 'recall' && (
            <span>
              <Inline text={segment.note} hideCode={model.stage === 'fade'} />
            </span>
          )}
        </p>
      )}
    </div>
  );
}

function Shortcuts({ stage }: { stage: Stage }) {
  return (
    <ul className={styles.shortcuts}>
      {stage !== 'shadow' && (
        <li>
          Show word <kbd>Ctrl</kbd> <kbd>Enter</kbd>
        </li>
      )}
      <li>
        Start again <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Enter</kbd>
      </li>
    </ul>
  );
}
