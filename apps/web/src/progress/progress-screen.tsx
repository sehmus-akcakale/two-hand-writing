'use client';

import type { ExerciseProgress, Stats } from '@thw/contracts';
import { PASS_ACCURACY, STAGES } from '@thw/typing-engine';
import Link from 'next/link';
import { useState } from 'react';
import { useMe, useProgress, useStats } from '../client/account.ts';
import { useNow } from '../client/now.ts';
import { usePreferences } from '../client/preferences.ts';
import buttons from '../components/button.module.css';
import { exerciseHref, isDue } from '../learn/lesson-status.ts';
import { formatAccuracy, formatDue, formatNumber } from '../shared/format.ts';
import { STAGE_LABELS } from '../shared/stages.ts';
import { summarizeKeys } from '../typing/key-stats.ts';
import { DayChart } from './day-chart.tsx';
import { HandsFigure } from './hands-figure.tsx';
import { KeyMap } from './key-map.tsx';
import styles from './progress.module.css';

export type Titles = Readonly<
  Record<string, { title: string; exercises: Readonly<Record<string, string>> } | undefined>
>;

export function ProgressScreen({ titles }: { titles: Titles }) {
  const me = useMe();
  const progress = useProgress();
  const stats = useStats();
  const now = useNow();

  if (progress.state === 'failed' || stats.state === 'failed') {
    return (
      <div className={styles.intro}>
        <h1>Progress</h1>
        <p>
          Your progress could not be loaded. It is not lost. Check your connection and try again.
        </p>
        <button type="button" className={buttons.primary} onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (progress.state === 'loading' || stats.state === 'loading' || now === null) {
    return (
      <div className={styles.intro} data-loading="">
        <h1>Progress</h1>
        <p role="status">Loading your progress.</p>
      </div>
    );
  }
  if (stats.value.totals.attempts === 0) return <Newcomer />;

  const isGuest = me.state === 'ready' && me.value.status === 'guest';
  return (
    <>
      <div className={styles.intro}>
        <h1>Progress</h1>
        {isGuest && (
          <p>
            You practise as a guest, so this page belongs to this browser only.{' '}
            <Link href="/account" prefetch={false}>
              Create an account
            </Link>{' '}
            to keep it.
          </p>
        )}
      </div>
      <Totals totals={stats.value.totals} />
      <Reviews items={progress.value.items} titles={titles} now={now} />
      <Charts days={stats.value.days} />
      <Keys keys={stats.value.keys} />
      <Exercises items={progress.value.items} titles={titles} now={now} />
    </>
  );
}

function Newcomer() {
  return (
    <div className={styles.intro}>
      <h1>Nothing to show yet</h1>
      <p>
        Finish one exercise and this page starts to fill: your speed and accuracy, the keys that
        slow you down, how your left and right hand compare, and what to review next.
      </p>
      <p>You don’t need an account to begin.</p>
      <p className={styles.start}>
        <Link href="/learn/home-row" className={buttons.primary} prefetch={false}>
          Start with the home row
        </Link>
        <Link href="/learn/two-sum" className={buttons.secondary} prefetch={false}>
          Start with a coding problem
        </Link>
      </p>
    </div>
  );
}

function Totals({ totals }: { totals: Stats['totals'] }) {
  const figures = [
    { label: totals.streakDays === 1 ? 'day in a row' : 'days in a row', value: totals.streakDays },
    {
      label: totals.attempts === 1 ? 'exercise finished' : 'exercises finished',
      value: totals.attempts,
    },
    { label: 'characters typed', value: totals.characters },
    { label: 'minutes of typing', value: Math.round(totals.minutes) },
  ];
  return (
    <ul className={styles.totals} aria-label="Totals">
      {figures.map(({ label, value }) => (
        <li key={label}>
          <b>{formatNumber(value)}</b> {label}
        </li>
      ))}
    </ul>
  );
}

interface ItemsProps {
  items: readonly ExerciseProgress[];
  titles: Titles;
  now: number;
}

/** A removed lesson has no title any more, and nothing to link to. */
function nameOf(
  item: ExerciseProgress,
  titles: Titles,
): { lesson: string; exercise: string } | null {
  const lesson = titles[item.lesson];
  return lesson
    ? { lesson: lesson.title, exercise: lesson.exercises[item.exercise] ?? item.exercise }
    : null;
}

const DUE_SHOWN = 8;
const UPCOMING_SHOWN = 4;

function Reviews({ items, titles, now }: ItemsProps) {
  const planned = items
    .filter((item) => item.reviewDueAt !== null && nameOf(item, titles))
    .sort((a, b) => Date.parse(a.reviewDueAt ?? '') - Date.parse(b.reviewDueAt ?? ''));
  const due = planned.filter((item) => isDue(item, now));
  const upcoming = planned.filter((item) => !isDue(item, now));
  const [showAll, setShowAll] = useState(false);
  const shown = showAll
    ? due
    : due.length > 0
      ? due.slice(0, DUE_SHOWN)
      : upcoming.slice(0, UPCOMING_SHOWN);
  const today = new Date(now);

  return (
    <section className={styles.section}>
      <h2>{due.length === 0 ? 'No reviews today' : `To review today: ${due.length}`}</h2>
      {due.length === 0 && (
        <p>
          {upcoming.length > 0
            ? 'You are up to date. The next ones are below.'
            : 'Pass an exercise and it comes back here after a day.'}
        </p>
      )}
      <ul className={styles.reviews}>
        {shown.map((item) => {
          const name = nameOf(item, titles);
          const waiting = isDue(item, now);
          return (
            <li key={`${item.lesson}/${item.exercise}`} data-due={waiting || undefined}>
              <Link href={exerciseHref(item)} prefetch={false}>
                {name?.lesson}
              </Link>
              <span>
                {name?.exercise}, {STAGE_LABELS[item.nextStage].toLowerCase()}
              </span>
              <span>{waiting ? 'now' : formatDue(item.reviewDueAt ?? '', today)}</span>
            </li>
          );
        })}
      </ul>
      {due.length > shown.length && (
        <p>
          <button type="button" className={buttons.secondary} onClick={() => setShowAll(true)}>
            Show all {due.length}
          </button>
        </p>
      )}
    </section>
  );
}

function Charts({ days }: { days: Stats['days'] }) {
  return (
    <section className={styles.section}>
      <h2>Day by day</h2>
      <p>Averages of each day you practised.</p>
      <div className={styles.charts}>
        <DayChart
          title="Speed"
          unit="words per minute"
          points={days.map(({ date, wpm }) => ({ date, value: wpm }))}
          format={(value) => formatNumber(value)}
          from={0}
        />
        <DayChart
          title="Accuracy"
          unit="percent"
          points={days.map(({ date, accuracy }) => ({ date, value: accuracy }))}
          format={(value) => formatAccuracy(value)}
          to={100}
          target={{ value: PASS_ACCURACY, label: `Needed to pass: ${PASS_ACCURACY}%` }}
        />
      </div>
    </section>
  );
}

function Keys({ keys }: { keys: Stats['keys'] }) {
  const { layout } = usePreferences();
  const summary = summarizeKeys(keys, layout);
  return (
    <section className={styles.section}>
      <h2>Your hands and keys</h2>
      <div className={styles.keys}>
        <HandsFigure keys={summary} />
        <KeyMap keys={summary} layout={layout} />
      </div>
    </section>
  );
}

function Exercises({ items, titles, now }: ItemsProps) {
  const rows = [...items].sort((a, b) => Date.parse(b.lastAttemptAt) - Date.parse(a.lastAttemptAt));
  const today = new Date(now);
  return (
    <section className={styles.section}>
      <h2>Everything you practised</h2>
      <div
        className={styles.scroll}
        tabIndex={0}
        role="region"
        aria-label="Exercises you practised"
      >
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Lesson</th>
              <th scope="col">Exercise</th>
              <th scope="col">Stage passed</th>
              <th scope="col" className={styles.number}>
                Best speed
              </th>
              <th scope="col" className={styles.number}>
                Best accuracy
              </th>
              <th scope="col" className={styles.number}>
                Runs
              </th>
              <th scope="col">Next review</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => {
              const name = nameOf(item, titles);
              return (
                <tr key={`${item.lesson}/${item.exercise}`}>
                  <th scope="row">
                    {name ? (
                      <Link href={exerciseHref(item)} prefetch={false}>
                        {name.lesson}
                      </Link>
                    ) : (
                      'Removed lesson'
                    )}
                  </th>
                  <td>{name?.exercise ?? item.exercise}</td>
                  <td>
                    {item.stagePassed
                      ? `${STAGE_LABELS[item.stagePassed]} (${STAGES.indexOf(item.stagePassed) + 1} of ${STAGES.length})`
                      : 'None yet'}
                  </td>
                  <td className={styles.number}>{formatNumber(item.bestWpm)} wpm</td>
                  <td className={styles.number}>{formatAccuracy(item.bestAccuracy, true)}</td>
                  <td className={styles.number}>{formatNumber(item.attempts)}</td>
                  <td>{item.reviewDueAt ? formatDue(item.reviewDueAt, today) : 'Not planned'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
