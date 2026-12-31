'use client';

import type { LayoutId } from '@thw/typing-engine';
import { LAYOUTS } from '@thw/typing-engine';
import Link from 'next/link';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { updatePreferences, usePreferences } from '../client/preferences.ts';
import buttons from '../components/button.module.css';
import { formatAccuracy, formatNumber } from '../shared/format.ts';
import { Keyboard } from '../typing/keyboard.tsx';
import { TypingModel, type ExerciseData } from '../typing/model.ts';
import { PressedKeys } from '../typing/pressed-keys.ts';
import {
  TypingSurface,
  type SurfaceNotice,
  type TypingSurfaceHandle,
} from '../typing/typing-surface.tsx';
import styles from './home.module.css';
import { HOME_LESSON } from './line.ts';

/** The product itself, with one line. Same engine, nothing saved. */
export function Hero({ exercise }: { exercise: ExerciseData }) {
  const { layout, errorPolicy } = usePreferences();
  const [run, setRun] = useState(0);
  return (
    <HeroRun
      key={[errorPolicy, run].join()}
      exercise={exercise}
      layout={layout}
      isFirst={run === 0}
      errorPolicy={errorPolicy}
      onRestart={() => setRun((count) => count + 1)}
    />
  );
}

interface HeroRunProps {
  exercise: ExerciseData;
  layout: LayoutId;
  errorPolicy: 'stop' | 'advance';
  isFirst: boolean;
  onRestart(): void;
}

function HeroRun({ exercise, layout, errorPolicy, onRestart }: HeroRunProps) {
  const [model] = useState(
    () => new TypingModel({ exercise, stage: 'shadow', errorPolicy, seed: 1 }),
  );
  const [pressed] = useState(() => new PressedKeys());
  const [notice, setNotice] = useState<SurfaceNotice>(null);
  const surface = useRef<TypingSurfaceHandle>(null);
  const { getSnapshot } = model.session;
  const read = useCallback(
    () => describe(getSnapshot(), notice),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable for one run
    [notice],
  );
  const status = useSyncExternalStore(model.subscribe, read, read);
  const finished = useSyncExternalStore(
    model.subscribe,
    () => getSnapshot().finished,
    () => false,
  );

  return (
    <>
      <TypingSurface
        ref={surface}
        model={model}
        layout={layout}
        size="hero"
        label={`Type this line: ${exercise.text}`}
        pressed={pressed}
        autoFocus
        onNotice={setNotice}
        onRestart={onRestart}
      />
      <div className={styles.under}>
        <p role="status" className={styles.status}>
          {status}
        </p>
        <div className={styles.actions}>
          {finished && (
            <button type="button" className={buttons.secondary} onClick={onRestart}>
              Type it again
            </button>
          )}
          <Link href={`/learn/${HOME_LESSON.slug}`} className={buttons.primary}>
            Type the whole solution
          </Link>
        </div>
      </div>
      <div className={styles.keyboard}>
        <Keyboard model={model} layout={layout} pressed={pressed} />
      </div>
      <p className={styles.layoutChoice}>
        <label htmlFor="home-layout">My keyboard layout is</label>{' '}
        <select
          id="home-layout"
          value={layout}
          onChange={(event) => updatePreferences({ layout: event.target.value as LayoutId })}
        >
          {Object.values(LAYOUTS).map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </p>
    </>
  );
}

function describe(
  snapshot: ReturnType<TypingModel['session']['getSnapshot']>,
  notice: SurfaceNotice,
): string {
  if (snapshot.finished) {
    return `${formatNumber(snapshot.wpm)} words per minute, ${formatAccuracy(snapshot.accuracy)} accuracy. You just typed the key idea of ${HOME_LESSON.title}.`;
  }
  if (notice === 'paste') return 'Pasting is off here, because typing is the practice.';
  if (snapshot.openMistakes > 0) return 'Press Backspace and fix the marked character.';
  return `This line is the key idea of ${HOME_LESSON.title}, a well-known coding problem.`;
}
