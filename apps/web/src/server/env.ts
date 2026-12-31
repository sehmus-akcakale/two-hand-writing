/** Settings from docs/configuration.md. Read at request time, never at build time. */

export interface WebEnv {
  apiInternalUrl: string;
  publicOrigin: string;
  metricsPort: number;
  version: string;
}

function readUrl(name: string, fallback: string | undefined): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`${name} is required`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a full URL, for example https://example.org`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must start with http:// or https://`);
  }
  return value.replace(/\/+$/, '');
}

function readPort(name: string, fallback: number): number {
  const port = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be a port number`);
  }
  return port;
}

/** Throws with the name of the setting that is missing or malformed. */
export function readEnv(): WebEnv {
  const isDevelopment = process.env.NODE_ENV === 'development';
  return {
    apiInternalUrl: readUrl(
      'API_INTERNAL_URL',
      isDevelopment ? 'http://127.0.0.1:4100' : undefined,
    ),
    publicOrigin: new URL(
      readUrl('PUBLIC_ORIGIN', isDevelopment ? 'http://localhost:3100' : undefined),
    ).origin,
    metricsPort: readPort('METRICS_PORT', 9464),
    version: process.env.APP_VERSION ?? 'dev',
  };
}
