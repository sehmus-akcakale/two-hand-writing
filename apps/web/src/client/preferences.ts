import type { Preferences } from '@thw/contracts';
import { LAYOUT_IDS } from '@thw/typing-engine';
import { api } from './api.ts';
import { createStore, useStore } from './store.ts';

/**
 * Preferences work without an account and without the API. They are saved in
 * this browser at once. `unsent` holds what the server has not heard about, and
 * is sent as soon as there is a session. public/theme.js reads the same entry.
 */
const STORAGE_KEY = 'thw:preferences';

export const DEFAULT_PREFERENCES: Preferences = {
  layout: 'us-qwerty',
  errorPolicy: 'advance',
  showKeyboard: true,
  sound: false,
  theme: 'system',
  preferredExercise: null,
};

type PreferencesPatch = Partial<Preferences>;

interface Saved {
  values: Preferences;
  unsent: PreferencesPatch;
}

function isOneOf<T>(options: readonly T[], value: unknown): value is T {
  return options.includes(value as T);
}

/** Storage can hold anything, so every field is checked on its own. */
export function readPreferences(raw: string | null): Saved {
  let stored: { values?: Partial<Preferences>; unsent?: PreferencesPatch } = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) stored = parsed;
  } catch {
    // Damaged entry: start from the defaults.
  }
  const given = stored.values ?? {};
  const values: Preferences = { ...DEFAULT_PREFERENCES };
  if (isOneOf(LAYOUT_IDS, given.layout)) values.layout = given.layout;
  if (isOneOf(['stop', 'advance'] as const, given.errorPolicy)) {
    values.errorPolicy = given.errorPolicy;
  }
  if (typeof given.showKeyboard === 'boolean') values.showKeyboard = given.showKeyboard;
  if (typeof given.sound === 'boolean') values.sound = given.sound;
  if (isOneOf(['system', 'light', 'dark'] as const, given.theme)) values.theme = given.theme;
  if (typeof given.preferredExercise === 'string') {
    values.preferredExercise = given.preferredExercise;
  }
  const unsent = Object.fromEntries(
    Object.keys(stored.unsent ?? {})
      .filter((key) => key in values)
      .map((key) => [key, values[key as keyof Preferences]]),
  ) as PreferencesPatch;
  return { values, unsent };
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // Blocked by the browser. Preferences then last for this visit.
  }
}

const isBrowser = typeof window !== 'undefined';
const store = createStore<Saved>(readPreferences(isBrowser ? readStorage() : null));

function save(next: Saved): void {
  store.set(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Same as above.
  }
  applyTheme(next.values.theme);
}

function applyTheme(theme: Preferences['theme']): void {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function usePreferences(): Preferences {
  return useStore(store, SERVER_VALUE).values;
}
const SERVER_VALUE: Saved = { values: DEFAULT_PREFERENCES, unsent: {} };

export function getPreferences(): Preferences {
  return store.get().values;
}

let hasSession = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function updatePreferences(patch: Partial<Preferences>): void {
  const { values, unsent } = store.get();
  save({ values: { ...values, ...patch }, unsent: { ...unsent, ...patch } });
  // Wait a moment: people often change two or three things in a row.
  clearTimeout(timer);
  timer = setTimeout(() => void sendPreferences(), 600);
}

/** Tells this module about the session. Called whenever `/me` was loaded. */
export function connectPreferences(server: Preferences | null): void {
  hasSession = server !== null;
  if (!server) return;
  const { unsent } = store.get();
  if (Object.keys(unsent).length > 0) {
    save({ values: { ...server, ...unsent }, unsent });
    void sendPreferences();
  } else {
    save({ values: server, unsent: {} });
  }
}

/** Signing in to an existing account: its own settings win. */
export function forgetUnsentPreferences(): void {
  save({ values: store.get().values, unsent: {} });
}

async function sendPreferences(): Promise<void> {
  const { unsent } = store.get();
  if (!hasSession || Object.keys(unsent).length === 0) return;
  try {
    await api('PATCH', '/me/preferences', unsent);
    // Keep anything that changed while the request was on its way.
    const now = store.get();
    const rest = Object.fromEntries(
      Object.entries(now.unsent).filter(
        ([key, value]) => unsent[key as keyof PreferencesPatch] !== value,
      ),
    ) as PreferencesPatch;
    save({ values: now.values, unsent: rest });
  } catch {
    // Still saved in this browser, and sent with the next change or visit.
  }
}
