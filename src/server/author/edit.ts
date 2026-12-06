import 'server-only';

import { checkWorkspace } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { saveEdit } from '@/server/workspace';
import type { EditResponse, EditSaved, WorkspaceEdit } from '@/shared/model';

/**
 * Saves the batch (plan 7.3) and says what it wrote, without the workspace check. The workspace
 * screen asks for no check here: it reads one again when it refreshes. A refused edit throws
 * `WorkspaceEditError`, which the route wrapper maps. The import and "Mark all ready" save
 * their one edit this way.
 */
export async function saveEditWithoutCheck(
  repos: Repositories,
  edit: WorkspaceEdit,
): Promise<EditSaved> {
  // The audit timestamp of the edit's log entry, the one place the service reads the clock.
  const saved = await saveEdit({ repos, now: () => new Date().toISOString() }, edit);
  const { editId, changedRecords, readinessChanges } = saved;
  return {
    edit: { editId, changedRecords: [...changedRecords], readinessChanges: [...readinessChanges] },
  };
}

/**
 * Saves the batch and answers with the workspace check (plan 7.2) of the workspace as it now
 * stands. The save never depends on the check: a contradiction is a finding, not a refusal.
 */
export async function saveEditFrom(
  repos: Repositories,
  edit: WorkspaceEdit,
): Promise<EditResponse> {
  return { ...(await saveEditWithoutCheck(repos, edit)), check: await checkWorkspace(repos) };
}

/** `POST /author/edits`. */
export function saveAuthorEdit(db: SessionClient, edit: WorkspaceEdit): Promise<EditResponse> {
  return saveEditFrom(createRepositories(db), edit);
}
