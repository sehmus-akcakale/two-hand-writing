import type { ApiError } from '@thw/contracts';

/** The API said no, or could not be reached (`status` 0). */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly requestId: string | null;

  constructor(status: number, error?: Partial<ApiError['error']>) {
    super(error?.message ?? 'The server could not be reached');
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = error?.code ?? 'unreachable';
    this.fields = error?.fields ?? {};
    this.requestId = error?.requestId ?? null;
  }

  /** Trying again may help: the network, an overload or a restart. */
  get isTemporary(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

const TIMEOUT_MS = 10_000;

/**
 * Same origin, so the session cookie is sent. Responses are typed, not checked:
 * the API validates what it sends, and zod would double this page's scripts.
 */
export async function api<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: `/${string}`,
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Writes always carry JSON. Other sites can't send that without asking first.
      ...(method === 'GET'
        ? {}
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body ?? {}),
          }),
    });
  } catch {
    throw new ApiRequestError(0);
  }
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    // A proxy answered with a page. The status still tells what happened.
  }
  if (!response.ok) {
    throw new ApiRequestError(response.status, (parsed as Partial<ApiError> | undefined)?.error);
  }
  return parsed as T;
}
