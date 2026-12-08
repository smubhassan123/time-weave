import 'server-only';

import { latestBy } from '@/server/helpers/latest-by';

import type { RepoErrorContext } from './errors';
import { listAll } from './outcome';
import type { Pageable } from './outcome';

/**
 * The current version (highest revision) of each owner among `ids`, read with the columns the
 * caller's query selects. The release plan reads its versions this way (`getCurrentManyForPlan`):
 * the same rows as `getCurrentMany`, with only the columns the plan uses.
 */
export async function listCurrent<V extends { readonly revision: number }>(
  ids: readonly string[],
  ownerOf: (version: V) => string,
  build: (ids: string[]) => Pageable<V>,
  context: RepoErrorContext,
): Promise<V[]> {
  if (ids.length === 0) {
    return [];
  }
  return latestBy(await listAll(() => build([...ids]), context), ownerOf);
}
