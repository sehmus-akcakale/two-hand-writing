'use client';

import { useEffect } from 'react';
import { reportError } from '../client/telemetry.tsx';

/** Replaces the whole document, so it can't rely on the site's own styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error, 'other'), [error]);
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: '15vh 1.5rem',
          colorScheme: 'light dark',
          background: 'light-dark(#e8edf4, #0a1222)',
          color: 'light-dark(#121c2f, #f0f5fd)',
          font: '1.0625rem/1.55 system-ui, sans-serif',
        }}
      >
        <title>This page has a problem</title>
        <main style={{ maxWidth: '38rem', margin: '0 auto' }}>
          <h1>This page has a problem</h1>
          <p>
            Something on our side went wrong. Practice you have already saved is safe. Try again, or
            come back in a few minutes.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ font: 'inherit', padding: '0.6rem 1.1rem' }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
