import { Redis } from 'ioredis';

/**
 * Valkey only holds rate-limit counters. When it is slow or away, requests must
 * go on without it: commands fail at once instead of waiting in a queue.
 */
export function createValkey(
  url: string,
  onChange: (state: 'up' | 'down', error: Error | null) => void,
): Redis {
  const client = new Redis(url, {
    connectionName: 'thw-api',
    connectTimeout: 1_000,
    commandTimeout: 250,
    // Drops a connection that stopped answering, so the next calls fail fast.
    socketTimeout: 1_000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
  });

  let state: 'up' | 'down' | 'unknown' = 'unknown';
  let lastError: Error | null = null;
  client.on('error', (error: Error) => {
    lastError = error;
  });
  client.on('ready', () => {
    state = 'up';
    onChange('up', null);
  });
  // `close` fires for every failed retry; report only the first.
  client.on('close', () => {
    if (state !== 'down') onChange('down', lastError);
    state = 'down';
  });
  return client;
}
