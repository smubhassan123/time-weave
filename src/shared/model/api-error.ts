import { z } from 'zod';

/**
 * The one error shape every API route answers with (AGENTS.md §3, "Errors flow one way"). The
 * server writes it in `src/server/http`, and the browser's API utility parses it with this
 * schema, so both sides agree on it.
 *
 * - `bad_request` (400): the request's path, query, or body does not match its schema.
 * - `unauthorized` (401): no signed-in session.
 * - `forbidden` (403): signed in, but not the author.
 * - `not_found` (404): the thing asked for does not exist.
 * - `conflict` (409): the request clashes with the current state (a taken id, a refused edit).
 * - `unprocessable` (422): well-formed, but the data it carries is wrong.
 * - `rate_limited` (429): too many requests from one address; the `Retry-After` header says when to try again.
 * - `internal` (500): something failed on the server. The message never carries its details.
 */
export const apiErrorCodeSchema = z.enum([
  'bad_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'unprocessable',
  'rate_limited',
  'internal',
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

/** One specific thing that was wrong: a field of the request, or a record an edit touched. */
export const apiErrorDetailSchema = z.strictObject({
  /** Where: a dotted field path (`operations.0.id`), or `type:id` for a record. */
  path: z.string(),
  message: z.string(),
});
export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;

export const apiErrorBodySchema = z.strictObject({
  error: z.strictObject({
    code: apiErrorCodeSchema,
    message: z.string(),
    details: z.array(apiErrorDetailSchema).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
