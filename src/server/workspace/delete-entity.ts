import 'server-only';

import { RepoError } from '@/server/repo';

import type { DeleteDeps } from './deps';
import { WorkspaceEditError } from './errors';
import type { Problem } from './errors';

/**
 * Deleting an entity for good, with its lifespan event. It builds on archiving: only an archived
 * entity can be deleted, and archiving has already made sure nothing live depends on it (no active
 * participation, rule, path, comparison, or passage link). What is left to check is what archiving
 * keeps: a kept release that holds it (release snapshots never change, so it can be deleted once
 * the older releases are pruned) and the history of other items, which the database refuses to lose
 * through its foreign keys. The database function `tw_delete_entity` removes everything in one
 * transaction. It cannot be undone, and the workspace edit log is kept as it is.
 */
export async function deleteEntity(deps: DeleteDeps, entityId: string): Promise<void> {
  const { entities, releases } = deps.repos;
  const entity = await entities.get(entityId);
  const refuse = (problems: Problem[]) => new WorkspaceEditError('refused', problems);
  if (entity === null) {
    throw new WorkspaceEditError('not_found', [
      { type: 'entity', id: entityId, reason: 'does not exist' },
    ]);
  }
  if (entity.archived_at === null) {
    throw refuse([
      { type: 'entity', id: entityId, reason: 'It is not archived. Archive it first.' },
    ]);
  }
  const holding = await releases.listHolding([
    { type: 'entity', id: entityId },
    { type: 'event', id: entity.lifespan_event_id },
  ]);
  const [held] = holding;
  if (held !== undefined) {
    throw refuse([
      {
        type: 'release',
        id: held.id,
        reason:
          'A kept release still holds it. Publish without it, then delete it once the older releases are pruned.',
      },
    ]);
  }
  try {
    await entities.deletePermanently(entityId);
  } catch (error) {
    if (error instanceof RepoError && (error.kind === 'reference' || error.kind === 'immutable')) {
      throw refuse([
        {
          type: 'entity',
          id: entityId,
          reason:
            'The history of another item still refers to it: an archived duplicate that redirects here, or an earlier version of a reading path, rule, or passage.',
        },
      ]);
    }
    throw error;
  }
}
