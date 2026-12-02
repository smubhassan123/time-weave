import 'server-only';

import { AppError } from '@/server/http';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { publishOperationResponseSchema } from '@/shared/model';
import type { PublishOperationResponse } from '@/shared/model';

/** `GET /author/operations/{id}`: how far a publish got, or why it stopped. */
export async function getPublishOperation(
  db: SessionClient,
  id: string,
): Promise<PublishOperationResponse> {
  const operation = await createRepositories(db).operations.get(id);
  if (operation === null) {
    throw new AppError('not_found', 'There is no such publish.');
  }
  return publishOperationResponseSchema.parse({
    id: operation.id,
    kind: operation.kind,
    status: operation.status,
    failureReason: operation.failure_reason,
    report: operation.report,
    startedAt: operation.started_at,
    finishedAt: operation.finished_at,
    releaseId: operation.release_id,
    parentReleaseId: operation.parent_release_id,
    notes: operation.notes,
  });
}
