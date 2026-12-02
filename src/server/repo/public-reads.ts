import 'server-only';

import { serviceRoleClient } from '@/server/supabase/service-role-client';

import { createArtifactRepo } from './artifacts';
import type { Db } from './db';
import { createPublicContentRepo } from './public-content';
import { getCurrentRelease, getPublishedRelease } from './public-release';
import { createPublicTimingRepo } from './public-timing';

/**
 * Everything the public read API reads, over one client (ADR 0004): releases, authored content,
 * timing results, and the stored graphs. A test passes a mocked client to `createPublicRepos`.
 */
export function createPublicRepos(db: Db) {
  return {
    release: (number: number) => getPublishedRelease(db, number),
    currentRelease: () => getCurrentRelease(db),
    content: createPublicContentRepo(db),
    timing: createPublicTimingRepo(db),
    artifacts: createArtifactRepo(db),
  };
}

export type PublicRepos = ReturnType<typeof createPublicRepos>;

/**
 * The repositories of the running app: the one place that hands the service-role client to the
 * public repositories (ADR 0004, rule 1). Route handlers and services call this, never the
 * client.
 */
export function publicRepos(): PublicRepos {
  return createPublicRepos(serviceRoleClient());
}
