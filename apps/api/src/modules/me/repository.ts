import type { ExerciseProgress, Preferences, PreferencesPatch, Stats } from '@thw/contracts';
import { accuracyPercent, round, wordsPerMinute } from '@thw/typing-engine';
import type { Queryable } from '../../platform/database.ts';
import type { KeyTotals } from '../attempts/key-totals.ts';
import { readPreferences } from './preferences.ts';

const MAX_DAYS = 90;

/** Merged inside the database, so two changes at once don't undo each other. */
export async function changePreferences(
  db: Queryable,
  userId: string,
  patch: PreferencesPatch,
): Promise<Preferences> {
  const { rows } = await db.query<{ preferences: unknown }>(
    `update users set preferences = preferences || $2::jsonb where id = $1 returning preferences`,
    [userId, JSON.stringify(patch)],
  );
  return readPreferences(rows[0]?.preferences);
}

export async function deletePerson(db: Queryable, userId: string): Promise<void> {
  // Sessions, attempts, progress and totals go with it (on delete cascade).
  await db.query('delete from users where id = $1', [userId]);
}

type ProgressRow = Omit<ExerciseProgress, 'lastAttemptAt' | 'reviewDueAt'> & {
  lastAttemptAt: Date;
  reviewDueAt: Date | null;
};

export async function readProgress(db: Queryable, userId: string): Promise<ExerciseProgress[]> {
  const { rows } = await db.query<ProgressRow>(
    `select l.slug as lesson, e.key as exercise, p.attempts, p.best_wpm as "bestWpm",
            p.best_accuracy as "bestAccuracy", p.stage_passed as "stagePassed",
            p.next_stage as "nextStage", p.last_attempt_at as "lastAttemptAt",
            p.review_due_at as "reviewDueAt"
     from exercise_progress p
     join exercises e on e.id = p.exercise_id and e.retired_at is null
     join lessons l on l.id = e.lesson_id and l.retired_at is null
     where p.user_id = $1
     order by p.last_attempt_at desc`,
    [userId],
  );
  return rows.map((row) => ({
    ...row,
    lastAttemptAt: row.lastAttemptAt.toISOString(),
    reviewDueAt: row.reviewDueAt?.toISOString() ?? null,
  }));
}

interface DayRow {
  date: string;
  attempts: number;
  characters: number;
  duration_ms: number;
  correct: number;
  incorrect: number;
}

/** Sums over a person's days: one small row per day of practice. */
export async function readStats(
  db: Queryable,
  userId: string,
  layout: Preferences['layout'],
): Promise<Stats> {
  const today = new Date().toISOString().slice(0, 10);
  const [totals, days, keys] = await Promise.all([
    db.query<{ attempts: number; characters: number; duration_ms: number; streak: number }>(
      // In a run of consecutive days, day + row number (newest first) is the
      // same for every day. The newest run counts if it reached yesterday.
      `with activity as (
         select *, day + row_number() over (order by day desc)::integer as run
         from daily_activity where user_id = $1
       ), newest as (
         select day, run from activity order by day desc limit 1
       )
       select coalesce(sum(attempts), 0)::float8 as attempts,
              coalesce(sum(characters), 0)::float8 as characters,
              coalesce(sum(duration_ms), 0)::float8 as duration_ms,
              count(*) filter (
                where run = (select run from newest where day >= $2::date - 1)
              )::integer as streak
       from activity`,
      [userId, today],
    ),
    db.query<DayRow>(
      `select day::text as date, attempts, characters, duration_ms::float8 as duration_ms,
              correct, incorrect
       from daily_activity where user_id = $1 and day > $2::date - $3::integer order by day`,
      [userId, today, MAX_DAYS],
    ),
    db.query<{ keys: KeyTotals }>(
      'select keys from key_totals where user_id = $1 and layout = $2',
      [userId, layout],
    ),
  ]);

  const sum = totals.rows[0];
  return {
    totals: {
      attempts: sum?.attempts ?? 0,
      characters: sum?.characters ?? 0,
      minutes: toMinutes(sum?.duration_ms ?? 0),
      streakDays: sum?.streak ?? 0,
    },
    days: days.rows.map((day) => ({
      date: day.date,
      attempts: day.attempts,
      characters: day.characters,
      minutes: toMinutes(day.duration_ms),
      wpm: round(wordsPerMinute(day.characters, day.duration_ms), 2),
      accuracy: round(accuracyPercent(day.correct, day.incorrect), 2),
    })),
    keys: Object.fromEntries(
      Object.entries(keys.rows[0]?.keys ?? {}).map(([key, [hits, misses, totalMs]]) => [
        key,
        { hits, misses, totalMs },
      ]),
    ),
  };
}

function toMinutes(durationMs: number): number {
  return round(durationMs / 60_000, 2);
}
