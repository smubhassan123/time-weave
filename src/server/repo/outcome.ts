import 'server-only';

import type { PostgrestError } from '@supabase/supabase-js';

import { fromPostgrest, RepoError } from './errors';
import type { RepoErrorContext } from './errors';

/** The shape every awaited supabase-js query resolves to. */
export interface Outcome<T> {
  readonly data: T | null;
  readonly error: PostgrestError | null;
}

/**
 * The number of rows asked for per request. It equals `max_rows` in `supabase/config.toml`,
 * which is the most the API returns for one request.
 */
export const PAGE_SIZE = 1000;

export interface Pageable<T> {
  range(from: number, to: number): PromiseLike<Outcome<T[]>>;
}

/**
 * Many rows. The API silently caps one response at `max_rows`, so this reads page after page
 * until a short page arrives; a long list is never cut off. `build` makes a fresh query on
 * every call (with a total order, so pages do not overlap). A query that matches nothing is an
 * empty list, not an error.
 */
export async function listAll<T>(
  build: () => Pageable<T>,
  context: RepoErrorContext,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const outcome = await build().range(from, from + PAGE_SIZE - 1);
    if (outcome.error !== null) {
      throw fromPostgrest(outcome.error, context);
    }
    const page = outcome.data ?? [];
    all.push(...page);
    if (page.length < PAGE_SIZE) {
      return all;
    }
  }
}

/**
 * What a response must have for the helpers below. They are generic over the whole response
 * (not over `Outcome<T>`), because a response type is a union of its success and error shapes
 * and inferring `T` from that union picks the error shape's `null`.
 */
interface Response {
  readonly data: unknown;
  readonly error: PostgrestError | null;
}

/** The rows of one request that already has its own `limit`. */
export function rows<R extends Response & { readonly data: readonly unknown[] | null }>(
  outcome: R,
  context: RepoErrorContext,
): NonNullable<R['data']> {
  if (outcome.error !== null) {
    throw fromPostgrest(outcome.error, context);
  }
  return outcome.data ?? [];
}

/** At most one row: `null` when there is none. */
export function maybeRow<R extends Response>(
  outcome: R,
  context: RepoErrorContext,
): NonNullable<R['data']> | null {
  if (outcome.error !== null) {
    throw fromPostgrest(outcome.error, context);
  }
  return outcome.data ?? null;
}

/** Exactly one row: a missing row is a `not_found` error. */
export function row<R extends Response>(
  outcome: R,
  context: RepoErrorContext,
): NonNullable<R['data']> {
  const found = maybeRow(outcome, context);
  if (found === null) {
    throw new RepoError('not_found', context, 'no matching row');
  }
  return found;
}

/** A write whose result is not needed. */
export function done(
  outcome: { readonly error: PostgrestError | null },
  context: RepoErrorContext,
): void {
  if (outcome.error !== null) {
    throw fromPostgrest(outcome.error, context);
  }
}

/** Runs a codec over a row and reports a failure as `invalid_data` with the cause attached. */
export function decode<T>(read: () => T, context: RepoErrorContext, what: string): T {
  try {
    return read();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new RepoError('invalid_data', context, `cannot read ${what}: ${reason}`, {
      cause: error,
    });
  }
}
