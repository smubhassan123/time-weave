import 'server-only';

/**
 * Cache-Control values for responses (plan section 9.1, "Release pinning").
 *
 * - Every read response is keyed by release ID and a release is immutable, so a release-keyed
 *   URL never changes: browsers and the Vercel CDN keep it for a year and never revalidate.
 * - `/releases/current` is the one route whose answer changes (on publish). Browsers always
 *   revalidate (`max-age=0`), the CDN serves it for 60 seconds, and for five more minutes it
 *   may serve the old answer while it refreshes in the background. A reader fetches it once
 *   per session, so a publish shows up for new sessions within about a minute.
 * - Anything per-user or private (health, author routes) is never stored.
 *
 * `s-maxage` is stated on every public policy, so the CDN does not depend on how it treats
 * `max-age` for shared caches.
 */

const ONE_YEAR_SECONDS = '31536000';

export const CACHE_CONTROL = {
  /** A response keyed by release ID: it never changes. */
  releaseKeyed: `public, max-age=${ONE_YEAR_SECONDS}, s-maxage=${ONE_YEAR_SECONDS}, immutable`,
  /** The pointer to the latest release (`/releases/current`). */
  currentRelease: 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
  /** Never stored by browsers or shared caches. */
  noStore: 'no-store',
  /** The author's preview (M70): for one signed-in person only, and never stored by anything. */
  preview: 'private, no-store',
} as const;

export type CachePolicy = keyof typeof CACHE_CONTROL;

/** The `Cache-Control` header for a policy, ready to spread into a `Response` init. */
export function cacheHeaders(policy: CachePolicy): { 'Cache-Control': string } {
  return { 'Cache-Control': CACHE_CONTROL[policy] };
}
