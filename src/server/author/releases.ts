import 'server-only';

import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { releasesResponseSchema } from '@/shared/model';
import type { ReleasesResponse } from '@/shared/model';

/** `GET /author/releases`: the published releases with their notes, newest first. */
export async function listPublishedReleases(db: SessionClient): Promise<ReleasesResponse> {
  const releases = await createRepositories(db).releases.list({ published: true });
  return releasesResponseSchema.parse({
    releases: releases.map((release) => ({
      id: release.id,
      number: release.number,
      notes: release.notes,
      publishedAt: release.published_at,
    })),
  });
}
