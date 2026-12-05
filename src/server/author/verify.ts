import 'server-only';

import { verifyRelease } from '@/server/release';
import {
  createRepositories,
  createServiceRoleArtifactRepo,
  createServiceRoleAttachmentRepo,
} from '@/server/repo';
import { getPublishedRelease } from '@/server/repo/public-release';
import type { SessionClient } from '@/server/supabase/session-client';
import type { ReleaseVerification } from '@/shared/model';

/**
 * `GET /author/releases/{number}/verify`: whether the release can be rebuilt exactly from what
 * the database and Storage hold (the restore check, docs/operations.md). Everything is read as
 * the author through the session-bound repositories, except the files in Storage, which accept
 * only the service role (ADR 0004). Nothing is written.
 */
export function verifyAuthorRelease(
  db: SessionClient,
  number: number,
): Promise<ReleaseVerification> {
  return verifyRelease(
    {
      release: (releaseNumber) => getPublishedRelease(db, releaseNumber),
      repos: createRepositories(db),
      artifacts: createServiceRoleArtifactRepo(),
      files: createServiceRoleAttachmentRepo(),
    },
    number,
  );
}
