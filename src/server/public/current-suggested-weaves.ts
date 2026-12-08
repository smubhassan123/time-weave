import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';

import { pinnedRelease } from './deps';
import { orNull } from './or-null';
import { getCurrentReleaseNumber } from './release';
import { getSuggestedWeaves } from './suggested-weaves';
import type { SuggestedWeaves } from './suggested-weaves';

/** The suggested weaves of one release, kept per release number: one read of its participations. */
const readSuggested = cachePerDeploy(
  async (releaseNumber: number): Promise<SuggestedWeaves> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getSuggestedWeaves(deps, release);
  },
  // `v1`: bump when the shape changes, since the data cache outlives a deploy.
  ['suggested-weaves', 'v1'],
);

/** The suggested weaves of the release with that number; one that is not published is `not_found`. */
export const getReleaseSuggestedWeaves = (releaseNumber: number): Promise<SuggestedWeaves> =>
  readSuggested(releaseNumber);

/** The suggested weaves of the live release, or `null` before the first release is published. */
export const getCurrentSuggestedWeaves = (): Promise<SuggestedWeaves | null> =>
  orNull(async () => readSuggested((await getCurrentReleaseNumber()).release));
