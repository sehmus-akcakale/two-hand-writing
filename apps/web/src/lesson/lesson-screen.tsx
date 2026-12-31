'use client';

import { STAGES, type Stage } from '@thw/typing-engine';
import { useSearchParams } from 'next/navigation';
import { flushSync } from 'react-dom';
import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useProgress } from '../client/account.ts';
import { updatePreferences, usePreferences } from '../client/preferences.ts';
import { CheckIcon } from '../components/icons.tsx';
import { StageContext } from '../kinds/spoiler.tsx';
import { DIFFICULTY_LABELS } from '../shared/format.ts';
import { STAGE_HINTS, STAGE_LABELS } from '../shared/stages.ts';
import styles from './lesson.module.css';
import { PracticeRun } from './practice-run.tsx';
import type { LessonData } from './types.ts';

interface LessonScreenProps {
  lesson: LessonData;
  /** Rendered on the server by the kind's own component. */
  brief: ReactNode;
}

/**
 * After a real click the typing box can take the focus at once. With the arrow
 * keys (`detail` is 0) the focus stays, so the learner can keep choosing.
 */
function releaseFocus(event: MouseEvent<HTMLElement>): void {
  if (event.detail > 0) event.currentTarget.blur();
}

/**
 * A list gets a new order on every visit. The server sends the same page to
 * everyone, so the browser takes its own number once it has taken over.
 */
const VISIT_SEED = Math.floor(Math.random() * 2 ** 31);
const never = () => () => undefined;

/** The exercise and the stage live in the address, so reviews can link to them. */
export function LessonScreen({ lesson, brief }: LessonScreenProps) {
  const params = useSearchParams();
  const preferences = usePreferences();
  const progress = useProgress();
  const [run, setRun] = useState(0);
  const visit = useSyncExternalStore(
    never,
    () => VISIT_SEED,
    () => 0,
  );
  const [briefHidden, setBriefHidden] = useState(false);
  /** On a phone there is room for one of the two. */
  const [view, setView] = useState<'read' | 'type'>('read');
  const practice = useRef<HTMLElement>(null);

  const byId = (id: string | null) => lesson.exercises.find((exercise) => exercise.id === id);
  const exercise =
    byId(params.get('exercise')) ?? byId(preferences.preferredExercise) ?? lesson.exercises[0];
  const stage = STAGES.find((name) => name === params.get('stage')) ?? 'shadow';

  const open = useCallback(
    (next: { exercise?: string; stage?: Stage }) => {
      const query = new URLSearchParams(window.location.search);
      if (exercise) query.set('exercise', next.exercise ?? exercise.id);
      query.set('stage', next.stage ?? stage);
      window.history.replaceState(null, '', `?${query}`);
      setRun((count) => count + 1);
      setView('type');
    },
    [exercise, stage],
  );
  const restart = useCallback(() => setRun((count) => count + 1), []);
  const startTyping = () => {
    // Phones only open their keyboard when the focus moves during the tap.
    flushSync(() => setView('type'));
    practice.current?.querySelector('textarea')?.focus();
  };

  if (!exercise) return null;

  const seed = run + 1 + (exercise.isList && stage !== 'shadow' ? visit : 0);
  const saved =
    progress.state === 'ready'
      ? progress.value.items.find(
          (item) => item.lesson === lesson.slug && item.exercise === exercise.id,
        )
      : undefined;
  const passedUpTo = saved?.stagePassed ? STAGES.indexOf(saved.stagePassed) : -1;

  const chooseExercise = (id: string) => {
    if (id === exercise.id) return;
    // Languages repeat across lessons, so remember the choice for the next one.
    if (exercise.format === 'code') updatePreferences({ preferredExercise: id });
    open({ exercise: id, stage: 'shadow' });
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    const { exercises } = lesson;
    const index = (exercises.indexOf(exercise) + step + exercises.length) % exercises.length;
    const target = exercises[index];
    if (!target) return;
    event.preventDefault();
    chooseExercise(target.id);
    document.getElementById(`tab-${target.id}`)?.focus();
  };

  return (
    <StageContext value={stage}>
      <div
        className={styles.screen}
        data-workspace=""
        data-brief={briefHidden ? 'hidden' : 'shown'}
        data-view={view}
      >
        <div className={styles.bar}>
          <div className={styles.heading}>
            <h1>{lesson.title}</h1>
            <span className={styles.difficulty}>{DIFFICULTY_LABELS[lesson.difficulty]}</span>
          </div>

          <div className={styles.views} role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'read'} onClick={() => setView('read')}>
              Read
            </button>
            <button type="button" aria-pressed={view === 'type'} onClick={startTyping}>
              Type
            </button>
          </div>

          <div role="tablist" aria-label="Exercise" className={styles.tabs} onKeyDown={onTabKey}>
            {lesson.exercises.map((item) => (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={item === exercise}
                aria-controls="practice"
                tabIndex={item === exercise ? 0 : -1}
                onClick={(event) => {
                  releaseFocus(event);
                  chooseExercise(item.id);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <fieldset className={styles.stages}>
            <legend className="visually-hidden">Stage</legend>
            {STAGES.map((name, index) => (
              <label key={name} title={STAGE_HINTS[name]}>
                <input
                  type="radio"
                  name="stage"
                  value={name}
                  checked={name === stage}
                  onChange={() => open({ stage: name })}
                  onClick={releaseFocus}
                />
                <span>
                  {STAGE_LABELS[name]}
                  <CheckIcon
                    className={styles.check}
                    data-passed={index <= passedUpTo || undefined}
                  />
                  {index <= passedUpTo && <span className="visually-hidden">, passed</span>}
                </span>
              </label>
            ))}
          </fieldset>

          <button
            type="button"
            className={styles.briefToggle}
            aria-expanded={!briefHidden}
            aria-controls="brief"
            onClick={() => setBriefHidden((hidden) => !hidden)}
          >
            {briefHidden ? 'Show explanation' : 'Hide explanation'}
          </button>
        </div>

        <aside id="brief" className={styles.brief} aria-label="Explanation" tabIndex={0}>
          {brief}
          <button type="button" className={styles.readyButton} onClick={startTyping}>
            Start typing
          </button>
        </aside>

        <section
          ref={practice}
          id="practice"
          className={styles.practice}
          role="tabpanel"
          aria-labelledby={`tab-${exercise.id}`}
        >
          <PracticeRun
            // A new key is a new attempt: nothing of the old one can leak into it.
            key={[exercise.id, stage, preferences.errorPolicy, seed].join()}
            lesson={lesson}
            exercise={exercise}
            stage={stage}
            seed={seed}
            onRestart={restart}
            onOpen={open}
          />
        </section>
      </div>
    </StageContext>
  );
}
