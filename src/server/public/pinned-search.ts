import 'server-only';

import { normalizeSearchText } from '@/shared/helpers';
import type { SearchResponse } from '@/shared/model';

import { cachePerRelease } from './cache-per-release';
import { pinnedRelease } from './deps';
import { getSearch } from './search';

/**
 * The answer to a search in one release, kept per release number and normalized text. A
 * published release never changes, so there is nothing to purge: a new release has a new number.
 */
const readSearch = cachePerRelease(
  async (releaseNumber: number, text: string): Promise<SearchResponse> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getSearch(deps, release, text);
  },
  ['search'],
);

/**
 * What `/r/{release}/search?q=` shows. Spellings that fold to the same text ("ʿAlī", "ali") are
 * one entry, and the answer is read for that text, so its links carry the folded text, which
 * highlights the same matches. A release that is not published is `not_found`.
 */
export function getPinnedSearch(releaseNumber: number, text: string): Promise<SearchResponse> {
  return readSearch(releaseNumber, normalizeSearchText(text));
}
