import type { z } from 'zod';

import { apiErrorBodySchema } from '@/shared/model';
import type { ApiErrorCode, ApiErrorDetail } from '@/shared/model';
import { strings } from '@/shared/strings';

/** Failures that never reach the server's error body: no answer, or an answer that is not ours. */
export const CLIENT_ERROR_CODES = ['network', 'invalid_response'] as const;

/**
 * The one error every call returns: the server's error body (`apiErrorBodySchema`), or one of
 * `CLIENT_ERROR_CODES` with its message from `strings.api.errors`.
 */
export interface ApiError {
  readonly code: ApiErrorCode | (typeof CLIENT_ERROR_CODES)[number];
  readonly message: string;
  readonly details: readonly ApiErrorDetail[];
}

export type ApiResult<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: ApiError };

export interface ApiRequest<S extends z.ZodType> {
  readonly method: 'GET' | 'POST' | 'PUT';
  /** Sent as JSON. */
  readonly body?: unknown;
  /** What a successful answer must look like: the model's schema for that route. */
  readonly schema: S;
  /** Let the request finish after the page is closed or left (a save on the way out). */
  readonly keepalive?: boolean;
  /** Ask the browser to send it after the requests the reader is waiting for (a read made ahead of need). */
  readonly priority?: 'low';
}

const clientError = (code: (typeof CLIENT_ERROR_CODES)[number]): ApiResult<never> => ({
  ok: false,
  error: { code, message: strings.api.errors[code], details: [] },
});

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * The one way the browser calls the app's API (AGENTS.md section 3). It sends the request,
 * parses the answer with the route's schema, and returns the data or a typed error as a value:
 * it never throws. Components decide what to show.
 *
 * Only an error body is an error. A publish that ends `blocked` or `failed` is a 200 answer
 * with its own schema, so it comes back as data (FU-30).
 */
export async function apiFetch<S extends z.ZodType>(
  path: string,
  request: ApiRequest<S>,
): Promise<ApiResult<z.output<S>>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: request.method,
      cache: 'no-store',
      ...(request.keepalive === true ? { keepalive: true } : {}),
      ...(request.priority === undefined ? {} : { priority: request.priority }),
      ...(request.body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request.body) }),
    });
  } catch {
    return clientError('network');
  }
  const json = await readJson(response);
  if (!response.ok) {
    const body = apiErrorBodySchema.safeParse(json);
    return body.success
      ? { ok: false, error: { ...body.data.error, details: body.data.error.details ?? [] } }
      : clientError('invalid_response');
  }
  const data = request.schema.safeParse(json);
  return data.success ? { ok: true, data: data.data } : clientError('invalid_response');
}
