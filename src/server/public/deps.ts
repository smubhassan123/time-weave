import 'server-only';

import { serverEnv } from '@/server/env';
import { deriveSigningKey } from '@/server/helpers/cursor';
import { publicRepos } from '@/server/repo/public-reads';
import type { PublicRepos } from '@/server/repo/public-reads';

/** What every public read service takes: the repositories and the key that signs cursors. */
export interface PublicDeps {
  readonly repos: PublicRepos;
  readonly cursorKey: Buffer;
}

/** The cursor key comes from the service-role key, so it needs no variable of its own. */
export function publicDeps(): PublicDeps {
  return {
    repos: publicRepos(),
    cursorKey: deriveSigningKey(serverEnv().supabaseServiceRoleKey, 'tw-cursor-v1'),
  };
}

/** The dependencies and the published release a `/r/{release}/…` route reads, or a 404. */
export async function pinnedRelease(releaseNumber: number) {
  const deps = publicDeps();
  return { deps, release: await deps.repos.release(releaseNumber) };
}
