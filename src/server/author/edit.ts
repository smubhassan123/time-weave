import 'server-only';

import { logMetric } from '@/server/helpers/log-metric';
import { createStageTimer } from '@/server/helpers/stage-timer';
import type { StageTimer } from '@/server/helpers/stage-timer';
import { checkOfPlan, planRelease } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { saveEdit } from '@/server/workspace';
import type { EditResponse, EditSaved, EditQuery, WorkspaceEdit } from '@/shared/model';

import { boundsOfPlan } from './bounds';
import { eventOrderOfPlan } from './event-order';

/**
 * Saves the batch (plan 7.3) and says what it wrote, without the workspace check. The workspace
 * screen's Draft/Ready toggle saves this way (`POST /author/edits/unchecked`): it reads a check
 * when it refreshes. A refused edit throws `WorkspaceEditError`, which the route wrapper maps.
 * The import and "Mark all ready" save their one edit this way too.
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
 * With `bounds` (an editor that shows an event's dates) or `order` (one that shows how its order
 * was worked out) the answer also says what the rules solve that event to, or how they order it,
 * read from the same plan as the check, so one save runs one plan (M74).
 */
export async function saveEditFrom(
  repos: Repositories,
  edit: WorkspaceEdit,
  options: EditQuery & { readonly timer?: StageTimer } = {},
): Promise<EditResponse> {
  const { bounds, order, timer = createStageTimer() } = options;
  const saved = await timer.time('save', () => saveEditWithoutCheck(repos, edit));
  const plan = await planRelease(repos, undefined, { timer });
  return {
    ...saved,
    check: checkOfPlan(plan),
    ...(bounds === undefined ? {} : { bounds: boundsOfPlan(plan, bounds) }),
    ...(order === undefined ? {} : { order: eventOrderOfPlan(plan, order) }),
  };
}

/** `POST /author/edits`. */
export async function saveAuthorEdit(
  db: SessionClient,
  edit: WorkspaceEdit,
  query: EditQuery,
  timer: StageTimer,
): Promise<EditResponse> {
  const response = await saveEditFrom(createRepositories(db), edit, { ...query, timer });
  logMetric('author_save', {
    checked: true,
    bounds: query.bounds !== undefined,
    order: query.order !== undefined,
    ...timer.fields(),
  });
  return response;
}

/** `POST /author/edits/unchecked`. */
export async function saveAuthorEditUnchecked(
  db: SessionClient,
  edit: WorkspaceEdit,
  timer: StageTimer,
): Promise<EditSaved> {
  const saved = await timer.time('save', () => saveEditWithoutCheck(createRepositories(db), edit));
  logMetric('author_save', { checked: false, bounds: false, order: false, ...timer.fields() });
  return saved;
}
