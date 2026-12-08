import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { pinnedRelease } from './deps';
import { getWeave } from './weave';
import type { Weave, WeaveRequest } from './weave';

/**
 * The weave of some lives in one release, kept per release number and selection. A published
 * release never changes, so there is nothing to purge: a new release has a new number.
 */
const readWeave = cachePerDeploy(
  async (releaseNumber: number, request: WeaveRequest): Promise<Weave> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getWeave(deps, release, request);
  },
  ['weave'],
);

/** The weave of `/r/{release}/weave`; a release or a life that is not published is `not_found`. */
export function getPinnedWeave(releaseNumber: number, request: WeaveRequest): Promise<Weave> {
  return readWeave(releaseNumber, request);
}
