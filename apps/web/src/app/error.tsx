'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { reportError, routeOf } from '../client/telemetry.tsx';
import buttons from '../components/button.module.css';
import { MessagePage } from '../components/message-page.tsx';
import { API_UNAVAILABLE } from '../shared/errors.ts';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const pathname = usePathname();
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
  const isOutage = digest === API_UNAVAILABLE;

  useEffect(() => {
    // The server already logged its own errors. A digest marks those.
    if (!digest) reportError(error, routeOf(pathname));
  }, [error, digest, pathname]);

  return (
    <MessagePage
      title={isOutage ? 'The lessons are not available right now' : 'This page has a problem'}
    >
      <p>
        {isOutage
          ? 'Our server did not answer. This usually takes a minute or two. Practice you have already saved is safe.'
          : 'Something on our side went wrong while showing this page. Practice you have already saved is safe.'}
      </p>
      <p>
        <button type="button" className={buttons.primary} onClick={() => retry()}>
          Try again
        </button>
      </p>
    </MessagePage>
  );
}
