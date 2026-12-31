import type {
  AttemptResult,
  ExerciseProgress,
  Login,
  Me,
  Progress,
  Register,
  Stats,
} from '@thw/contracts';
import { STAGES, type Stage } from '@thw/typing-engine';
import { useEffect } from 'react';
import { api } from './api.ts';
import { connectPreferences, forgetUnsentPreferences } from './preferences.ts';
import { createStore, useStore } from './store.ts';

/**
 * Everything personal is loaded here, after the page: pages themselves are
 * cached and the same for everyone (ADR 0006).
 */
export type Loadable<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'failed' };

const LOADING = { state: 'loading' } as const;

const me = createStore<Loadable<Me>>(LOADING);
let meRequest: Promise<Me | null> | undefined;

export function loadMe(): Promise<Me | null> {
  meRequest ??= api<Me>('GET', '/me').then(
    (value) => {
      me.set({ state: 'ready', value });
      connectPreferences(value.status === 'none' ? null : value.preferences);
      return value;
    },
    () => {
      me.set({ state: 'failed' });
      meRequest = undefined;
      return null;
    },
  );
  return meRequest;
}

/** A personal resource, loaded once. Without a session there is nothing to ask. */
class PersonalResource<T> {
  readonly store = createStore<Loadable<T>>(LOADING);
  private request: Promise<void> | undefined;
  private readonly path: `/${string}`;
  private readonly empty: T;

  constructor(path: `/${string}`, empty: T) {
    this.path = path;
    this.empty = empty;
  }

  load(): Promise<void> {
    this.request ??= this.fetch().catch(() => {
      this.store.set({ state: 'failed' });
      this.request = undefined;
    });
    return this.request;
  }

  /** Ask again next time. The old value stays visible until then. */
  expire(): void {
    this.request = undefined;
  }

  clear(): void {
    this.expire();
    this.store.set(LOADING);
  }

  private async fetch(): Promise<void> {
    const account = await loadMe();
    if (!account) throw new Error('no answer from /me');
    const value = account.status === 'none' ? this.empty : await api<T>('GET', this.path);
    this.store.set({ state: 'ready', value });
  }
}

const progress = new PersonalResource<Progress>('/me/progress', { items: [] });
const stats = new PersonalResource<Stats>('/me/stats', {
  totals: { attempts: 0, characters: 0, minutes: 0, streakDays: 0 },
  days: [],
  keys: {},
});

function useResource<T>(resource: PersonalResource<T>): Loadable<T> {
  useEffect(() => void resource.load(), [resource]);
  return useStore<Loadable<T>>(resource.store, LOADING);
}

export function useMe(): Loadable<Me> {
  useEffect(() => void loadMe(), []);
  return useStore<Loadable<Me>>(me, LOADING);
}
export const useProgress = (): Loadable<Progress> => useResource(progress);
export const useStats = (): Loadable<Stats> => useResource(stats);

/** Brings the numbers on this page up to date without asking the API again. */
export function practiceWasSaved(
  attempt: { lesson: string; exercise: string; stage: Stage },
  result: AttemptResult,
): void {
  const account = me.get();
  if (account.state !== 'ready' || account.value.status === 'none') {
    // The first attempt created a guest.
    meRequest = undefined;
    void loadMe();
  }
  stats.expire();

  const current = progress.store.get();
  if (current.state !== 'ready') return progress.expire();
  const isSame = (item: ExerciseProgress) =>
    item.lesson === attempt.lesson && item.exercise === attempt.exercise;
  const before = current.value.items.find(isSame);
  const passed = result.passed ? STAGES.indexOf(attempt.stage) : -1;
  const highest = Math.max(passed, before?.stagePassed ? STAGES.indexOf(before.stagePassed) : -1);
  const after: ExerciseProgress = {
    lesson: attempt.lesson,
    exercise: attempt.exercise,
    attempts: (before?.attempts ?? 0) + 1,
    bestWpm: result.bestWpm,
    bestAccuracy: Math.max(before?.bestAccuracy ?? 0, result.accuracy),
    stagePassed: STAGES[highest] ?? null,
    nextStage: result.nextStage,
    lastAttemptAt: new Date().toISOString(),
    reviewDueAt: result.reviewDueAt,
  };
  const others = current.value.items.filter((item) => !isSame(item));
  progress.store.set({ state: 'ready', value: { items: [...others, after] } });
}

async function sessionChanged(): Promise<void> {
  progress.clear();
  stats.clear();
  meRequest = undefined;
  await loadMe();
}

/** Guest practice stays: the guest becomes the account. */
export async function register(input: Register): Promise<void> {
  await api('POST', '/auth/register', input);
  await sessionChanged();
}

export async function login(input: Login): Promise<void> {
  await api('POST', '/auth/login', input);
  forgetUnsentPreferences();
  await sessionChanged();
}

export async function logout(): Promise<void> {
  await api('POST', '/auth/logout');
  await sessionChanged();
}

export async function deleteAccount(): Promise<void> {
  await api('DELETE', '/me');
  await sessionChanged();
}
