import type { AttemptResult, FinishAttempt } from '@thw/contracts';
import {
  accuracyPercent,
  isPass,
  round,
  scheduleReview,
  STAGES,
  suggestStage,
  wordsPerMinute,
} from '@thw/typing-engine';
import type { Stage } from '@thw/typing-engine';
import type { Database, Queryable } from '../../platform/database.ts';
import { AppError } from '../../platform/errors.ts';
import { mergeKeyTotals } from './key-totals.ts';
import type { KeyTotals } from './key-totals.ts';
import type { Ticket } from './ticket.ts';

export interface PublishedExercise {
  exerciseId: number;
  /** Null when this text was never published. */
  revisionId: number | null;
  length: number | null;
  kind: string;
}

/** Null when the lesson has no such exercise, or it is retired. */
export async function findExercise(
  db: Queryable,
  lesson: string,
  exercise: string,
  revision: string,
): Promise<PublishedExercise | null> {
  const { rows } = await db.query<PublishedExercise>(
    `select e.id as "exerciseId", r.id as "revisionId", r.length, l.kind
     from lessons l
     join exercises e on e.lesson_id = l.id and e.key = $2 and e.retired_at is null
     left join exercise_revisions r on r.exercise_id = e.id and r.revision = $3
     where l.slug = $1 and l.retired_at is null`,
    [lesson, exercise, revision],
  );
  return rows[0] ?? null;
}

interface ProgressRow {
  revision_id: number;
  best_wpm: number;
  best_accuracy: number;
  stage_passed: Stage | null;
  review_streak: number;
  review_due_at: Date | null;
}

/** What is stored per attempt. Rounded so that `real` gives back the same number. */
interface Score {
  wpm: number;
  accuracy: number;
  consistency: number;
  passed: boolean;
}

/**
 * Stores a finished attempt and everything that follows from it, once.
 *
 * Lock order: the person's row, the attempt, then the person's totals. The
 * first lock makes attempts by one person wait for each other, so everything
 * read after it is current. It must be a statement of its own: a join would
 * read the other tables as they were before the wait.
 */
export async function recordAttempt(
  db: Database,
  ticket: Ticket,
  finished: FinishAttempt,
  now: Date,
): Promise<{ result: AttemptResult; repeated: boolean }> {
  const outcome = {
    stage: ticket.stage,
    accuracy: accuracyPercent(finished.correct, finished.incorrect),
    hintsUsed: finished.hintsUsed,
    characters: ticket.length,
  };
  const score: Score = {
    wpm: round(wordsPerMinute(ticket.length, finished.durationMs), 2),
    accuracy: round(outcome.accuracy, 2),
    consistency: round(finished.consistency, 2),
    passed: isPass(outcome),
  };

  return db.transaction(async (client) => {
    const today = now.toISOString().slice(0, 10);
    const user = await client.query<{ active_today: boolean }>(
      `select last_active_on >= $2::date as active_today from users
       where id = $1 for no key update`,
      [ticket.userId, today],
    );
    // Deleted in another tab a moment ago.
    if (!user.rows[0]) throw new AppError(401, 'session_required', 'Your session has ended.');

    if (!(await insertAttempt(client, ticket, finished, score, now))) {
      return { result: await storedResult(client, ticket), repeated: true };
    }

    const { rows } = await client.query<ProgressRow>(
      `select revision_id, best_wpm, best_accuracy, stage_passed, review_streak, review_due_at
       from exercise_progress where user_id = $1 and exercise_id = $2`,
      [ticket.userId, ticket.exerciseId],
    );
    const previous = rows[0];
    // Bests belong to one text, so they restart when the text has changed.
    const best = previous?.revision_id === ticket.revisionId ? previous : undefined;
    const review = scheduleReview(
      { streak: previous?.review_streak ?? 0, dueAt: previous?.review_due_at ?? null },
      outcome,
      now,
    );
    const progress = {
      bestWpm: Math.max(score.wpm, best?.best_wpm ?? 0),
      bestAccuracy: Math.max(score.accuracy, best?.best_accuracy ?? 0),
      stagePassed: higherStage(previous?.stage_passed ?? null, score.passed ? ticket.stage : null),
      nextStage: suggestStage(outcome),
    };

    await client.query(
      `insert into exercise_progress
         (user_id, exercise_id, revision_id, attempts, best_wpm, best_accuracy, stage_passed,
          next_stage, review_streak, review_due_at, last_attempt_at)
       values ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9, $10)
       on conflict (user_id, exercise_id) do update set
         revision_id = excluded.revision_id, attempts = exercise_progress.attempts + 1,
         best_wpm = excluded.best_wpm, best_accuracy = excluded.best_accuracy,
         stage_passed = excluded.stage_passed, next_stage = excluded.next_stage,
         review_streak = excluded.review_streak, review_due_at = excluded.review_due_at,
         last_attempt_at = excluded.last_attempt_at`,
      [
        ticket.userId,
        ticket.exerciseId,
        ticket.revisionId,
        progress.bestWpm,
        progress.bestAccuracy,
        progress.stagePassed,
        progress.nextStage,
        review.streak,
        review.dueAt,
        now,
      ],
    );
    await addKeyTotals(client, ticket, finished);
    await addDailyActivity(client, ticket, finished, today);
    if (!user.rows[0].active_today) {
      await client.query('update users set last_active_on = $2 where id = $1', [
        ticket.userId,
        today,
      ]);
    }

    return {
      repeated: false,
      result: {
        attemptId: ticket.id,
        ...score,
        personalBest: best === undefined || score.wpm > best.best_wpm,
        bestWpm: progress.bestWpm,
        nextStage: progress.nextStage,
        reviewDueAt: review.dueAt?.toISOString() ?? null,
      },
    };
  });
}

async function insertAttempt(
  client: Queryable,
  ticket: Ticket,
  finished: FinishAttempt,
  score: Score,
  now: Date,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `insert into attempts
       (id, user_id, revision_id, stage, layout, error_policy, passed, hints_used, duration_ms,
        correct, incorrect, wpm, accuracy, consistency, finished_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     on conflict (id) do nothing`,
    [
      ticket.id,
      ticket.userId,
      ticket.revisionId,
      ticket.stage,
      ticket.layout,
      ticket.errorPolicy,
      score.passed,
      finished.hintsUsed,
      finished.durationMs,
      finished.correct,
      finished.incorrect,
      score.wpm,
      score.accuracy,
      score.consistency,
      now,
    ],
  );
  return rowCount === 1;
}

/**
 * The answer to a repeated finish, from what was stored the first time. The
 * score is always the same. The best speed, next stage and review date are
 * those of now: they differ from the first answer only if the person finished
 * the same exercise again in between. Then `personalBest` says whether this
 * attempt is still the best one; it also says so when it only equalled the
 * best, which the first answer did not count.
 */
async function storedResult(client: Queryable, ticket: Ticket): Promise<AttemptResult> {
  const { rows } = await client.query<
    Score & { personalBest: boolean; bestWpm: number; nextStage: Stage; reviewDueAt: Date | null }
  >(
    `select a.wpm, a.accuracy, a.consistency, a.passed, p.best_wpm as "bestWpm",
            p.revision_id = a.revision_id and a.wpm >= p.best_wpm as "personalBest",
            p.next_stage as "nextStage", p.review_due_at as "reviewDueAt"
     from attempts a
     join exercise_progress p on p.user_id = a.user_id and p.exercise_id = $2
     where a.id = $1`,
    [ticket.id, ticket.exerciseId],
  );
  const stored = rows[0];
  if (!stored) throw new Error('A stored attempt has no progress row');
  return {
    ...stored,
    attemptId: ticket.id,
    reviewDueAt: stored.reviewDueAt?.toISOString() ?? null,
  };
}

/** Reading and writing back is safe because the person's row is locked. */
async function addKeyTotals(
  client: Queryable,
  ticket: Ticket,
  finished: FinishAttempt,
): Promise<void> {
  const { rows } = await client.query<{ keys: KeyTotals }>(
    'select keys from key_totals where user_id = $1 and layout = $2',
    [ticket.userId, ticket.layout],
  );
  const keys = mergeKeyTotals(rows[0]?.keys ?? {}, finished.keyStats);
  await client.query(
    `insert into key_totals (user_id, layout, keys) values ($1, $2, $3)
     on conflict (user_id, layout) do update set keys = excluded.keys`,
    [ticket.userId, ticket.layout, JSON.stringify(keys)],
  );
}

async function addDailyActivity(
  client: Queryable,
  ticket: Ticket,
  finished: FinishAttempt,
  today: string,
): Promise<void> {
  await client.query(
    `insert into daily_activity as d
       (user_id, day, attempts, characters, duration_ms, correct, incorrect)
     values ($1, $2, 1, $3, $4, $5, $6)
     on conflict (user_id, day) do update set
       attempts = d.attempts + 1,
       characters = d.characters + excluded.characters,
       duration_ms = d.duration_ms + excluded.duration_ms,
       correct = d.correct + excluded.correct,
       incorrect = d.incorrect + excluded.incorrect`,
    [
      ticket.userId,
      today,
      ticket.length,
      finished.durationMs,
      finished.correct,
      finished.incorrect,
    ],
  );
}

function higherStage(a: Stage | null, b: Stage | null): Stage | null {
  const rank = (stage: Stage | null) => (stage ? STAGES.indexOf(stage) : -1);
  return rank(a) >= rank(b) ? a : b;
}
