import { preferencesSchema } from '@thw/contracts';
import type { Me, Preferences } from '@thw/contracts';

/**
 * Stored preferences may come from an older version. Every value that is
 * missing or no longer valid becomes the default; the others are kept.
 */
export function readPreferences(stored: unknown): Preferences {
  const values = typeof stored === 'object' && stored !== null ? stored : {};
  const valid = Object.entries(values).filter(
    ([name, value]) =>
      Object.hasOwn(preferencesSchema.shape, name) &&
      preferencesSchema.shape[name as keyof Preferences].safeParse(value).success,
  );
  return preferencesSchema.parse(Object.fromEntries(valid));
}

/** A person as `GET /me` shows them; null when there is no session. */
export function describePerson(
  person: { email: string | null; displayName: string | null; preferences: unknown } | null,
): Me {
  return {
    status: person ? (person.email ? 'member' : 'guest') : 'none',
    displayName: person?.displayName ?? null,
    email: person?.email ?? null,
    preferences: readPreferences(person?.preferences),
  };
}
