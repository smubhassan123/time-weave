import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { getCompare } from './compare';
import type { Compare, CompareRequest } from './compare';
import { pinnedRelease } from './deps';

/**
 * The "Compare with…" lists for some lives in one release, kept per release number and request.
 * A published release never changes, so there is nothing to purge.
 */
const readCompare = cachePerDeploy(
  async (releaseNumber: number, request: CompareRequest): Promise<Compare> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getCompare(deps, release, request);
  },
  ['compare'],
);

/** The data of `/r/{release}/compare`; a release or a life that is not published is `not_found`. */
export function getPinnedCompare(releaseNumber: number, request: CompareRequest): Promise<Compare> {
  return readCompare(releaseNumber, request);
}
