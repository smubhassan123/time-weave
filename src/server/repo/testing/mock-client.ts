import 'server-only';

import { PostgrestError } from '@supabase/supabase-js';

import type { Db } from '../db';

/**
 * A stand-in for the Supabase client in repository tests. It records every call made on a
 * query builder, in order, and resolves the query to the next prepared response. It runs no
 * SQL, so it checks what a repository asks for and how it reads the answer, not what the
 * database would return.
 */

export interface RecordedCall {
  readonly method: string;
  readonly args: readonly unknown[];
}

export interface RecordedQuery {
  /** The table passed to `from`. */
  readonly table: string;
  readonly calls: readonly RecordedCall[];
}

export interface MockResponse {
  readonly data: unknown;
  readonly error: PostgrestError | null;
}

export function respond(data: unknown): MockResponse {
  return { data, error: null };
}

export function respondError(code: string, message = 'boom', details = ''): MockResponse {
  return { data: null, error: new PostgrestError({ message, details, hint: '', code }) };
}

export interface MockClient {
  readonly db: Db;
  /** Every query started with `from`, in order. */
  readonly queries: readonly RecordedQuery[];
}

/**
 * Builds a client whose n-th query resolves to the n-th response (an empty success when the
 * responses run out).
 */
export function createMockClient(...responses: MockResponse[]): MockClient {
  const queries: RecordedQuery[] = [];
  let next = 0;

  function builder(calls: RecordedCall[], response: MockResponse): unknown {
    return new Proxy(
      {},
      {
        get(_target, property) {
          if (property === 'then') {
            return (resolve: (value: MockResponse) => unknown) => resolve(response);
          }
          if (typeof property !== 'string') {
            return undefined;
          }
          return (...args: unknown[]) => {
            calls.push({ method: property, args });
            return builder(calls, response);
          };
        },
      },
    );
  }

  const client = {
    from(table: string): unknown {
      const calls: RecordedCall[] = [];
      queries.push({ table, calls });
      const response = responses[next] ?? respond(null);
      next += 1;
      return builder(calls, response);
    },
  };

  // The tests only use `from`; the rest of the client's surface is not simulated.
  return { db: client as unknown as Db, queries };
}

/** The query a test expects: the table, then each builder call as `[method, ...args]`. */
export function expectedQuery(
  table: string,
  ...calls: readonly (readonly [string, ...unknown[]])[]
): RecordedQuery {
  return {
    table,
    calls: calls.map(([method, ...args]) => ({ method, args })),
  };
}
