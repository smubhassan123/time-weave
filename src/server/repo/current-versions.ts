import 'server-only';

import type { RepoErrorContext } from './errors';
import { listAll } from './outcome';
import type { Pageable } from './outcome';

/**
 * The current version of each of `ids`, read in pages. `build` makes the query on the identity's
 * `tw_current_<version table>` function (`db.rpc(...).order(key)`, with `.select(columns)` when
 * only some columns are wanted): the database returns one revision per item, so nothing is
 * filtered here. `getCurrentMany` reads every column and `getCurrentManyForPlan` only the plan's.
 */
export async function listCurrent<V>(
  ids: readonly string[],
  build: (ids: string[]) => Pageable<V>,
  context: RepoErrorContext,
): Promise<V[]> {
  if (ids.length === 0) {
    return [];
  }
  return listAll(() => build([...ids]), context);
}
