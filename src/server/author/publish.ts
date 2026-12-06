import 'server-only';

import { serverEnv } from '@/server/env';
import { warmRelease } from '@/server/public/warm-release';
import { publish, publishLimits, purgeCurrentReleaseCache } from '@/server/release';
import { createRepositories, createServiceRoleArtifactRepo } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import type { PublishRequest } from '@/shared/model';

/**
 * `POST /author/releases`: publishes the ready items of the workspace (plan 7.5). Everything is
 * written as the author through the session-bound repositories, except the graph artifacts,
 * which Storage accepts only from the service role (ADR 0004). Every expected ending is
 * returned, not thrown (see `PublishOutcome`). Once a release is live its first pages are warmed
 * (`warmRelease`).
 */
export async function publishAsAuthor(db: SessionClient, request: PublishRequest) {
  const repos = createRepositories(db);
  const outcome = await publish(
    {
      repos,
      artifacts: createServiceRoleArtifactRepo(),
      operations: repos.operations,
      siteState: repos.siteState,
      limits: publishLimits(serverEnv()),
      purgeCache: purgeCurrentReleaseCache,
      now: Date.now,
    },
    { notes: request.notes ?? null },
  );
  if (outcome.status === 'published') {
    // The release is live: read what a first visitor opens, so it is kept before they ask. It
    // runs in this request, within its own time budget, and never changes the outcome.
    await warmRelease(outcome.number);
  }
  return outcome;
}
