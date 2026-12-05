import 'server-only';

import { RepoError } from '@/server/repo';
import { WorkspaceEditError } from '@/server/workspace';
import { assertNever } from '@/shared/helpers';
import type { ApiErrorBody, ApiErrorCode, ApiErrorDetail } from '@/shared/model';

/**
 * The one error for a refusal the caller should see (AGENTS.md §3): code, a message the person
 * can read, and optional details. Throw it from a route handler or a service; the route
 * wrapper turns it into the response.
 */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: ApiErrorCode;
  readonly details: readonly ApiErrorDetail[] | undefined;

  constructor(code: ApiErrorCode, message: string, details?: readonly ApiErrorDetail[]) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export const STATUS_OF_CODE: Readonly<Record<ApiErrorCode, number>> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unprocessable: 422,
  rate_limited: 429,
  internal: 500,
};

const INTERNAL_MESSAGE = 'Something went wrong on the server. Nothing was changed by this request.';

function fromWorkspaceEdit(error: WorkspaceEditError): AppError {
  const code: ApiErrorCode =
    error.kind === 'invalid'
      ? 'unprocessable'
      : error.kind === 'not_found'
        ? 'not_found'
        : 'conflict';
  const details = error.problems.map(({ type, id, reason }) => ({
    path: `${type}:${id}`,
    message: reason,
  }));
  return new AppError(code, 'The edit was not saved.', details);
}

/**
 * What any thrown value becomes. A `RepoError` the caller can act on keeps its meaning (a
 * missing row, a taken key, a refused role); every other failure is `internal`, and its
 * message stays in the server log, never in the response.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof WorkspaceEditError) {
    return fromWorkspaceEdit(error);
  }
  if (error instanceof RepoError) {
    switch (error.kind) {
      case 'not_found':
        return new AppError('not_found', 'Not found.');
      case 'conflict':
        return new AppError('conflict', 'That already exists.');
      case 'forbidden':
        return new AppError('forbidden', 'You are not allowed to do this.');
      case 'reference':
      case 'invalid':
      case 'immutable':
      case 'invalid_data':
      case 'database':
        // A request that reaches the database with data it refuses got past the service's
        // own checks, so it is a server failure, not something the caller can fix.
        return new AppError('internal', INTERNAL_MESSAGE);
      default:
        return assertNever(error.kind);
    }
  }
  return new AppError('internal', INTERNAL_MESSAGE);
}

/** The response for a thrown value. Errors are never cached. Server failures are logged. */
export function errorResponse(error: unknown): Response {
  const appError = toAppError(error);
  if (appError.code === 'internal') {
    console.error(error);
  }
  const body: ApiErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: [...appError.details] }),
    },
  };
  return Response.json(body, {
    status: STATUS_OF_CODE[appError.code],
    headers: { 'Cache-Control': 'no-store' },
  });
}
