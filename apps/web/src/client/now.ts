import { useSyncExternalStore } from 'react';

const noChanges = () => () => undefined;
const opened = Date.now();

/**
 * The time this page was opened, or null on the server and in the first render.
 * Pages are cached, so the server's clock must never end up in the HTML.
 */
export function useNow(): number | null {
  return useSyncExternalStore(
    noChanges,
    () => opened,
    () => null,
  );
}
