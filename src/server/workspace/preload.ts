import 'server-only';

import { assertNever } from '@/shared/helpers';
import { readinessTypeSchema, recordTypeSchema } from '@/shared/model';
import type { ChangedRecord, Operation, ReadinessChange, RecordType } from '@/shared/model';

import type { Draft } from './draft';
import { keyOf } from './draft';
import { refsOfField } from './fields';
import {
  preloadActiveParticipations,
  preloadEventAssets,
  preloadPassageLinks,
  preloadSlugs,
} from './lookups';
import type { Slugged } from './lookups';
import { ruleEventIds } from './rows';

/**
 * Reading ahead. Every operation reads the records it names and points at, one request each
 * (about 25 ms from Vercel to the database), so an edit of thousands of operations would spend
 * minutes just reading. Before the operations run, `preloadEdit` finds everything they will ask
 * for and reads it in bulk into the draft (`Draft.identities` and its siblings), which the
 * operations answer from before they ask the database. Reading ahead only fills what is there
 * to find: the operations still check the same things in the same order, and a record the edit
 * creates is seen through the draft's own `created` and `touched`, not through these reads.
 */

type Ids = Record<RecordType, Set<string>>;

const idsByType = (): Ids =>
  Object.fromEntries(recordTypeSchema.options.map((type) => [type, new Set<string>()])) as Ids;

/** What the operations of an edit will look at. */
interface Wanted {
  /** The identity rows of the records the operations name or point at. */
  readonly identities: Ids;
  /** The records whose current version is read: the ones revised or archived, and mentioned. */
  readonly currents: Ids;
  /** Entities whose lifespan event follows them (readiness, archive). */
  readonly lifespanOf: Set<string>;
  /** The entities archived, whose lifespan events are archived with them. */
  readonly archivedEntities: Set<string>;
  readonly slugs: Record<Slugged, Set<string>>;
  /** The entities the edit creates: nothing is active for them yet. */
  readonly createdEntities: Set<string>;
  /** The participations an edit saves and the entity of each; one that exists makes no claim. */
  readonly participations: Map<string, string>;
  /** The participations whose role changes (the new one claims the entity and event of the old). */
  readonly roleChanges: Set<string>;
  /** The events and passages saved without attachments or links, which are copied forward. */
  readonly copiesAssets: Set<string>;
  readonly copiesLinks: Set<string>;
}

function wantedBy(operations: readonly Operation[]): Wanted {
  const wanted: Wanted = {
    identities: idsByType(),
    currents: idsByType(),
    lifespanOf: new Set(),
    archivedEntities: new Set(),
    slugs: {
      entity: new Set(),
      event: new Set(),
      passage: new Set(),
      reading_path: new Set(),
      featured_comparison: new Set(),
    },
    createdEntities: new Set(),
    participations: new Map(),
    roleChanges: new Set(),
    copiesAssets: new Set(),
    copiesLinks: new Set(),
  };
  const point = (type: RecordType, ...ids: readonly (string | null | undefined)[]) => {
    for (const id of ids) {
      if (id !== null && id !== undefined) {
        wanted.identities[type].add(id);
      }
    }
  };
  /** A record the operation changes, which already exists unless it is created. */
  const change = (type: RecordType, id: string) => {
    point(type, id);
    wanted.currents[type].add(id);
  };
  const cite = (citations: readonly { readonly sourceId: string }[]) => {
    point('source', ...citations.map((citation) => citation.sourceId));
  };
  const text = (...fields: ReturnType<typeof refsOfField>[]) => {
    for (const refs of fields) {
      point('entity', ...refs.entities);
      point('event', ...refs.events);
      point('source', ...refs.sources);
      for (const id of refs.entities) {
        wanted.currents.entity.add(id);
      }
    }
  };
  for (const op of operations) {
    switch (op.op) {
      case 'create_entity':
        point('entity', op.version.entityId);
        point('event', op.lifespan.version.eventId);
        point('place', op.lifespan.version.placeId);
        cite(op.citations);
        text(
          refsOfField('about', op.version.about),
          refsOfField('story', op.lifespan.version.body),
        );
        wanted.createdEntities.add(op.version.entityId);
        wanted.slugs.entity.add(op.slug);
        wanted.slugs.event.add(op.lifespan.slug);
        break;
      case 'save_entity':
        change('entity', op.version.entityId);
        cite(op.citations);
        text(refsOfField('about', op.version.about));
        break;
      case 'create_event':
        point('event', op.version.eventId);
        point('place', op.version.placeId);
        cite(op.citations);
        text(refsOfField('story', op.version.body));
        wanted.slugs.event.add(op.slug);
        break;
      case 'save_event':
        change('event', op.version.eventId);
        point('place', op.version.placeId);
        cite(op.citations);
        text(refsOfField('story', op.version.body));
        if (op.assets === undefined) {
          wanted.copiesAssets.add(op.version.eventId);
        }
        break;
      case 'save_participation':
        change('participation', op.participationId);
        point('entity', op.version.entityId);
        point('event', op.version.eventId);
        cite(op.citations);
        text(refsOfField('account', op.version.narrative));
        wanted.participations.set(op.participationId, op.version.entityId);
        break;
      case 'change_participation_role':
        wanted.roleChanges.add(op.participationId);
        change('participation', op.participationId);
        point('participation', op.newParticipationId);
        break;
      case 'remove_participation':
        change('participation', op.participationId);
        break;
      case 'save_rule':
        change('timing_rule', op.ruleId);
        point('event', ...ruleEventIds(op.rule));
        cite(op.citations);
        break;
      case 'remove_rule':
        change('timing_rule', op.ruleId);
        break;
      case 'save_source':
        change('source', op.sourceId);
        break;
      case 'save_place':
        change('place', op.placeId);
        break;
      case 'create_passage':
        point('passage', op.passageId);
        point('source', op.version.sourceId);
        point('event', ...op.links.map((link) => link.eventId));
        text(refsOfField('passage', op.version.note));
        wanted.slugs.passage.add(op.slug);
        break;
      case 'save_passage':
        change('passage', op.passageId);
        point('source', op.version.sourceId);
        point('event', ...(op.links ?? []).map((link) => link.eventId));
        text(refsOfField('passage', op.version.note));
        if (op.links === undefined) {
          wanted.copiesLinks.add(op.passageId);
        }
        break;
      case 'save_passage_links':
        change('passage', op.passageId);
        point('event', ...op.links.map((link) => link.eventId));
        break;
      case 'save_reading_path':
        change('reading_path', op.pathId);
        point('entity', op.version.perspectiveEntityId);
        for (const item of op.items) {
          point('event', item.eventId);
          point('entity', item.perspectiveEntityId);
          text(refsOfField('pathNote', item.narrative));
        }
        if (op.slug !== undefined) {
          wanted.slugs.reading_path.add(op.slug);
        }
        break;
      case 'save_featured_comparison':
        change('featured_comparison', op.comparisonId);
        point('entity', ...op.version.entityIds);
        if (op.slug !== undefined) {
          wanted.slugs.featured_comparison.add(op.slug);
        }
        break;
      case 'set_readiness':
        point(op.type, op.id);
        if (op.type === 'entity') {
          wanted.lifespanOf.add(op.id);
        }
        break;
      case 'revert_to_release':
        change(op.type, op.id);
        if (op.type === 'entity') {
          wanted.lifespanOf.add(op.id);
        }
        break;
      case 'archive':
        change(op.type, op.id);
        point(op.type, op.redirectTo);
        if (op.type === 'entity') {
          wanted.lifespanOf.add(op.id);
          wanted.archivedEntities.add(op.id);
        }
        break;
      default:
        assertNever(op);
    }
  }
  return wanted;
}

/** The lifespan events of these entities, as far as their identity rows were read. */
function lifespansOf(draft: Draft, entityIds: Iterable<string>): string[] {
  return [...entityIds].flatMap((id) => {
    const found = draft.identities.get(keyOf('entity', id));
    return found !== null && found !== undefined && 'lifespan_event_id' in found
      ? [found.lifespan_event_id]
      : [];
  });
}

/**
 * Reads ahead everything a batch of readiness changes looks at: the identity rows of the items
 * and, for an entity, its lifespan event (which follows it). A change of N items then costs a
 * few bulk reads, not N or 2N single ones.
 */
export async function preloadReadiness(
  draft: Draft,
  targets: readonly Pick<ReadinessChange, 'type' | 'id'>[],
): Promise<void> {
  const idsOf = (type: ReadinessChange['type']) =>
    targets.filter((target) => target.type === type).map((target) => target.id);
  await Promise.all(
    readinessTypeSchema.options.map((type) => draft.access[type].preloadIdentities(idsOf(type))),
  );
  await draft.access.event.preloadIdentities(lifespansOf(draft, idsOf('entity')));
}

/**
 * Reads ahead everything the operations of an edit will look at, in a few rounds of bulk reads
 * (each round's reads go out together, each read a chunk of ids at a time):
 *
 * 1. the identity rows of every record the operations name or point at, including the ones the
 *    text of a field mentions, links to, or cites;
 * 2. what depends on those: the lifespan events that follow an entity, who holds each slug a
 *    record is created with, and the active participations of the entities that get a new one;
 * 3. the current versions of the records that are revised, archived, or mentioned;
 * 4. the attachments and links of the revision a new one copies forward.
 *
 * The roles and the hadith collections are tiny tables, read once when first needed.
 */
export async function preloadEdit(draft: Draft, operations: readonly Operation[]): Promise<void> {
  const wanted = wantedBy(operations);
  const { access } = draft;
  const types = recordTypeSchema.options;
  const exists = (type: RecordType, id: string) =>
    draft.identities.get(keyOf(type, id)) !== null &&
    draft.identities.get(keyOf(type, id)) !== undefined;

  await Promise.all(
    types.map((type) => access[type].preloadIdentities([...wanted.identities[type]])),
  );

  const lifespans = lifespansOf(draft, wanted.lifespanOf);
  for (const id of lifespansOf(draft, wanted.archivedEntities)) {
    wanted.currents.event.add(id);
  }
  // A new participation claims its entity, event, and role: who else has them, by entity.
  const claiming = new Set<string>();
  for (const [id, entityId] of wanted.participations) {
    if (!exists('participation', id)) {
      claiming.add(entityId);
    }
  }
  for (const id of wanted.roleChanges) {
    const old = draft.identities.get(keyOf('participation', id));
    if (old !== null && old !== undefined && 'entity_id' in old) {
      claiming.add(old.entity_id);
    }
  }
  for (const id of wanted.createdEntities) {
    claiming.delete(id);
    draft.activeParticipations.set(id, []);
  }
  await Promise.all([
    access.event.preloadIdentities(lifespans),
    ...(Object.keys(wanted.slugs) as Slugged[]).map((type) =>
      preloadSlugs(draft, type, [...wanted.slugs[type]]),
    ),
    preloadActiveParticipations(draft, [...claiming]),
  ]);

  await Promise.all(
    types.map((type) =>
      access[type].preloadCurrents([...wanted.currents[type]].filter((id) => exists(type, id))),
    ),
  );

  const copied = (type: 'event' | 'passage', ids: ReadonlySet<string>) =>
    [...ids].flatMap((id) => {
      const current = draft.currents.get(keyOf(type, id));
      return current === null || current === undefined ? [] : [{ id, revision: current.revision }];
    });
  await Promise.all([
    preloadEventAssets(
      draft,
      copied('event', wanted.copiesAssets).map(({ id, revision }) => ({ eventId: id, revision })),
    ),
    preloadPassageLinks(
      draft,
      copied('passage', wanted.copiesLinks).map(({ id, revision }) => ({
        passageId: id,
        revision,
      })),
    ),
  ]);
}

/** Reads ahead the identity rows and current versions of the records an edit changed, for its undo. */
export async function preloadChanges(
  draft: Draft,
  changes: readonly Pick<ChangedRecord, 'type' | 'id'>[],
): Promise<void> {
  const idsOf = (type: RecordType) =>
    changes.filter((change) => change.type === type).map((change) => change.id);
  const types = recordTypeSchema.options;
  await Promise.all(types.map((type) => draft.access[type].preloadIdentities(idsOf(type))));
  await Promise.all(types.map((type) => draft.access[type].preloadCurrents(idsOf(type))));
}
