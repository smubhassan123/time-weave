import 'server-only';

import { block, entityBlockers, eventBlockers, staleReferences } from './blockers';
import type { Blockers } from './blockers';
import type { DeleteDeps } from './deps';
import { createDraft, keyOf } from './draft';
import type { Draft } from './draft';
import { WorkspaceEditError } from './errors';
import type { Problem } from './errors';

/**
 * Deleting an entity for good, with its lifespan event (the author's call for a record made by
 * mistake; archiving is the normal way to retire one). It cannot be undone, so it is refused,
 * with every reason listed, while anything else could still need it:
 *
 * - a kept release holds the entity, its lifespan, or anything deleted with them: archive it,
 *   publish, and delete it once the older releases are pruned (release snapshots never change);
 * - another entity or event was archived as a duplicate that redirects to it;
 * - the same things that stop archiving it: an active participation, a reading path or featured
 *   comparison that follows it, a passage that links its lifespan, a rule that ties its lifespan
 *   to another event;
 * - an older revision of a reading path, featured comparison, passage, or rule that points at it:
 *   other items' history is not rewritten.
 *
 * Its own lifespan rules (those naming only the lifespan) go with it, and so do archived
 * participations and archived rules, which are history that nothing else depends on. The
 * database repeats these checks (`tw_delete_entity`) and removes everything in one transaction.
 * The workspace edit log is kept as it is, and the deletion is not recorded in it.
 */

/**
 * The rules that go with the lifespan: archived ones, and those whose current revision names
 * the lifespan and nothing else. They are marked changed, so they do not block, and returned.
 */
async function claimRules(draft: Draft, eventId: string): Promise<string[]> {
  const { timingRules } = draft.deps.repos;
  const ruleIds = [
    ...new Set((await timingRules.listVersionsReferencingEvent(eventId)).map((v) => v.rule_id)),
  ];
  const deleted: string[] = [];
  for (const ruleId of ruleIds) {
    const identity = await timingRules.get(ruleId);
    const current = await timingRules.getCurrent(ruleId);
    const namesOnlyLifespan =
      current !== null &&
      current.event_a_id === eventId &&
      (current.event_b_id === null || current.event_b_id === eventId);
    if ((identity !== null && identity.archived_at !== null) || namesOnlyLifespan) {
      draft.touched.add(keyOf('timing_rule', ruleId));
      deleted.push(ruleId);
    }
  }
  return deleted;
}

/** The kept releases that hold the entity, its lifespan, or something deleted with them. */
async function releaseProblems(
  deps: DeleteDeps,
  entityId: string,
  eventId: string,
  ruleIds: readonly string[],
): Promise<Problem[]> {
  const { participations, releases } = deps.repos;
  const options = { includeArchived: true };
  const participationIds = new Set(
    [
      ...(await participations.listByEntity(entityId, options)),
      ...(await participations.listByEvent(eventId, options)),
    ].map((participation) => participation.id),
  );
  const holding = await releases.listHolding([
    { type: 'entity', id: entityId },
    { type: 'event', id: eventId },
    ...[...participationIds].map((id) => ({ type: 'participation' as const, id })),
    ...ruleIds.map((id) => ({ type: 'timing_rule' as const, id })),
  ]);
  return [...holding]
    .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity))
    .map((release) => ({
      type: 'release',
      id: release.id,
      reason: `${release.number === null ? 'is an unpublished release' : `is release ${String(release.number)}`} that holds this entity: archive the entity and publish, then delete it once the older releases are pruned`,
    }));
}

/** The duplicates archived into the entity or its lifespan, so that their links lead to it. */
async function redirectProblems(
  deps: DeleteDeps,
  entityId: string,
  eventId: string,
): Promise<Problem[]> {
  const { entities, events } = deps.repos;
  const reason =
    'is archived as a duplicate that redirects here (delete it first, or undo archiving it)';
  return [
    ...(await entities.listRedirectingTo(entityId)).map(({ id }): Problem => ({
      type: 'entity',
      id,
      reason,
    })),
    ...(await events.listRedirectingTo(eventId)).map(({ id }): Problem => ({
      type: 'event',
      id,
      reason,
    })),
  ];
}

/**
 * Deletes the entity and its lifespan event for good. Throws `WorkspaceEditError` (`not_found`,
 * or `refused` with every problem) and writes nothing when it is refused.
 */
export async function deleteEntity(deps: DeleteDeps, entityId: string): Promise<void> {
  const entity = await deps.repos.entities.get(entityId);
  if (entity === null) {
    throw new WorkspaceEditError('not_found', [
      { type: 'entity', id: entityId, reason: 'does not exist' },
    ]);
  }
  const eventId = entity.lifespan_event_id;
  const draft = createDraft(deps);
  const ruleIds = await claimRules(draft, eventId);

  const live: Blockers = new Map();
  for (const found of [
    await entityBlockers(draft, entityId),
    await eventBlockers(draft, eventId),
  ]) {
    for (const problem of found.values()) {
      block(live, problem);
    }
  }
  const problems = [
    ...(await releaseProblems(deps, entityId, eventId, ruleIds)),
    ...(await redirectProblems(deps, entityId, eventId)),
    ...live.values(),
    ...(await staleReferences(draft, entityId, eventId)),
  ];
  if (problems.length > 0) {
    throw new WorkspaceEditError(
      'refused',
      problems.map((problem) => ({
        ...problem,
        reason: `${problem.reason}; blocks deleting entity ${entityId}`,
      })),
    );
  }
  await deps.repos.entities.deletePermanently(entityId);
}
