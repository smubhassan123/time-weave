import 'server-only';

import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { releasesResponseSchema } from '@/shared/model';
import type { ReleasesResponse } from '@/shared/model';

/** The repository method the release list reads. */
export interface ReleaseListRepos {
  readonly releases: Pick<Repositories['releases'], 'list'>;
}

/** The published releases with their notes, newest first. */
export async function releasesFrom(repos: ReleaseListRepos): Promise<ReleasesResponse> {
  const releases = await repos.releases.list({ published: true });
  return releasesResponseSchema.parse({
    releases: releases.map((release) => ({
      id: release.id,
      number: release.number,
      notes: release.notes,
      publishedAt: release.published_at,
    })),
  });
}

/** `GET /author/releases`: the published releases with their notes, newest first. */
export function listPublishedReleases(db: SessionClient): Promise<ReleasesResponse> {
  return releasesFrom(createRepositories(db));
}
