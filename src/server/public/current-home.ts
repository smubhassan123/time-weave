import 'server-only';

import { unstable_cache } from 'next/cache';

import { toAppError } from '@/server/http';

import { pinnedRelease } from './deps';
import { getHome } from './home';
import type { Home } from './home';
import { getCurrentReleaseNumber } from './release';

/**
 * The home page's data for one release, kept per release number. A published release never
 * changes, so there is nothing to purge: a new release has a new number and a new entry.
 */
const readHome = unstable_cache(
  async (releaseNumber: number): Promise<Home> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getHome(deps, release);
  },
  ['home'],
);

/** The home page's data for the live release, or `null` before the first release is published. */
export async function getCurrentHome(): Promise<Home | null> {
  try {
    const { release } = await getCurrentReleaseNumber();
    return await readHome(release);
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      return null;
    }
    throw error;
  }
}
