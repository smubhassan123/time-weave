import 'server-only';

import { revalidateTag } from 'next/cache';

/**
 * The cache tag of every response that is not keyed by release: `/releases/current`, the one
 * public route whose answer changes on a publish (ADR 0001; `cache-headers.ts`). The public
 * read API (M32) tags that read with this constant. Release-keyed routes never change, so
 * they need no purge.
 */
export const CURRENT_RELEASE_CACHE_TAG = 'current-release';

/**
 * Plan 7.5 step 8: drops what is cached for the release-independent routes, so the next
 * request after a publish reads the new pointer. `{ expire: 0 }` serves no stale answer: this
 * runs in a route handler, where `updateTag` is not available.
 */
export function purgeCurrentReleaseCache(): void {
  revalidateTag(CURRENT_RELEASE_CACHE_TAG, { expire: 0 });
}
