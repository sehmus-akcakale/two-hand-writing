'use client';

import type { Telemetry as TelemetryBody } from '@thw/contracts';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';

type TelemetryEvent = TelemetryBody['events'][number];
type Route = TelemetryEvent['route'];

const MAX_BATCH = 20;
/** A broken page can throw on every frame. The first few errors say enough. */
const MAX_ERRORS = 5;

export function routeOf(pathname: string): Route {
  if (pathname === '/') return 'home';
  if (pathname === '/learn') return 'learn';
  if (pathname.startsWith('/learn/')) return 'lesson';
  if (pathname === '/progress') return 'progress';
  if (pathname === '/account') return 'account';
  return 'other';
}

let queue: TelemetryEvent[] = [];
let errors = 0;

function send(): void {
  if (queue.length === 0) return;
  const body: TelemetryBody = { events: queue.slice(0, MAX_BATCH) };
  queue = queue.slice(MAX_BATCH);
  navigator.sendBeacon(
    '/api/v1/telemetry',
    new Blob([JSON.stringify(body)], { type: 'application/json' }),
  );
}

/** No user, no address with parameters, no typed text. */
export function reportError(error: unknown, route: Route): void {
  if (errors >= MAX_ERRORS) return;
  errors += 1;
  const isError = error instanceof Error;
  queue.push({
    type: 'error',
    message: (isError ? error.message : String(error)).slice(0, 300),
    ...(isError && error.stack
      ? { stack: error.stack.replaceAll(/\?[^:)\s]*/g, '').slice(0, 2_000) }
      : {}),
    route,
  });
  send();
}

export function Telemetry() {
  const pathname = usePathname();
  // Vitals belong to the page that was loaded, not to the one open when they arrive.
  const [loadedRoute] = useState(() => routeOf(pathname));
  const currentRoute = useRef(loadedRoute);
  useEffect(() => {
    currentRoute.current = routeOf(pathname);
  }, [pathname]);

  useEffect(() => {
    const add = ({ name, value }: Metric) => {
      queue.push({ type: 'vital', name, value: Math.min(value, 600_000), route: loadedRoute });
    };
    onCLS(add);
    onFCP(add);
    onINP(add);
    onLCP(add);
    onTTFB(add);

    const onError = (event: ErrorEvent) =>
      reportError(event.error ?? event.message, currentRoute.current);
    const onRejection = (event: PromiseRejectionEvent) =>
      reportError(event.reason, currentRoute.current);
    const onHide = () => {
      if (document.visibilityState === 'hidden') send();
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    // web-vitals reports its last values on the same event, so send after it.
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', send);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', send);
    };
  }, [loadedRoute]);
  return null;
}
