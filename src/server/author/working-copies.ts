import 'server-only';

import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import type { WorkingCopyRequest, WorkingCopySaved } from '@/shared/model';

/**
 * `PUT /author/working-copies`: keeps the text of one field of one record so nothing is lost if
 * the tab closes (plan 7.9). It replaces the copy that was there and writes no version: a
 * version is only written by an edit. The route has already checked the document against the
 * field's schema.
 */
export async function saveAuthorWorkingCopy(
  db: SessionClient,
  request: WorkingCopyRequest,
): Promise<WorkingCopySaved> {
  const saved = await createRepositories(db).workingCopies.save({
    target_type: request.targetType,
    target_id: request.targetId,
    field: request.field,
    doc: request.value.doc,
    schema_version: request.value.schemaVersion,
    base_revision: request.baseRevision,
    // The audit timestamp: the copy says when it was last kept.
    updated_at: new Date().toISOString(),
  });
  return { updatedAt: saved.updated_at };
}
