import 'server-only';

import { cachePerRelease } from './cache-per-release';
import { pinnedRelease } from './deps';
import { readReleaseTimeline } from './release-timeline';
import type { ReleaseTimeline } from './release-timeline';

/** The timeline of one release, kept per release number: the one read of its resolved events. */
const readTimeline = cachePerRelease(
  async (releaseNumber: number): Promise<ReleaseTimeline> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return readReleaseTimeline(deps, release);
  },
  ['release-timeline', 'v1'],
);

/** The timeline of the release with that number; one that is not published is `not_found`. */
export const getReleaseTimeline = (releaseNumber: number): Promise<ReleaseTimeline> =>
  readTimeline(releaseNumber);
