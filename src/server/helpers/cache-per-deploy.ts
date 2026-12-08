import 'server-only';

import { unstable_cache } from 'next/cache';

/**
 * `unstable_cache` with the deploy's commit in every key. A published release never changes, but
 * the shape the code builds from it can between deploys, and Vercel's data cache outlives a
 * deploy: without the commit a new deploy reads entries an older one wrote (M66 added the person
 * page's `years`, and cached person pages from before it crashed the page).
 */
export function cachePerDeploy<Args extends unknown[], Result>(
  read: (...args: Args) => Promise<Result>,
  keyParts: string[],
  options?: { tags?: string[] },
): (...args: Args) => Promise<Result> {
  return unstable_cache(read, [...keyParts, process.env.VERCEL_GIT_COMMIT_SHA ?? 'local'], options);
}
