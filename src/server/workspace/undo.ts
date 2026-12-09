import 'server-only';

import type { z } from 'zod';

import { RepoError } from '@/server/repo';
import { changedRecordSchema, readinessChangeSchema, undoRequestSchema } from '@/shared/model';
import type { ChangedRecord } from '@/shared/model';

import { archiveOne } from './archive';
import type { WorkspaceDeps } from './deps';
import {
  applyDraft,
  archiveStep,
  createDraft,
  keyOf,
  readinessRow,
  readinessStep,
  reject,
} from './draft';
import type { Draft, EditResult } from './draft';
import { WorkspaceEditError } from './errors';
import { preloadChanges, preloadReadiness } from './preload';
import { copyForward, sameContent, snapshot, unarchive } from './restore';

/**
 * Undo (plan 7.3): a new edit that puts back what an earlier edit changed, record by record.
 * It never deletes history.
 *
 * - A revised record gets a new revision that copies the revision before the one the edit
 *   wrote, children included.
 * - A created record is archived, and an unarchived one is archived again, with the redirect
 *   it had (same checks as any archive: nothing is cascaded).
 * - An archived record is unarchived, and its redirect is cleared.
 * - Readiness flags go back to what they were.
 *
 * It is refused, with every reason listed, when a later edit changed one of the records: the
 * author undoes the later edit first. "Changed" means its content or archive state differs
 * from what the edit wrote, so undoing two edits in turn, newest first, works. An edit that
 * was already undone cannot be undone twice; undoing the undo is how to redo.
 */

function readLog<T>(schema: z.ZodType<T>, value: unknown, editId: string, column: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new RepoError(
      'invalid_data',
      { table: 'workspace_edits', operation: 'undo' },
      `cannot read ${column} of edit ${editId}: ${parsed.error.message}`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
}

/** Whether a record is as the edit left it: same archive state, same content. */
async function checkUnchanged(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id, revision } = change;
  const identity = await draft.access[type].identity(id);
  const current = await draft.access[type].current(id);
  if (identity === null || current === null) {
    reject(draft, 'not_found', type, id, 'no longer exists');
    return;
  }
  const wasArchivedByEdit = change.change === 'archived';
  if ((identity.archived_at !== null) !== wasArchivedByEdit) {
    reject(
      draft,
      'refused',
      type,
      id,
      `was ${wasArchivedByEdit ? 'unarchived' : 'archived'} after this edit: undo the later edit first`,
    );
    return;
  }
  if (current.revision === revision) {
    return;
  }
  const written = await snapshot(draft, type, id, revision);
  const latest = await snapshot(draft, type, id, current.revision);
  if (written === null || latest === null || !sameContent(written, latest)) {
    reject(
      draft,
      'refused',
      type,
      id,
      `was changed after this edit (it is at revision ${String(current.revision)}): undo the later edit first`,
    );
  }
}

async function archiveAgain(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id, revision, redirectTo } = change;
  if (type === 'entity' || type === 'event') {
    await archiveOne(draft, type, id, redirectTo);
  } else {
    archiveStep(draft, type, id, revision);
  }
}

/**
 * Undoes the edit `editId`. Returns the new edit, whose `undoes_edit_id` is `editId`.
 * Changes are reversed newest first; archiving comes last, so it sees what the rest restores.
 */
export async function undoEdit(deps: WorkspaceDeps, input: unknown): Promise<EditResult> {
  const parsed = undoRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new WorkspaceEditError(
      'invalid',
      parsed.error.issues.map((issue) => ({
        type: 'edit',
        id: '',
        reason: `${issue.path.map(String).join('.')}: ${issue.message}`,
      })),
    );
  }
  const { editId } = parsed.data;
  const { workspaceEdits } = deps.repos;
  const edit = await workspaceEdits.get(editId);
  if (edit === null) {
    throw new WorkspaceEditError('not_found', [
      { type: 'edit', id: editId, reason: 'does not exist' },
    ]);
  }
  const undone = await workspaceEdits.findUndoOf(editId);
  if (undone !== null) {
    throw new WorkspaceEditError('refused', [
      {
        type: 'edit',
        id: editId,
        reason: `was already undone by edit ${undone.id}; undo that edit to redo it`,
      },
    ]);
  }

  const changes = [
    ...readLog(changedRecordSchema.array(), edit.changed_records, editId, 'changed_records'),
  ].reverse();
  const flags = [
    ...readLog(readinessChangeSchema.array(), edit.readiness_changes, editId, 'readiness_changes'),
  ].reverse();
  const draft = createDraft(deps);
  for (const change of changes) {
    draft.touched.add(keyOf(change.type, change.id));
  }
  await preloadChanges(draft, changes);
  for (const change of changes) {
    await checkUnchanged(draft, change);
  }
  await preloadReadiness(draft, flags);
  for (const flag of flags) {
    const found = await readinessRow(draft, flag.type, flag.id);
    if (found?.readiness !== flag.to) {
      reject(
        draft,
        'refused',
        flag.type,
        flag.id,
        'had its readiness changed after this edit: undo the later edit first',
      );
    } else {
      readinessStep(draft, flag.type, flag.id, found.readiness, flag.from);
    }
  }
  if (draft.failure !== null) {
    throw new WorkspaceEditError(draft.failure, draft.problems);
  }

  for (const change of changes) {
    if (change.change === 'revised' || change.change === 'restored') {
      await copyForward(draft, change.type, change.id, change.revision - 1);
    } else if (change.change === 'archived') {
      await unarchive(draft, change);
    }
  }
  for (const change of changes) {
    if (change.change === 'created' || change.change === 'unarchived') {
      await archiveAgain(draft, change);
    }
  }
  return applyDraft(draft, parsed.data.summary ?? `Undo: ${edit.summary}`, editId);
}
