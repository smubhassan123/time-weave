import 'server-only';

import type { RecordType } from '@/shared/model';

import { keyOf } from './draft';
import type { Draft } from './draft';
import type { Problem } from './errors';

/**
 * What still depends on an entity or an event (plan 7.7), shared by archiving and by deleting
 * an entity for good. "Depends" is judged on the current state, except for the records this
 * operation changes (`draft.touched`): their new state is described by the operation itself, so
 * a participation or rule it removes does not block, and anything it points at does
 * (`referenced`).
 */

export type Blockers = Map<string, Problem>;

export function block(found: Blockers, problem: Problem): void {
  found.set(`${problem.type}:${problem.id}`, problem);
}

type Versioned = 'timing_rule' | 'reading_path' | 'featured_comparison' | 'passage';

/** One revision of a rule, reading path, featured comparison, or passage that points at an entity or event. */
interface Reference {
  readonly type: Versioned;
  readonly id: string;
  readonly revision: number;
  /** Why it blocks while it is what the workspace shows now. */
  readonly reason: string;
  /** Why it blocks deleting, when it is not (an earlier revision, or the item is archived). */
  readonly held: string;
}

/** Whether one revision of a rule, reading path, featured comparison, or passage is what a reader of the workspace sees now. */
async function isLive(draft: Draft, reference: Reference): Promise<boolean> {
  const { type, id, revision } = reference;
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

/** Every revision of a passage, reading path, or rule that has this event. */
async function eventReferences(draft: Draft, eventId: string): Promise<Reference[]> {
  const { passages, readingPaths, timingRules } = draft.deps.repos;
  return [
    ...(await passages.listLinksReferencingEvent(eventId)).map((link): Reference => ({
      type: 'passage',
      id: link.passage_id,
      revision: link.passage_revision,
      reason: 'has this event as a link in its current revision',
      held: 'links this event in a revision that is no longer its current one',
    })),
    ...(await readingPaths.listItemsReferencingEvent(eventId)).map((item): Reference => ({
      type: 'reading_path',
      id: item.path_id,
      revision: item.revision,
      reason: 'has this event as an item in its current revision',
      held: 'has this event as an item in a revision that is no longer its current one',
    })),
    ...(await timingRules.listVersionsReferencingEvent(eventId)).map((version): Reference => ({
      type: 'timing_rule',
      id: version.rule_id,
      revision: version.revision,
      reason: `is an active rule with this event as event ${version.event_a_id === eventId ? 'A' : 'B'} (remove or replace the rule first)`,
      held: 'names this event in a revision that is no longer its current one',
    })),
  ];
}

/** Every revision of a reading path or featured comparison that has this entity. */
async function entityReferences(draft: Draft, entityId: string): Promise<Reference[]> {
  const { readingPaths, featuredComparisons } = draft.deps.repos;
  return [
    ...(await readingPaths.listVersionsWithPerspective(entityId)).map((version): Reference => ({
      type: 'reading_path',
      id: version.path_id,
      revision: version.revision,
      reason: 'has this entity as its perspective',
      held: 'has this entity as its perspective in a revision that is no longer its current one',
    })),
    ...(await readingPaths.listItemsWithPerspective(entityId)).map((item): Reference => ({
      type: 'reading_path',
      id: item.path_id,
      revision: item.revision,
      reason: 'has an item with this entity as its perspective',
      held: 'has an item with this entity as its perspective in a revision that is no longer its current one',
    })),
    ...(await featuredComparisons.listVersionsWithEntity(entityId)).map((version): Reference => ({
      type: 'featured_comparison',
      id: version.featured_comparison_id,
      revision: version.revision,
      reason: 'has this entity as one of its lives',
      held: 'has this entity as one of its lives in a revision that is no longer its current one',
    })),
  ];
}

async function liveBlockers(
  draft: Draft,
  found: Blockers,
  references: readonly Reference[],
): Promise<void> {
  for (const reference of references) {
    if (await isLive(draft, reference)) {
      block(found, { type: reference.type, id: reference.id, reason: reference.reason });
    }
  }
}

export async function eventBlockers(draft: Draft, eventId: string): Promise<Blockers> {
  const found: Blockers = new Map();
  participationBlockers(draft, found, await draft.deps.repos.participations.listByEvent(eventId));
  await liveBlockers(draft, found, await eventReferences(draft, eventId));
  referencedBlocker(draft, found, 'event', eventId);
  return found;
}

export async function entityBlockers(draft: Draft, entityId: string): Promise<Blockers> {
  const found: Blockers = new Map();
  participationBlockers(draft, found, await draft.deps.repos.participations.listByEntity(entityId));
  await liveBlockers(draft, found, await entityReferences(draft, entityId));
  referencedBlocker(draft, found, 'entity', entityId);
  return found;
}

/**
 * What deleting an entity and its lifespan event cannot leave behind besides the live
 * blockers: older revisions of other items that point at them (a reading path, featured
 * comparison, or passage, even an archived one). Those revisions are never rewritten, and
 * nothing is deleted from another item. A rule that is archived or removed by the operation
 * (`touched`) is deleted with them, so it is not one of these.
 */
export async function staleReferences(
  draft: Draft,
  entityId: string,
  eventId: string,
): Promise<Problem[]> {
  const problems: Problem[] = [];
  const references = [
    ...(await entityReferences(draft, entityId)),
    ...(await eventReferences(draft, eventId)),
  ];
  for (const reference of references) {
    if (await isLive(draft, reference)) {
      continue;
    }
    // A rule that is archived or removed by the operation goes with the lifespan.
    if (reference.type === 'timing_rule' && draft.touched.has(keyOf('timing_rule', reference.id))) {
      continue;
    }
    problems.push({ type: reference.type, id: reference.id, reason: reference.held });
  }
  return problems;
}
