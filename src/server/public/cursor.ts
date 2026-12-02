import 'server-only';

import { z } from 'zod';

import { sign, verifySigned } from '@/server/helpers/cursor';
import { AppError } from '@/server/http';
import { releaseNumberSchema } from '@/shared/model';

/**
 * The one cursor of the public read API (plan 9.7). It is opaque and signed, and it is bound to
 * the release and to the scope it was made for (an event, or a selection with its mode and
 * window), so a cursor cannot be edited, replayed on another release, or used for another list.
 * Whatever else it refused, the answer is the same: 400 `bad_request`.
 */

const envelopeSchema = z.strictObject({
  v: z.literal(1),
  release: releaseNumberSchema,
  scope: z.string(),
  position: z.unknown(),
});

const invalid = () => new AppError('bad_request', 'The cursor is not valid for this request.');

export function encodeCursor(
  key: Buffer,
  cursor: { release: number; scope: string; position: unknown },
): string {
  return sign(key, { v: 1, ...cursor });
}

/** The position of a cursor made for this release and scope, or a 400. */
export function decodeCursor<S extends z.ZodType>(
  key: Buffer,
  token: string,
  expected: { release: number; scope: string },
  position: S,
): z.output<S> {
  const envelope = envelopeSchema.safeParse(verifySigned(key, token));
  if (
    !envelope.success ||
    envelope.data.release !== expected.release ||
    envelope.data.scope !== expected.scope
  ) {
    throw invalid();
  }
  const parsed = position.safeParse(envelope.data.position);
  if (!parsed.success) {
    throw invalid();
  }
  return parsed.data;
}
