import 'server-only';

import type { RecordType } from '@/shared/model';

import { archiveStep, keyOf, reject, touch } from './draft';
import type { Draft } from './draft';
import type { Problem } from './errors';

/**
 * Archiving (plan 7.7). An entity or event is archived only when nothing still depends on it:
 * no active participation, no current reading path, featured comparison, or passage link, no active rule. Nothing is cascaded and no
 * constraint is discarded, so the author removes those first (in the same edit or an earlier
 * one). Everything that stands in the way is reported together.
 *
 * "Stands in the way" is judged on the current state, except for the records this edit changes
 * (`touched`): their new state is described by the edit itself, so a participation or rule
 * this edit removes does not block, and anything this edit points at does (`referenced`).
 */

type Blockers = Map<string, Problem>;

function block(found: Blockers, problem: Problem): void {
  found.set(`${problem.type}:${problem.id}`, problem);
}

/** Whether one revision of a rule, reading path, featured comparison, or passage is what a reader of the workspace sees now. */
async function isLive(
  draft: Draft,
  type: 'timing_rule' | 'reading_path' | 'featured_comparison' | 'passage',
  id: string,
  revision: number,
): Promise<boolean> {
  if (draft.touched.has(keyOf(type, id))) {
    return false;
  }
  const identity = await draft.access[type].identity(id);
  const current = await draft.access[type].current(id);
  return identity !== null && identity.archived_at === null && current?.revision === revision;
}

function participationBlockers(
  draft: Draft,
  found: Blockers,
  list: readonly { readonly id: string }[],
): void {
  for (const participation of list) {
    if (!draft.touched.has(keyOf('participation', participation.id))) {
      block(found, {
        type: 'participation',
        id: participation.id,
        reason: 'is an active participation (remove it first)',
      });
    }
  }
}

function referencedBlocker(draft: Draft, found: Blockers, type: RecordType, id: string): void {
  if (draft.referenced.has(keyOf(type, id))) {
    block(found, { type, id, reason: 'another change in this edit points at it' });
  }
}

async function eventBlockers(draft: Draft, eventId: string): Promise<Blockers> {
  const { participations, passages, readingPaths, timingRules } = draft.deps.repos;
  const found: Blockers = new Map();
  participationBlockers(draft, found, await participations.listByEvent(eventId));
  for (const link of await passages.listLinksReferencingEvent(eventId)) {
    if (await isLive(draft, 'passage', link.passage_id, link.passage_revision)) {
      block(found, {
        type: 'passage',
        id: link.passage_id,
        reason: 'has this event as a link in its current revision',
      });
    }
  }
  for (const item of await readingPaths.listItemsReferencingEvent(eventId)) {
    if (await isLive(draft, 'reading_path', item.path_id, item.revision)) {
      block(found, {
        type: 'reading_path',
        id: item.path_id,
        reason: 'has this event as an item in its current revision',
      });
    }
  }
  for (const version of await timingRules.listVersionsReferencingEvent(eventId)) {
    if (await isLive(draft, 'timing_rule', version.rule_id, version.revision)) {
      const side = version.event_a_id === eventId ? 'A' : 'B';
      block(found, {
        type: 'timing_rule',
        id: version.rule_id,
        reason: `is an active rule with this event as event ${side} (remove or replace the rule first)`,
      });
    }
  }
  referencedBlocker(draft, found, 'event', eventId);
  return found;
}

async function entityBlockers(draft: Draft, entityId: string): Promise<Blockers> {
  const { participations, readingPaths, featuredComparisons } = draft.deps.repos;
  const found: Blockers = new Map();
  participationBlockers(draft, found, await participations.listByEntity(entityId));
  for (const version of await readingPaths.listVersionsWithPerspective(entityId)) {
    if (await isLive(draft, 'reading_path', version.path_id, version.revision)) {
      block(found, {
        type: 'reading_path',
        id: version.path_id,
        reason: 'has this entity as its perspective',
      });
    }
  }
  for (const item of await readingPaths.listItemsWithPerspective(entityId)) {
    if (await isLive(draft, 'reading_path', item.path_id, item.revision)) {
      block(found, {
        type: 'reading_path',
        id: item.path_id,
        reason: 'has an item with this entity as its perspective',
      });
    }
  }
  for (const version of await featuredComparisons.listVersionsWithEntity(entityId)) {
    if (
      await isLive(draft, 'featured_comparison', version.featured_comparison_id, version.revision)
    ) {
      block(found, {
        type: 'featured_comparison',
        id: version.featured_comparison_id,
        reason: 'has this entity as one of its lives',
      });
    }
  }
  referencedBlocker(draft, found, 'entity', entityId);
  return found;
}

/**
 * A duplicate's redirect target: another item of the same kind (and entity type), not archived
 * and not archived by this edit.
 */
async function checkRedirect(
  draft: Draft,
  type: 'entity' | 'event',
  id: string,
  redirectTo: string,
): Promise<void> {
  const { entities, events } = draft.deps.repos;
  const fail = (reason: string) => {
    reject(draft, 'invalid', type, id, `cannot redirect to ${redirectTo}: ${reason}`);
  };
  if (redirectTo === id) {
    fail('an item is not its own duplicate');
    return;
  }
  const own = type === 'entity' ? await entities.get(id) : null;
  const target = type === 'entity' ? await entities.get(redirectTo) : await events.get(redirectTo);
  if (target === null) {
    fail(`no such ${type}`);
  } else if (target.archived_at !== null || draft.archiving.has(keyOf(type, redirectTo))) {
    fail('it is archived');
  } else if (own !== null && 'entity_type' in target && target.entity_type !== own.entity_type) {
    fail('it has another entity type');
  }
}

/**
 * Archives an entity or event on its own, checking what depends on it. The caller has already
 * marked it as changed by this edit.
 */
export async function archiveOne(
  draft: Draft,
  type: 'entity' | 'event',
  id: string,
  redirectTo: string | undefined,
): Promise<void> {
  const { entities, events } = draft.deps.repos;
  const identity = type === 'entity' ? await entities.get(id) : await events.get(id);
  if (identity === null) {
    reject(draft, 'not_found', type, id, 'does not exist');
    return;
  }
  if (identity.archived_at !== null) {
    reject(draft, 'refused', type, id, 'is already archived');
    return;
  }
  const blockers =
    type === 'entity' ? await entityBlockers(draft, id) : await eventBlockers(draft, id);
  for (const problem of blockers.values()) {
    reject(
      draft,
      'refused',
      problem.type,
      problem.id,
      `${problem.reason}; blocks archiving ${type} ${id}`,
    );
  }
  if (redirectTo !== undefined) {
    await checkRedirect(draft, type, id, redirectTo);
  }
  const current = await draft.access[type].current(id);
  const archivedAt = draft.deps.now();
  if (type === 'entity') {
    draft.steps.push({
      op: 'update',
      table: 'entities',
      id,
      set: {
        archived_at: archivedAt,
        ...(redirectTo === undefined ? {} : { redirect_to_entity_id: redirectTo }),
      },
    });
  } else {
    draft.steps.push({
      op: 'update',
      table: 'events',
      id,
      set: {
        archived_at: archivedAt,
        ...(redirectTo === undefined ? {} : { redirect_to_event_id: redirectTo }),
      },
    });
  }
  draft.changes.push({
    type,
    id,
    revision: current?.revision ?? 1,
    change: 'archived',
    ...(redirectTo === undefined ? {} : { redirectTo }),
  });
}

/**
 * Archives an entity together with its lifespan event, which has no life of its own. The
 * lifespan's rules and participations count as blockers too: no constraint is silently
 * discarded.
 */
export async function archiveEntity(
  draft: Draft,
  id: string,
  redirectTo: string | undefined,
): Promise<void> {
  const entity = await draft.deps.repos.entities.get(id);
  if (touch(draft, 'entity', id)) {
    await archiveOne(draft, 'entity', id, redirectTo);
  }
  if (entity !== null && touch(draft, 'event', entity.lifespan_event_id)) {
    await archiveOne(draft, 'event', entity.lifespan_event_id, undefined);
  }
}

/** Archives an event that is not a lifespan. */
export async function archiveEvent(
  draft: Draft,
  id: string,
  redirectTo: string | undefined,
): Promise<void> {
  const event = await draft.deps.repos.events.get(id);
  if (event !== null && event.owner_entity_id !== null) {
    reject(
      draft,
      'refused',
      'event',
      id,
      'is the lifespan of an entity: archive the entity instead',
    );
    return;
  }
  if (touch(draft, 'event', id)) {
    await archiveOne(draft, 'event', id, redirectTo);
  }
}

/**
 * Archives a reading path, featured comparison, passage, or source. Nothing blocks it, so there is
 * nothing to check but that it exists and is not archived already. A source that is still cited
 * is not dropped from what cites it: the check reports each citation of an archived source (plan
 * 1.5 invariant 7), and the author removes it or undoes the archive.
 */
export async function archiveItem(
  draft: Draft,
  type: 'reading_path' | 'featured_comparison' | 'source' | 'passage',
  id: string,
): Promise<void> {
  if (!touch(draft, type, id)) {
    return;
  }
  const identity = await draft.access[type].identity(id);
  if (identity === null) {
    reject(draft, 'not_found', type, id, 'does not exist');
  } else if (identity.archived_at !== null) {
    reject(draft, 'refused', type, id, 'is already archived');
  } else {
    archiveStep(draft, type, id, (await draft.access[type].current(id))?.revision ?? 1);
  }
}
