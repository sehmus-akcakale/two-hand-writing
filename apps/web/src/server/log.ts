/** One JSON object per line, with the field names from docs/configuration.md. */

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogFields {
  request_id?: string | undefined;
  method?: string;
  route?: string;
  status?: number;
  duration_ms?: number;
  error_code?: string | undefined;
  error?: string | undefined;
}

export function log(level: LogLevel, msg: string, fields: LogFields = {}): void {
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    service: 'web',
    version: process.env.APP_VERSION ?? 'dev',
    msg,
    ...fields,
  });
  process.stdout.write(`${line}\n`);
}

/**
 * A path as a route template. Unknown paths collapse into one value, so logs
 * and metrics can't grow with what visitors type into the address bar.
 */
export function routeTemplate(path: string): string {
  const pathname = path.split('?', 1)[0] ?? '/';
  if (/^\/learn\/[^/]+$/.test(pathname)) return '/learn/:slug';
  if (pathname.startsWith('/_next/')) return '/_next/*';
  const known = [
    '/',
    '/learn',
    '/progress',
    '/account',
    '/about',
    '/healthz',
    '/sitemap.xml',
    '/robots.txt',
    '/theme.js',
    '/icon.svg',
  ];
  return known.includes(pathname) ? pathname : 'unknown';
}
