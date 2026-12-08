import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { pinnedRelease } from './deps';
import { getLives } from './lives';
import type { Lives } from './lives';
import { orNull } from './or-null';
import { getCurrentReleaseNumber } from './release';

/** Every life of one release, kept per release number like the home page's data. */
const readLives = cachePerDeploy(
  async (releaseNumber: number): Promise<Lives> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getLives(deps, release);
  },
  // `v2`: the cached shape changed (rows with aliases, no summaries), and the data cache outlives a deploy.
  ['lives', 'v2'],
);

/** Every life of the release with that number; a release that is not published is `not_found`. */
export const getReleaseLives = (releaseNumber: number): Promise<Lives> => readLives(releaseNumber);

/** The lives of the live release, or `null` before the first release is published. */
export const getCurrentLives = (): Promise<Lives | null> =>
  orNull(async () => readLives((await getCurrentReleaseNumber()).release));
