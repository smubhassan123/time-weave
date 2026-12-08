import 'server-only';

import type { StageTimer } from '@/server/helpers/stage-timer';

const isFunction = (value: unknown): value is (...args: unknown[]) => unknown =>
  typeof value === 'function';

/** How many rows a repository read returned: a list its length, a single row one, none zero. */
function rowsOf(result: unknown): number {
  if (Array.isArray(result)) {
    return result.length;
  }
  return result === null || result === undefined ? 0 : 1;
}

/**
 * The same repositories, where every method that answers counts itself on the timer: one read,
 * and the rows it returned. Counting here, once, means no read can be left out of the numbers a
 * check, save or publish logs (M74), whichever repository method the plan calls.
 */
export function countReads<Repos extends object>(repos: Repos, timer: StageTimer): Repos {
  const counted = Object.fromEntries(
    Object.entries(repos).map(([name, repo]: [string, object]) => [
      name,
      Object.fromEntries(
        Object.entries(repo).map(([method, call]: [string, unknown]) => [
          method,
          isFunction(call)
            ? async (...args: unknown[]): Promise<unknown> => {
                const result: unknown = await call(...args);
                timer.countRead(rowsOf(result));
                return result;
              }
            : call,
        ]),
      ),
    ]),
  );
  // Every method keeps its signature: it is the same call, answered the same way.
  return counted as Repos;
}
