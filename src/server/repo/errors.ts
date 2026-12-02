import 'server-only';

import type { PostgrestError } from '@supabase/supabase-js';

/**
 * What went wrong, in terms a caller can act on:
 * - `not_found`: a row that had to exist was not there (or row-level security hid it).
 * - `conflict`: a unique key was already taken (for example a revision written twice).
 * - `reference`: a foreign key points at a row that does not exist, or is still in use.
 * - `invalid`: a not-null, check or data-type rule refused the value.
 * - `immutable`: a trigger refused the change (append-only rows, frozen releases and results).
 *   SQLSTATE 23001 (`restrict_violation`) is also what a foreign key with `on delete restrict`
 *   raises, so a caller deleting a row that is still referenced may see `immutable` rather
 *   than `reference`.
 * - `forbidden`: the database role may not do this.
 * - `invalid_data`: a row came back that the codecs could not read.
 * - `database`: anything else, including network failures.
 */
export type RepoErrorKind =
  | 'not_found'
  | 'conflict'
  | 'reference'
  | 'invalid'
  | 'immutable'
  | 'forbidden'
  | 'invalid_data'
  | 'database';

export interface RepoErrorContext {
  readonly table: string;
  readonly operation: string;
}

/** The one error repositories throw. Nothing is swallowed: the original error is the `cause`. */
export class RepoError extends Error {
  override readonly name = 'RepoError';
  readonly kind: RepoErrorKind;
  readonly table: string;
  readonly operation: string;
  /** The PostgreSQL or PostgREST error code, when there is one. */
  readonly code: string | null;

  constructor(
    kind: RepoErrorKind,
    context: RepoErrorContext,
    message: string,
    options: { code?: string | null; cause?: unknown } = {},
  ) {
    super(`${context.table}.${context.operation}: ${message}`, { cause: options.cause });
    this.kind = kind;
    this.table = context.table;
    this.operation = context.operation;
    this.code = options.code ?? null;
  }
}

/** Maps a PostgreSQL SQLSTATE or PostgREST code to a kind. */
export function kindOfCode(code: string): RepoErrorKind {
  if (code === 'PGRST116') {
    return 'not_found';
  }
  if (code === '23505') {
    return 'conflict';
  }
  if (code === '23503') {
    return 'reference';
  }
  if (code === '23001') {
    return 'immutable';
  }
  if (code === '42501') {
    return 'forbidden';
  }
  if (code === '23502' || code === '23514' || code.startsWith('22')) {
    return 'invalid';
  }
  return 'database';
}

export function fromPostgrest(error: PostgrestError, context: RepoErrorContext): RepoError {
  const code = error.code === '' ? null : error.code;
  const kind = code === null ? 'database' : kindOfCode(code);
  const detail = error.details === '' ? '' : ` (${error.details})`;
  return new RepoError(kind, context, `${error.message}${detail}`, { code, cause: error });
}
