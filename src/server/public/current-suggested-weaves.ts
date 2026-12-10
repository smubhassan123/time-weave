import 'server-only';

import { cachePerRelease } from './cache-per-release';
import { pinnedRelease } from './deps';
import { orNull } from './or-null';
import { getCurrentReleaseNumber } from './release';
import { getSuggestedWeaves } from './suggested-weaves';
import type { SuggestedWeaves } from './suggested-weaves';

/** The suggested weaves of one release, kept per release number: one read of its participations. */
const readSuggested = cachePerRelease(
  async (releaseNumber: number): Promise<SuggestedWeaves> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getSuggestedWeaves(deps, release);
  },
  // `v1`: bump when the shape changes, since the data cache outlives a deploy.
  ['suggested-weaves', 'v1'],
);

/**
 * Weave v2's suggestions (M85): pairs of people only. Its own cache key, so v1's list and key are
 * as they were.
 */
const readSuggestedPeople = cachePerRelease(
  async (releaseNumber: number): Promise<SuggestedWeaves> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getSuggestedWeaves(deps, release, ['person']);
  },
  ['suggested-weaves', 'people', 'v1'],
);

/** The suggested weaves of the release with that number; one that is not published is `not_found`. */
export const getReleaseSuggestedWeaves = (releaseNumber: number): Promise<SuggestedWeaves> =>
  readSuggested(releaseNumber);

/** The suggested weaves of the live release, or `null` before the first release is published. */
export const getCurrentSuggestedWeaves = (): Promise<SuggestedWeaves | null> =>
  orNull(async () => readSuggested((await getCurrentReleaseNumber()).release));

/** Weave v2's suggested weaves, people only, of the release with that number. */
export const getReleaseSuggestedPeopleWeaves = (releaseNumber: number): Promise<SuggestedWeaves> =>
  readSuggestedPeople(releaseNumber);
