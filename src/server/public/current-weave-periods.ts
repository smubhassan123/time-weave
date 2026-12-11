import 'server-only';

import { cachePerRelease } from './cache-per-release';
import { getReleaseTimeline } from './current-release-timeline';
import { pinnedRelease } from './deps';
import { getWeavePeriods } from './weave-periods';
import type { WeavePeriods } from './weave-periods';

/** The periods of one release, kept per release number: its periods, counted from the release's timeline. */
const readPeriods = cachePerRelease(
  async (releaseNumber: number): Promise<WeavePeriods> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getWeavePeriods(deps, release, await getReleaseTimeline(releaseNumber));
  },
  ['weave-periods', 'v2'],
);

/** The periods of the release with that number; one that is not published is `not_found`. */
export const getReleaseWeavePeriods = (releaseNumber: number): Promise<WeavePeriods> =>
  readPeriods(releaseNumber);
