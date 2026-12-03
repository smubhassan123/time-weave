import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';

import type { PublicDeps } from './deps';
import { lifeTabs, releasedLives } from './home';
import type { HomeTab } from './home';

/** What the page of all lives shows of one release (W1's "All lives"). */
export interface Lives {
  readonly release: number;
  /** Every life, a tab for each kind that has any. */
  readonly tabs: readonly HomeTab[];
}

/** Every life of the release as a card, the same cards as the home page's, with none left out. */
export async function getLives(deps: PublicDeps, release: PublishedRelease): Promise<Lives> {
  const { entities, counts } = await releasedLives(deps, release);
  return {
    release: release.number,
    tabs: await lifeTabs(deps, release, entities, counts, Infinity),
  };
}
