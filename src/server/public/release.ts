import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';
import { CURRENT_RELEASE_CACHE_TAG } from '@/server/release/purge';
import { publicRepos } from '@/server/repo/public-reads';
import type { CurrentReleaseResponse } from '@/shared/model';

/**
 * `GET /releases/current`: the number of the live release. It is the one public read whose
 * answer changes, so it is cached under `CURRENT_RELEASE_CACHE_TAG` and a publish purges it
 * (plan 7.5 step 8). An error (no release yet) is not cached.
 */
const readCurrent = cachePerDeploy(
  async (): Promise<CurrentReleaseResponse> => ({
    release: (await publicRepos().currentRelease()).number,
  }),
  ['current-release'],
  { tags: [CURRENT_RELEASE_CACHE_TAG] },
);

export function getCurrentReleaseNumber(): Promise<CurrentReleaseResponse> {
  return readCurrent();
}
