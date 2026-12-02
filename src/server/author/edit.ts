import 'server-only';

import { checkWorkspace } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { saveEdit } from '@/server/workspace';
import type { EditResponse, WorkspaceEdit } from '@/shared/model';

/**
 * `POST /author/edits`: saves the batch (plan 7.3) and answers with the workspace check
 * (plan 7.2) of the workspace as it now stands. The save never depends on the check: a
 * contradiction is a finding, not a refusal. A refused edit throws `WorkspaceEditError`, which
 * the route wrapper maps.
 */
export async function saveAuthorEdit(
  db: SessionClient,
  edit: WorkspaceEdit,
): Promise<EditResponse> {
  const repos = createRepositories(db);
  // The audit timestamp of the edit's log entry, the one place the service reads the clock.
  const saved = await saveEdit({ repos, now: () => new Date().toISOString() }, edit);
  const { editId, changedRecords, readinessChanges } = saved;
  return {
    edit: { editId, changedRecords: [...changedRecords], readinessChanges: [...readinessChanges] },
    check: await checkWorkspace(repos),
  };
}
