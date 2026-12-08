import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';
import { PREVIEW_RELEASE } from '@/shared/model';

/**
 * `cachePerDeploy` for a read whose first argument is the number of a release. A published
 * release never changes, so its answer is kept; the author's preview is the workspace as it
 * stands, built for one signed-in author, so it is read every time and never put in the data
 * cache (M70). The other arguments are the read's own.
 */
export function cachePerRelease<Rest extends unknown[], Result>(
  read: (releaseNumber: number, ...rest: Rest) => Promise<Result>,
  keyParts: string[],
  options?: { tags?: string[] },
): (releaseNumber: number, ...rest: Rest) => Promise<Result> {
  const cached = cachePerDeploy(read, keyParts, options);
  return (releaseNumber, ...rest) =>
    releaseNumber === PREVIEW_RELEASE
      ? read(releaseNumber, ...rest)
      : cached(releaseNumber, ...rest);
}
