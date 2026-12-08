import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { pinnedRelease } from './deps';
import { getHome } from './home';
import type { Home } from './home';
import { orNull } from './or-null';
import { getCurrentReleaseNumber } from './release';

/**
 * The home page's data for one release, kept per release number. A published release never
 * changes, so there is nothing to purge: a new release has a new number and a new entry.
 */
const readHome = cachePerDeploy(
  async (releaseNumber: number): Promise<Home> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getHome(deps, release);
  },
  ['home'],
);

/** The home page's data for the release with that number; a release that is not published is `not_found`. */
export const getReleaseHome = (releaseNumber: number): Promise<Home> => readHome(releaseNumber);

/** The home page's data for the live release, or `null` before the first release is published. */
export const getCurrentHome = (): Promise<Home | null> =>
  orNull(async () => readHome((await getCurrentReleaseNumber()).release));
