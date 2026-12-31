'use client';

import type { LessonSummary } from '@thw/contracts';
import { STAGES } from '@thw/typing-engine';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useMemo, useState } from 'react';
import { useProgress } from '../client/account.ts';
import { useNow } from '../client/now.ts';
import buttons from '../components/button.module.css';
import { DIFFICULTY_LABELS, formatTopic } from '../shared/format.ts';
import { STAGE_LABELS } from '../shared/stages.ts';
import { matchesFilter, readFilter, writeFilter, type LessonFilter } from './filter.ts';
import type { PackWithLessons } from './group.ts';
import styles from './learn.module.css';
import { exerciseHref, statusOf, type LessonStatus } from './lesson-status.ts';

const NO_QUERY = new URLSearchParams();

/**
 * Runs before the first paint. A page opened with a filter would show all lessons
 * for a moment and then jump; global.css hides them while this attribute is set.
 * React escapes the text, so it must do without quotes, "<", ">" and "&".
 */
const HIDE_UNTIL_FILTERED =
  'document.documentElement.toggleAttribute(`data-filtering`, !!location.search)';

export function LessonBrowser({ groups }: { groups: readonly PackWithLessons[] }) {
  // The address is the only place that holds the filter: it survives a reload,
  // the back button and a copied link. The edge makes one page for all filters,
  // so the first render has none; `now` is null until then.
  const params = useSearchParams();
  const now = useNow();
  const filter = readFilter(now === null ? NO_QUERY : params);
  // While typing, the box is ahead of the address by one render. Without its
  // own state the caret would jump.
  const [typed, setTyped] = useState<string | null>(null);
  const search = typed ?? filter.q;
  const progress = useProgress();

  useLayoutEffect(() => {
    if (now !== null) document.documentElement.removeAttribute('data-filtering');
  }, [now]);

  const all = useMemo(() => groups.flatMap((group) => group.lessons), [groups]);
  const topics = useMemo(
    () => [...new Set(all.flatMap((lesson) => lesson.tags))].sort((a, b) => a.localeCompare(b)),
    [all],
  );
  const difficulties = (['easy', 'medium', 'hard'] as const).filter((level) =>
    all.some((lesson) => lesson.difficulty === level),
  );

  const change = (patch: Partial<LessonFilter>) => {
    const query = writeFilter({ ...filter, ...patch });
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  };
  const clear = () => {
    setTyped('');
    change({ q: '', difficulty: '', topic: '' });
  };

  const shown = groups
    .map((group) => ({
      ...group,
      // The number is the place in the course, also when others are hidden.
      lessons: group.lessons
        .map((lesson, index) => ({ lesson, position: index + 1 }))
        .filter(({ lesson }) => matchesFilter(lesson, filter)),
    }))
    .filter((group) => group.lessons.length > 0);
  const count = shown.reduce((sum, group) => sum + group.lessons.length, 0);
  const isFiltered = count < all.length;

  return (
    <>
      {now === null && <script>{HIDE_UNTIL_FILTERED}</script>}
      <div className={styles.top}>
        <h1>Lessons</h1>
        <form className={styles.filters} role="search" onSubmit={(event) => event.preventDefault()}>
          <label className={styles.search}>
            <span>Search</span>
            <input
              type="search"
              value={search}
              maxLength={60}
              autoComplete="off"
              onChange={(event) => {
                setTyped(event.target.value);
                change({ q: event.target.value.trim() });
              }}
            />
          </label>
          <label>
            <span>Difficulty</span>
            <select
              value={filter.difficulty}
              onChange={(event) => change({ difficulty: event.target.value })}
            >
              <option value="">Any</option>
              {difficulties.map((level) => (
                <option key={level} value={level}>
                  {DIFFICULTY_LABELS[level]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Topic</span>
            <select
              value={filter.topic}
              onChange={(event) => change({ topic: event.target.value })}
            >
              <option value="">Any</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {formatTopic(topic)}
                </option>
              ))}
            </select>
          </label>
        </form>
        <p role="status" className={styles.count}>
          {isFiltered ? `${count} of ${all.length} lessons` : `${all.length} lessons`}
          {isFiltered && count > 0 && (
            <button type="button" onClick={clear}>
              Show all
            </button>
          )}
        </p>
      </div>

      {count === 0 && (
        <div className={styles.none}>
          <h2>No lesson matches</h2>
          <p>Try a shorter word, or look for a topic such as “array”, “tree” or “numbers”.</p>
          <button type="button" className={buttons.primary} onClick={clear}>
            Show all lessons
          </button>
        </div>
      )}

      {shown.map(({ pack, lessons }) => (
        <section
          key={pack.id}
          id={pack.id}
          className={styles.pack}
          aria-labelledby={`${pack.id}-title`}
        >
          <div className={styles.packHead}>
            <h2 id={`${pack.id}-title`}>{pack.title}</h2>
            <p>{pack.description}</p>
          </div>
          <ol className={styles.lessons}>
            {lessons.map(({ lesson, position }) => (
              <LessonRow
                key={lesson.slug}
                lesson={lesson}
                position={position}
                status={
                  progress.state === 'ready' && now !== null
                    ? statusOf(lesson.slug, progress.value.items, now)
                    : null
                }
              />
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

interface LessonRowProps {
  lesson: LessonSummary;
  position: number;
  status: LessonStatus | null;
}

function LessonRow({ lesson, position, status }: LessonRowProps) {
  return (
    <li className={styles.lesson} value={position}>
      <span className={styles.position} aria-hidden="true">
        {position}
      </span>
      <div className={styles.what}>
        <h3>
          <Link
            href={status ? exerciseHref(status.next) : `/learn/${lesson.slug}`}
            // A page per visible row would be a lot of requests for one visit.
            prefetch={false}
          >
            {lesson.title}
          </Link>
        </h3>
        <p>{lesson.summary}</p>
      </div>
      <p className={styles.exercises}>
        {lesson.exercises.map((exercise) => exercise.label).join(', ')}
      </p>
      <p className={styles.difficulty}>{DIFFICULTY_LABELS[lesson.difficulty]}</p>
      <StatusMark status={status} />
    </li>
  );
}

/** Its space is reserved, so the list does not move when the numbers arrive. */
function StatusMark({ status }: { status: LessonStatus | null }) {
  const passed = status?.stagePassed ? STAGES.indexOf(status.stagePassed) : -1;
  return (
    <div className={styles.status} data-due={status?.isDue || undefined}>
      {status && (
        <>
          <span className={styles.steps} aria-hidden="true">
            {STAGES.map((stage, index) => (
              <span key={stage} data-passed={index <= passed || undefined} />
            ))}
          </span>
          <span>
            {status.isDue
              ? 'Review today'
              : status.stagePassed
                ? `${STAGE_LABELS[status.stagePassed]} passed`
                : 'Started'}
          </span>
        </>
      )}
    </div>
  );
}
