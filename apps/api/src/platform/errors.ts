import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import type { ApiError } from '@thw/contracts';
import type { App } from './http.ts';

/** An error the caller is meant to see. Everything else becomes a plain 500. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Readonly<Record<string, string>>;

  constructor(
    status: number,
    code: string,
    message: string,
    headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Set when the response is an error, for the log line. */
    errorCode: string | null;
  }
}

/** Fastify's own messages can quote the request, so ours replace them. */
const FRAMEWORK_ERRORS: Readonly<Record<number, readonly [code: string, message: string]>> = {
  413: ['body_too_large', 'The request is too large.'],
  414: ['uri_too_long', 'The address is too long.'],
  415: ['unsupported_media_type', 'Send the request body as application/json.'],
};

export function registerErrorHandling(app: App): void {
  app.decorateRequest('errorCode', null);
  app.setErrorHandler(handleError);
  app.setNotFoundHandler((request, reply) =>
    sendError(request, reply, 404, 'not_found', 'There is nothing at this address.'),
  );
}

export function handleError(
  error: FastifyError | AppError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (error instanceof AppError) {
    reply.headers(error.headers);
    return sendError(request, reply, error.status, error.code, error.message);
  }
  if (hasZodFastifySchemaValidationErrors(error)) {
    const fields = Object.fromEntries(
      error.validation
        .slice(0, 20)
        .map((issue) => [
          issue.instancePath.slice(1).replaceAll('/', '.') || 'request',
          issue.message ?? 'Invalid value',
        ]),
    );
    return sendError(request, reply, 400, 'invalid_request', 'Some values are invalid.', fields);
  }
  const status = 'statusCode' in error ? (error.statusCode ?? 500) : 500;
  if (status >= 400 && status < 500) {
    const [code, message] = FRAMEWORK_ERRORS[status] ?? [
      'bad_request',
      'The request could not be understood.',
    ];
    return sendError(request, reply, status, code, message);
  }
  request.log.error({ err: error, error_code: 'internal_error' }, 'request failed');
  return sendError(
    request,
    reply,
    500,
    'internal_error',
    'Something went wrong on our side. Please try again.',
  );
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
): FastifyReply {
  request.errorCode = code;
  const body: ApiError = {
    error: { code, message, requestId: request.id, ...(fields ? { fields } : {}) },
  };
  // Not every error passes the hooks that set these: a malformed URL doesn't.
  if (!reply.hasHeader('cache-control')) reply.header('cache-control', 'private, no-store');
  return reply
    .code(status)
    .header('x-request-id', request.id)
    .type('application/json; charset=utf-8')
    .send(body);
}
