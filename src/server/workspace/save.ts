import 'server-only';

import { assertNever } from '@/shared/helpers';
import { workspaceEditSchema } from '@/shared/model';
import type { Operation } from '@/shared/model';

import type { WorkspaceDeps } from './deps';
import { applyDraft, createDraft, keyOf } from './draft';
import type { Draft, EditResult } from './draft';
import { WorkspaceEditError } from './errors';
import {
  archive,
  changeParticipationRole,
  createEntity,
  createEvent,
  createPassage,
  removeParticipation,
  removeRule,
  saveEntity,
  saveEvent,
  saveFeaturedComparison,
  saveParticipation,
  savePassage,
  savePassageLinks,
  savePlace,
  saveReadingPath,
  saveRule,
  saveSource,
  setReadiness,
} from './operations';
import { preloadEdit } from './preload';
import { revertToRelease } from './revert';

async function run(draft: Draft, op: Operation): Promise<void> {
  switch (op.op) {
    case 'create_entity':
      return createEntity(draft, op);
    case 'save_entity':
      return saveEntity(draft, op);
    case 'create_event':
      return createEvent(draft, op);
    case 'save_event':
      return saveEvent(draft, op);
    case 'save_participation':
      return saveParticipation(draft, op);
    case 'change_participation_role':
      return changeParticipationRole(draft, op);
    case 'remove_participation':
      return removeParticipation(draft, op);
    case 'save_rule':
      return saveRule(draft, op);
    case 'remove_rule':
      return removeRule(draft, op);
    case 'save_source':
      return saveSource(draft, op);
    case 'save_place':
      return savePlace(draft, op);
    case 'create_passage':
      return createPassage(draft, op);
    case 'save_passage':
      return savePassage(draft, op);
    case 'save_passage_links':
      return savePassageLinks(draft, op);
    case 'save_reading_path':
      return saveReadingPath(draft, op);
    case 'save_featured_comparison':
      return saveFeaturedComparison(draft, op);
    case 'set_readiness':
      return setReadiness(draft, op);
    case 'revert_to_release':
      await revertToRelease(draft, op);
      return;
    case 'archive':
      return archive(draft, op);
    default:
      return assertNever(op);
  }
}

/**
 * Saves a batch of edits as immutable versions plus one `workspace_edits` record, in one
 * transaction (plan 7.3). The input is parsed first. Every operation is checked against the
 * workspace and against the operations before it; if anything is wrong nothing is written and
 * the error lists every problem.
 *
 * Contradictions never block a save: this service does not run the timing engine, and a
 * rule is stored whatever it contradicts (plan 7.2). Archiving runs after the other
 * operations, so removing a rule and archiving its event in one edit works, and an edit that
 * archives an item and points at it is refused.
 */
export async function saveEdit(deps: WorkspaceDeps, input: unknown): Promise<EditResult> {
  const parsed = workspaceEditSchema.safeParse(input);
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
  const { summary, operations } = parsed.data;
  const draft = createDraft(deps);
  for (const op of operations) {
    if (op.op === 'archive') {
      draft.archiving.add(keyOf(op.type, op.id));
    }
  }
  // What the operations will read comes in bulk, not one request each (see `preload.ts`).
  await preloadEdit(draft, operations);
  for (const op of operations.filter((candidate) => candidate.op !== 'archive')) {
    await run(draft, op);
  }
  for (const op of operations.filter((candidate) => candidate.op === 'archive')) {
    await run(draft, op);
  }
  return applyDraft(draft, summary, null);
}
