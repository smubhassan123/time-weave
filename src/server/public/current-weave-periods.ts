import 'server-only';

import { cachePerRelease } from './cache-per-release';
import { pinnedRelease } from './deps';
import { orNull } from './or-null';
import { getCurrentReleaseNumber } from './release';
import { getWeavePeriods } from './weave-periods';
import type { WeavePeriods } from './weave-periods';

/** The periods of one release, kept per release number: a read of its events and their parts. */
const readPeriods = cachePerRelease(
  async (releaseNumber: number): Promise<WeavePeriods> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getWeavePeriods(deps, release);
  },
  ['weave-periods', 'v1'],
);

/** The periods of the release with that number; one that is not published is `not_found`. */
export const getReleaseWeavePeriods = (releaseNumber: number): Promise<WeavePeriods> =>
  readPeriods(releaseNumber);

/** The periods of the live release, or `null` before the first release is published. */
export const getCurrentWeavePeriods = (): Promise<WeavePeriods | null> =>
  orNull(async () => readPeriods((await getCurrentReleaseNumber()).release));
