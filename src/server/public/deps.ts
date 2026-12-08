import 'server-only';

import { serverEnv } from '@/server/env';
import { deriveSigningKey } from '@/server/helpers/cursor';
import { previewRepos } from '@/server/preview';
import { publicRepos } from '@/server/repo/public-reads';
import type { PublicRepos } from '@/server/repo/public-reads';
import { PREVIEW_RELEASE } from '@/shared/model';

/** What every public read service takes: the repositories and the key that signs cursors. */
export interface PublicDeps {
  readonly repos: PublicRepos;
  readonly cursorKey: Buffer;
}

/** The cursor key comes from the service-role key, so it needs no variable of its own. */
const cursorKey = () => deriveSigningKey(serverEnv().supabaseServiceRoleKey, 'tw-cursor-v1');

export function publicDeps(): PublicDeps {
  return { repos: publicRepos(), cursorKey: cursorKey() };
}

/**
 * What the pages and routes of `/r/{release}/…` read: the published releases' repositories, or,
 * for `PREVIEW_RELEASE`, the author's preview (M70), which is built only for the signed-in
 * author (a refusal otherwise) and is never cached (`cachePerRelease`). This and
 * `cachePerRelease` are the only two places that know the preview exists.
 */
export async function releaseDeps(releaseNumber: number): Promise<PublicDeps> {
  return releaseNumber === PREVIEW_RELEASE
    ? { repos: await previewRepos(), cursorKey: cursorKey() }
    : publicDeps();
}

/** The dependencies and the published release a `/r/{release}/…` route reads, or a 404. */
export async function pinnedRelease(releaseNumber: number) {
  const deps = await releaseDeps(releaseNumber);
  return { deps, release: await deps.repos.release(releaseNumber) };
}
