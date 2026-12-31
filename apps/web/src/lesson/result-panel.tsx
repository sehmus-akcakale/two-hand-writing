'use client';

import {
  CHARS_PER_HINT,
  isPass,
  PASS_ACCURACY,
  suggestStage,
  type LayoutId,
  type Stage,
} from '@thw/typing-engine';
import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';
import {
  formatAccuracy,
  formatDue,
  formatDuration,
  formatNumber,
  keyName,
} from '../shared/format.ts';
import { STAGE_LABELS } from '../shared/stages.ts';
import type { SaveOutcome } from '../typing/attempt.ts';
import {
  mostMissedKeys,
  slowestKeys,
  summarizeHands,
  summarizeKeys,
  type HandSummary,
  type KeySummary,
} from '../typing/key-stats.ts';
import type { ExerciseData, TypingModel } from '../typing/model.ts';
import styles from './result.module.css';
import type { LessonData } from './types.ts';

interface ResultPanelProps {
  model: TypingModel;
  lesson: LessonData;
  exercise: ExerciseData;
  stage: Stage;
  layout: LayoutId;
  /** Null while the result is being saved. */
  outcome: SaveOutcome | null;
  onRestart(): void;
  onOpen(next: { exercise?: string; stage?: Stage }): void;
}

export function ResultPanel({
  model,
  lesson,
  exercise,
  stage,
  layout,
  outcome,
  onRestart,
  onOpen,
}: ResultPanelProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Focus the heading, not a button: the last keys of the text must not press it.
  useEffect(() => heading.current?.focus(), []);

  const { wpm, accuracy, consistency, hintsUsed, durationMs } = model.session.getSnapshot();
  const characters = model.script.typeableCount;
  const attempt = { stage, accuracy, hintsUsed, characters };
  const passed = isPass(attempt);
  const allowedHints = Math.floor(characters / CHARS_PER_HINT);
  const keys = useMemo(
    () => summarizeKeys(model.session.result().keyStats, layout),
    [model, layout],
  );
  const hands = summarizeHands(keys);
  const result = outcome?.saved ? outcome.result : null;

  const nextStage = result?.nextStage ?? suggestStage(attempt);
  const position = lesson.exercises.indexOf(exercise);
  const nextExercise = lesson.exercises[position + 1];
  const canGoOn = passed && nextStage !== stage;

  type Step = { label: string } & ({ go: () => void } | { href: string });
  const again: Step = { label: 'Try again', go: onRestart };
  const steps: Step[] = [];
  if (!passed) steps.push(again);
  const exerciseIsNext =
    lesson.afterPass === 'exercise' || (lesson.afterPass === 'stage-then-exercise' && !canGoOn);
  if (passed && exerciseIsNext && nextExercise) {
    steps.push({
      label: `Next: ${nextExercise.label}`,
      go: () => onOpen({ exercise: nextExercise.id, stage: 'shadow' }),
    });
  }
  const stageStep: Step = {
    label: `Continue with ${STAGE_LABELS[nextStage]}`,
    go: () => onOpen({ stage: nextStage }),
  };
  if (canGoOn && lesson.afterPass !== 'exercise') steps.push(stageStep);
  if (lesson.next) {
    steps.push({ label: `Next lesson: ${lesson.next.title}`, href: `/learn/${lesson.next.slug}` });
  } else {
    steps.push({ label: 'All lessons', href: '/learn' });
  }
  if (canGoOn && lesson.afterPass === 'exercise') steps.push(stageStep);
  if (passed) steps.push(again);

  return (
    <div className={styles.panel}>
      <div className={styles.verdict}>
        <h2 ref={heading} tabIndex={-1}>
          {passed ? `${STAGE_LABELS[stage]} passed` : 'Finished, not passed yet'}
        </h2>
        <p>
          {passed
            ? describePass(stage, canGoOn && steps[0] === stageStep)
            : describeMiss({ accuracy, hintsUsed, allowedHints })}
        </p>
      </div>

      <dl className={styles.figures}>
        <div>
          <dt>Speed</dt>
          <dd>
            {formatNumber(wpm)} <small>words per minute</small>
          </dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{formatAccuracy(accuracy)}</dd>
        </div>
        <div>
          <dt>Consistency</dt>
          <dd>{formatNumber(consistency)}%</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{formatDuration(durationMs)}</dd>
        </div>
      </dl>

      <div className={styles.saved} role="status">
        {outcome === null && <p>Saving your result.</p>}
        {outcome?.saved === false && (
          <p>
            <strong>This result was not saved.</strong> {outcome.reason}
          </p>
        )}
        {result && (
          <p>
            {describeBest(result.personalBest, result.bestWpm)}
            {result.reviewDueAt && ` Next review: ${formatDue(result.reviewDueAt, new Date())}.`}
          </p>
        )}
      </div>

      <div className={styles.actions}>
        {steps.map((step, index) => {
          const className = index === 0 ? styles.primary : styles.secondary;
          return 'href' in step ? (
            <Link key={step.label} href={step.href} className={className} prefetch={false}>
              {step.label}
            </Link>
          ) : (
            <button key={step.label} type="button" className={className} onClick={step.go}>
              {step.label}
            </button>
          );
        })}
      </div>

      <div className={styles.details}>
        <section>
          <h3>Your hands</h3>
          <HandLine name="Left" hand="left" summary={hands.left} />
          <HandLine name="Right" hand="right" summary={hands.right} />
        </section>
        <KeyList
          title="Slowest keys"
          empty="Not enough keys to compare."
          keys={slowestKeys(keys)}
          value={(key) => `${formatNumber(key.averageMs / 1_000, 2)} s`}
        />
        <KeyList
          title="Most missed keys"
          empty="No mistakes in this run."
          keys={mostMissedKeys(keys)}
          value={(key) => (key.misses === 1 ? 'once' : `${key.misses} times`)}
        />
      </div>
    </div>
  );
}

/** `stageIsNext` is false after a drill, where the next exercise comes first. */
function describePass(stage: Stage, stageIsNext: boolean): string {
  if (stage === 'shadow') {
    return stageIsNext
      ? `You typed it accurately. To remember it, continue with ${STAGE_LABELS.fade}: about half the words are hidden there.`
      : 'You typed it accurately. Keep going at this pace.';
  }
  if (stage === 'fade') {
    return `You filled in the gaps.${stageIsNext ? ' Next, type it from memory.' : ''}`;
  }
  return 'You typed it from memory. It comes back for review, a little later each time.';
}

function describeMiss(run: { accuracy: number; hintsUsed: number; allowedHints: number }): string {
  const hints =
    run.allowedHints === 0
      ? 'no hints'
      : `at most ${run.allowedHints} ${run.allowedHints === 1 ? 'hint' : 'hints'}`;
  const used = `${run.hintsUsed} ${run.hintsUsed === 1 ? 'hint' : 'hints'}`;
  return `To pass, reach ${PASS_ACCURACY}% accuracy with ${hints}. You had ${formatAccuracy(run.accuracy)} and used ${used}. Slow down a little and look at the marked keys below.`;
}

function describeBest(isBest: boolean, bestWpm: number): string {
  const best = `${formatNumber(bestWpm)} words per minute`;
  return isBest ? `New personal best: ${best}.` : `Saved. Your best here is ${best}.`;
}

function HandLine({
  name,
  hand,
  summary,
}: {
  name: string;
  hand: 'left' | 'right';
  summary: HandSummary;
}) {
  return (
    <p className={styles.hand} data-hand={hand}>
      <span>{name}</span>
      <b>{summary.accuracy === null ? 'not used' : formatAccuracy(summary.accuracy)}</b>
    </p>
  );
}

interface KeyListProps {
  title: string;
  empty: string;
  keys: readonly KeySummary[];
  value(key: KeySummary): string;
}

function KeyList({ title, empty, keys, value }: KeyListProps) {
  return (
    <section>
      <h3>{title}</h3>
      {keys.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ul className={styles.keys}>
          {keys.map((key) => (
            <li key={key.key}>
              <kbd data-hand={key.hand ?? undefined}>{keyName(key.key)}</kbd>
              <span>{value(key)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
