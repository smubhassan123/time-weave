import 'server-only';

import { citationsOf } from '@/server/repo';
import type { TableInsert, TableRow } from '@/server/repo';
import { entityTypeSchema, isPlacedOnce, PLACEMENT_MESSAGE, relationProblem } from '@/shared/model';
import type { EventAsset, Operation, PassageLink, PassageVersion } from '@/shared/model';

import { archiveEntity, archiveEvent, archiveItem } from './archive';
import {
  archiveStep,
  IDENTITY_TABLE,
  insert,
  keyOf,
  readinessRow,
  readinessStep,
  refer,
  referAll,
  referCitations,
  reject,
  startChange,
  writeVersion,
} from './draft';
import type { Draft, Revision } from './draft';
import { checkEntity, deriveField } from './fields';
import type { RichTextColumns } from './fields';
import {
  activeParticipationsOf,
  eventAssetsAt,
  hasCollection,
  passageLinksAt,
  roleOf,
  slugHolder,
} from './lookups';
import type { Slugged } from './lookups';
import {
  entityVersionRow,
  eventVersionRow,
  featuredComparisonVersionRow,
  participationVersionRow,
  passageLinkRows,
  passageLinksOf,
  passageVersionRow,
  placeVersionRow,
  readingPathItemRows,
  readingPathVersionRow,
  ruleEventIds,
  sourceVersionRow,
  timingRuleVersionRow,
} from './rows';

type Op<Name extends Operation['op']> = Extract<Operation, { op: Name }>;

// Entities and events -------------------------------------------------------------------------

/**
 * An entity is created with its lifespan event, in the same edit: the database requires each
 * to exist for the other (a deferred check), and the lifespan event always has the entity as
 * its owner. New items start as drafts.
 */
export async function createEntity(draft: Draft, op: Op<'create_entity'>): Promise<void> {
  const { version, lifespan } = op;
  const entityId = version.entityId;
  const eventId = lifespan.version.eventId;
  const entity = await startChange(draft, 'entity', entityId, 'create');
  const event = await startChange(draft, 'event', eventId, 'create');
  await claimSlug(draft, 'entity', entityId, op.slug);
  await claimSlug(draft, 'event', eventId, lifespan.slug);
  await referCitations(draft, op.citations);
  await referPlace(draft, eventId, lifespan.version.placeId);
  const names = checkEntity(draft, version, op.entityType);
  const about = await deriveField(draft, 'about', version.about, { type: 'entity', id: entityId });
  const lifespanBody = await deriveField(draft, 'story', lifespan.version.body, {
    type: 'event',
    id: eventId,
  });
  if (entity === null || event === null) {
    return;
  }
  const { steps } = draft;
  steps.push(
    insert('events', { id: eventId, slug: lifespan.slug, owner_entity_id: entityId }),
    insert('entities', {
      id: entityId,
      slug: op.slug,
      entity_type: op.entityType,
      lifespan_event_id: eventId,
    }),
  );
  writeVersion(draft, {
    type: 'entity',
    id: entityId,
    revision: 1,
    change: 'created',
    version: insert('entity_versions', entityVersionRow(1, version, names, about)),
    citations: op.citations,
  });
  writeVersion(draft, {
    type: 'event',
    id: eventId,
    revision: 1,
    change: 'created',
    version: insert('event_versions', eventVersionRow(1, lifespan.version, lifespanBody)),
  });
}

export async function saveEntity(draft: Draft, op: Op<'save_entity'>): Promise<void> {
  const id = op.version.entityId;
  const next = await startChange(draft, 'entity', id, 'revise');
  await referCitations(draft, op.citations);
  const entityType =
    next?.identity !== null && next?.identity !== undefined && 'entity_type' in next.identity
      ? (entityTypeSchema.safeParse(next.identity.entity_type).data ?? null)
      : null;
  const names = checkEntity(draft, op.version, entityType);
  const about = await deriveField(draft, 'about', op.version.about, { type: 'entity', id });
  if (next === null) {
    return;
  }
  writeVersion(draft, {
    type: 'entity',
    id,
    revision: next.revision,
    change: 'revised',
    version: insert('entity_versions', entityVersionRow(next.revision, op.version, names, about)),
    citations: op.citations,
  });
}

async function referPlace(draft: Draft, eventId: string, placeId: string | null): Promise<void> {
  if (placeId !== null) {
    await refer(draft, 'place', placeId, `the place of event ${eventId}`);
  }
}

/**
 * A file the edit points at must exist and be verified (the database refuses anything else); a
 * file that is not is a problem of the edit. `what` names the pointer; `use` is what the file
 * cannot be, when it is not verified ("attached"). Answers the file, or `null` when it is not one.
 */
async function referVerifiedAsset(
  draft: Draft,
  assetId: string,
  what: string,
  use: string,
): Promise<TableRow<'assets'> | null> {
  const found = await draft.deps.repos.assets.get(assetId);
  if (found === null) {
    reject(draft, 'invalid', 'asset', assetId, `${what} does not exist`);
    return null;
  }
  if (found.status !== 'verified') {
    reject(draft, 'invalid', 'asset', assetId, `is ${found.status}, so it cannot be ${use}`);
    return null;
  }
  return found;
}

/**
 * The attachment rows of an event's new revision. Each file must exist and be verified.
 */
async function attachmentRows(
  draft: Draft,
  eventId: string,
  revision: number,
  assets: readonly EventAsset[],
): Promise<TableInsert<'event_assets'>[]> {
  const rows: TableInsert<'event_assets'>[] = [];
  for (const asset of assets) {
    await referVerifiedAsset(draft, asset.assetId, `an attachment of event ${eventId}`, 'attached');
    rows.push({
      event_id: eventId,
      revision,
      asset_id: asset.assetId,
      caption: asset.caption,
      classification: asset.classification,
      ordering: asset.ordering,
    });
  }
  return rows;
}

export async function createEvent(draft: Draft, op: Op<'create_event'>): Promise<void> {
  const { version } = op;
  const id = version.eventId;
  const next = await startChange(draft, 'event', id, 'create');
  await claimSlug(draft, 'event', id, op.slug);
  await referCitations(draft, op.citations);
  await referPlace(draft, id, version.placeId);
  if (version.displayClass === 'lifespan') {
    reject(draft, 'invalid', 'event', id, 'only the lifespan event of an entity is a lifespan');
  }
  const body = await deriveField(draft, 'story', version.body, { type: 'event', id });
  const assets = await attachmentRows(draft, id, 1, op.assets ?? []);
  if (next === null) {
    return;
  }
  draft.steps.push(insert('events', { id, slug: op.slug }));
  writeVersion(draft, {
    type: 'event',
    id,
    revision: 1,
    change: 'created',
    version: insert('event_versions', eventVersionRow(1, version, body)),
    citations: op.citations,
    assets,
  });
}

/**
 * An event's attachments are the ones the edit states, or, when it states none, copied into the
 * new revision unchanged (ADR 0002).
 */
export async function saveEvent(draft: Draft, op: Op<'save_event'>): Promise<void> {
  const { version } = op;
  const id = version.eventId;
  const next = await startChange(draft, 'event', id, 'revise');
  await referCitations(draft, op.citations);
  await referPlace(draft, id, version.placeId);
  if (next === null) {
    return;
  }
  const isLifespan =
    next.identity !== null &&
    'owner_entity_id' in next.identity &&
    next.identity.owner_entity_id !== null;
  if ((version.displayClass === 'lifespan') !== isLifespan) {
    reject(
      draft,
      'invalid',
      'event',
      id,
      isLifespan
        ? 'the lifespan event of an entity keeps display class "lifespan"'
        : 'only the lifespan event of an entity is a lifespan',
    );
  }
  const body = await deriveField(draft, 'story', version.body, { type: 'event', id });
  const assets =
    op.assets === undefined
      ? (await eventAssetsAt(draft, id, next.revision - 1)).map((asset) => ({
          ...asset,
          revision: next.revision,
        }))
      : await attachmentRows(draft, id, next.revision, op.assets);
  writeVersion(draft, {
    type: 'event',
    id,
    revision: next.revision,
    change: 'revised',
    version: insert('event_versions', eventVersionRow(next.revision, version, body)),
    citations: op.citations,
    assets,
  });
}

/** Claims a slug for a record created in this edit. A slug is unique among its kind. */
async function claimSlug(draft: Draft, type: Slugged, id: string, slug: string): Promise<void> {
  const claim = `${type}:slug:${slug}`;
  const holder = await slugHolder(draft, type, slug);
  if (holder !== null || draft.claimed.has(claim)) {
    reject(draft, 'conflict', type, id, `the slug "${slug}" is taken`);
  }
  draft.claimed.add(claim);
}

// Participations ------------------------------------------------------------------------------

/** A role that exists, and (for a new participation) is not archived. */
async function referRole(draft: Draft, id: string, roleKey: string, isNew: boolean): Promise<void> {
  const role = await roleOf(draft, roleKey);
  if (role === null) {
    reject(draft, 'invalid', 'role', roleKey, `does not exist (participation ${id})`);
  } else if (isNew && role.archived_at !== null) {
    reject(draft, 'invalid', 'role', roleKey, `is archived, so ${id} cannot be given it`);
  }
}

/** One active participation per entity, event, and role (a unique index in the database). */
export async function claimTriple(
  draft: Draft,
  id: string,
  entityId: string,
  eventId: string,
  roleKey: string,
): Promise<void> {
  const claim = `participation:${entityId}:${eventId}:${roleKey}`;
  const active = await activeParticipationsOf(draft, entityId);
  const clash = active.find(
    (other) =>
      other.event_id === eventId &&
      other.role_key === roleKey &&
      other.id !== id &&
      !draft.touched.has(keyOf('participation', other.id)),
  );
  if (clash !== undefined || draft.claimed.has(claim)) {
    reject(
      draft,
      'conflict',
      'participation',
      id,
      `the entity already has an active participation in this event with role "${roleKey}"`,
    );
  }
  draft.claimed.add(claim);
}

export async function saveParticipation(draft: Draft, op: Op<'save_participation'>): Promise<void> {
  const { participationId: id, version } = op;
  const next = await startChange(draft, 'participation', id, 'either');
  await refer(draft, 'entity', version.entityId, 'the entity of the participation');
  await refer(draft, 'event', version.eventId, 'the event of the participation');
  await referCitations(draft, op.citations);
  const narrative = await deriveField(draft, 'account', version.narrative, {
    type: 'participation',
    id,
  });
  if (next === null) {
    return;
  }
  await referRole(draft, id, version.roleKey, next.isNew);
  if (next.isNew) {
    await claimTriple(draft, id, version.entityId, version.eventId, version.roleKey);
    draft.steps.push(
      insert('participations', {
        id,
        entity_id: version.entityId,
        event_id: version.eventId,
        role_key: version.roleKey,
      }),
    );
  } else if (
    next.identity !== null &&
    'role_key' in next.identity &&
    (next.identity.entity_id !== version.entityId ||
      next.identity.event_id !== version.eventId ||
      next.identity.role_key !== version.roleKey)
  ) {
    reject(
      draft,
      'invalid',
      'participation',
      id,
      'keeps its entity, event, and role; use change_participation_role to give it another role',
    );
  }
  writeVersion(draft, {
    type: 'participation',
    id,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert(
      'participation_versions',
      participationVersionRow(id, next.revision, version, narrative),
    ),
    citations: op.citations,
  });
}

/**
 * A role belongs to the participation's identity, so the new role is a new participation with
 * the old one's content and sources, and the old one is archived (ADR 0002, Consequences).
 */
export async function changeParticipationRole(
  draft: Draft,
  op: Op<'change_participation_role'>,
): Promise<void> {
  const { participationId: oldId, newParticipationId: newId, roleKey } = op;
  const old = await startChange(draft, 'participation', oldId, 'revise');
  const created = await startChange(draft, 'participation', newId, 'create');
  await referRole(draft, newId, roleKey, true);
  if (
    old === null ||
    created === null ||
    old.identity === null ||
    old.current === null ||
    !('role_key' in old.identity) ||
    !('participation_id' in old.current)
  ) {
    return;
  }
  const { entity_id: entityId, event_id: eventId } = old.identity;
  draft.referenced.add(keyOf('entity', entityId));
  draft.referenced.add(keyOf('event', eventId));
  if (old.identity.role_key === roleKey) {
    reject(draft, 'invalid', 'participation', oldId, `already has the role "${roleKey}"`);
  }
  await claimTriple(draft, newId, entityId, eventId, roleKey);
  const { created_at: _createdAt, ...content } = old.current;
  const links = await draft.deps.repos.sources.listLinksForTarget(
    'participation',
    oldId,
    old.current.revision,
  );
  archiveStep(draft, 'participation', oldId, old.current.revision);
  draft.steps.push(
    insert('participations', {
      id: newId,
      entity_id: entityId,
      event_id: eventId,
      role_key: roleKey,
    }),
  );
  writeVersion(draft, {
    type: 'participation',
    id: newId,
    revision: 1,
    change: 'created',
    version: insert('participation_versions', {
      ...content,
      participation_id: newId,
      revision: 1,
      role_key: roleKey,
    }),
    citations: citationsOf(links),
  });
}

/** Removes only that participation (plan 7.7). It stays in the history. */
export async function removeParticipation(
  draft: Draft,
  op: Op<'remove_participation'>,
): Promise<void> {
  await remove(draft, 'participation', op.participationId);
}

// Rules ---------------------------------------------------------------------------------------

/** A rule is replaced by writing its next revision: the highest revision is the one active version. */
export async function saveRule(draft: Draft, op: Op<'save_rule'>): Promise<void> {
  const { ruleId: id, rule } = op;
  const next = await startChange(draft, 'timing_rule', id, 'either');
  await referAll(draft, 'event', ruleEventIds(rule), `an event of rule ${id}`);
  await referCitations(draft, op.citations);
  if (next === null) {
    return;
  }
  if (next.isNew) {
    draft.steps.push(insert('timing_rules', { id }));
  }
  writeVersion(draft, {
    type: 'timing_rule',
    id,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert('timing_rule_versions', timingRuleVersionRow(id, next.revision, rule)),
    citations: op.citations,
  });
}

export async function removeRule(draft: Draft, op: Op<'remove_rule'>): Promise<void> {
  await remove(draft, 'timing_rule', op.ruleId);
}

/** Sets `archived_at` on a participation or rule. Their versions stay. */
async function remove(
  draft: Draft,
  type: 'participation' | 'timing_rule',
  id: string,
): Promise<void> {
  const next = await startChange(draft, type, id, 'revise');
  if (next !== null) {
    archiveStep(draft, type, id, next.current?.revision ?? 1);
  }
}

// Sources, places, and reading paths ------------------------------------------------------------

/** The file a source points at (FU-154) is an uploaded PDF. */
async function referSourceFile(draft: Draft, sourceId: string, assetId: string): Promise<void> {
  const file = await referVerifiedAsset(draft, assetId, `the file of source ${sourceId}`, 'used');
  if (file !== null && file.media_type !== 'application/pdf') {
    reject(draft, 'invalid', 'asset', assetId, `is ${file.media_type}, not a PDF`);
  }
}

export async function saveSource(draft: Draft, op: Op<'save_source'>): Promise<void> {
  const next = await startChange(draft, 'source', op.sourceId, 'either');
  if (op.version.assetId !== null) {
    await referSourceFile(draft, op.sourceId, op.version.assetId);
  }
  if (next === null) {
    return;
  }
  if (next.isNew) {
    draft.steps.push(insert('sources', { id: op.sourceId }));
  }
  writeVersion(draft, {
    type: 'source',
    id: op.sourceId,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert('source_versions', sourceVersionRow(op.sourceId, next.revision, op.version)),
  });
}

export async function savePlace(draft: Draft, op: Op<'save_place'>): Promise<void> {
  const next = await startChange(draft, 'place', op.placeId, 'either');
  if (next === null) {
    return;
  }
  if (next.isNew) {
    draft.steps.push(insert('places', { id: op.placeId }));
  }
  writeVersion(draft, {
    type: 'place',
    id: op.placeId,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert('place_versions', placeVersionRow(op.placeId, next.revision, op.version)),
  });
}

// Passages ------------------------------------------------------------------------------------

/**
 * What a passage's links must satisfy: placed by links or by an era, not both; every linked event
 * exists and is not archived; each relation fits the passage's kind.
 */
async function checkLinks(
  draft: Draft,
  id: string,
  kind: string,
  eraKey: string | null,
  links: readonly PassageLink[],
): Promise<void> {
  if (!isPlacedOnce(eraKey, links.length)) {
    reject(draft, 'invalid', 'passage', id, PLACEMENT_MESSAGE);
  }
  for (const link of links) {
    await refer(draft, 'event', link.eventId, `an event linked to passage ${id}`);
    const problem = relationProblem(kind, link.relation);
    if (problem !== null) {
      reject(draft, 'invalid', 'passage', id, problem);
    }
  }
}

/**
 * What a passage's new revision must satisfy: it keeps its kind, a hadith names a collection that
 * exists, its source exists and is not archived, and its links pass `checkLinks`. Returns the
 * note's derived columns.
 */
async function checkPassage(
  draft: Draft,
  id: string,
  kind: string,
  version: PassageVersion,
  links: readonly PassageLink[],
) {
  const { reference } = version;
  if (reference.kind !== kind) {
    reject(draft, 'invalid', 'passage', id, `is a ${kind} passage and keeps its kind`);
  }
  if (reference.kind === 'hadith') {
    if (!(await hasCollection(draft, reference.collectionKey))) {
      reject(
        draft,
        'invalid',
        'passage',
        id,
        `the collection "${reference.collectionKey}" does not exist`,
      );
    }
  }
  if (version.sourceId !== null) {
    await refer(draft, 'source', version.sourceId, 'the source of the passage');
  }
  await checkLinks(draft, id, kind, version.eraKey, links);
  return deriveField(draft, 'passage', version.note, { type: 'passage', id });
}

export async function createPassage(draft: Draft, op: Op<'create_passage'>): Promise<void> {
  const { passageId: id, version, links } = op;
  const next = await startChange(draft, 'passage', id, 'create');
  await claimSlug(draft, 'passage', id, op.slug);
  const note = await checkPassage(draft, id, version.reference.kind, version, links);
  if (next === null) {
    return;
  }
  draft.steps.push(insert('passages', { id, slug: op.slug, kind: version.reference.kind }));
  writeVersion(draft, {
    type: 'passage',
    id,
    revision: 1,
    change: 'created',
    version: insert('passage_versions', passageVersionRow(id, 1, version, note)),
    links: passageLinkRows(id, 1, links),
  });
}

/** The identity row's kind, or `null` for a record that is not a passage. */
function passageKind(identity: Revision['identity']): string | null {
  return identity !== null && 'kind' in identity ? identity.kind : null;
}

/** The links of the revision a new one follows. */
async function currentLinks(draft: Draft, id: string, next: Revision): Promise<PassageLink[]> {
  return passageLinksOf(await passageLinksAt(draft, id, next.revision - 1));
}

/** Links are the ones the edit states, or, when it states none, copied into the new revision unchanged (ADR 0002). */
export async function savePassage(draft: Draft, op: Op<'save_passage'>): Promise<void> {
  const { passageId: id, version } = op;
  const next = await startChange(draft, 'passage', id, 'revise');
  if (next === null) {
    return;
  }
  const links = op.links ?? (await currentLinks(draft, id, next));
  const note = await checkPassage(
    draft,
    id,
    passageKind(next.identity) ?? version.reference.kind,
    version,
    links,
  );
  writeVersion(draft, {
    type: 'passage',
    id,
    revision: next.revision,
    change: 'revised',
    version: insert('passage_versions', passageVersionRow(id, next.revision, version, note)),
    links: passageLinkRows(id, next.revision, links),
  });
}

/** A new revision that is the current one with other links. */
export async function savePassageLinks(draft: Draft, op: Op<'save_passage_links'>): Promise<void> {
  const { passageId: id, links } = op;
  const next = await startChange(draft, 'passage', id, 'revise');
  const current = next?.current ?? null;
  if (next === null || current === null || !('passage_id' in current)) {
    return;
  }
  const { created_at: _createdAt, ...content } = current;
  await checkLinks(draft, id, content.kind, content.era_key, links);
  writeVersion(draft, {
    type: 'passage',
    id,
    revision: next.revision,
    change: 'revised',
    version: insert('passage_versions', { ...content, revision: next.revision }),
    links: passageLinkRows(id, next.revision, links),
  });
}

/**
 * The slug of a reading path or featured comparison is given when it is created and never
 * changes: a new one needs it and claims it, a saved one may repeat its own.
 */
async function claimOrKeepSlug(
  draft: Draft,
  type: 'reading_path' | 'featured_comparison',
  id: string,
  next: Revision,
  slug: string | undefined,
): Promise<void> {
  if (next.isNew) {
    if (slug === undefined) {
      reject(draft, 'invalid', type, id, `a new ${type.replace('_', ' ')} needs a slug`);
      return;
    }
    await claimSlug(draft, type, id, slug);
    draft.steps.push(insert(IDENTITY_TABLE[type], { id, slug }));
  } else if (
    slug !== undefined &&
    next.identity !== null &&
    'slug' in next.identity &&
    next.identity.slug !== slug
  ) {
    reject(draft, 'invalid', type, id, 'keeps its slug; it is given when it is created');
  }
}

/** The items of the new revision are written in full: the revision is the path as it now reads. */
export async function saveReadingPath(draft: Draft, op: Op<'save_reading_path'>): Promise<void> {
  const { pathId: id, version, items } = op;
  const next = await startChange(draft, 'reading_path', id, 'either');
  if (version.perspectiveEntityId !== null) {
    await refer(draft, 'entity', version.perspectiveEntityId, 'the perspective of the path');
  }
  const notes: (RichTextColumns | null)[] = [];
  for (const item of items) {
    await refer(draft, 'event', item.eventId, `the event of item ${item.itemId}`);
    notes.push(await deriveField(draft, 'pathNote', item.narrative, { type: 'reading_path', id }));
    if (item.perspectiveEntityId !== null) {
      await refer(
        draft,
        'entity',
        item.perspectiveEntityId,
        `the perspective of item ${item.itemId}`,
      );
    }
  }
  if (next === null) {
    return;
  }
  await claimOrKeepSlug(draft, 'reading_path', id, next, op.slug);
  writeVersion(draft, {
    type: 'reading_path',
    id,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert('reading_path_versions', readingPathVersionRow(id, next.revision, version)),
    items: readingPathItemRows(id, next.revision, items, notes),
  });
}

/** The lives of a featured comparison must exist and not be archived. */
export async function saveFeaturedComparison(
  draft: Draft,
  op: Op<'save_featured_comparison'>,
): Promise<void> {
  const { comparisonId: id, version } = op;
  const next = await startChange(draft, 'featured_comparison', id, 'either');
  await referAll(draft, 'entity', version.entityIds, 'a life of the comparison');
  if (next === null) {
    return;
  }
  await claimOrKeepSlug(draft, 'featured_comparison', id, next, op.slug);
  writeVersion(draft, {
    type: 'featured_comparison',
    id,
    revision: next.revision,
    change: next.isNew ? 'created' : 'revised',
    version: insert(
      'featured_comparison_versions',
      featuredComparisonVersionRow(id, next.revision, version),
    ),
  });
}

// Readiness and archiving ---------------------------------------------------------------------

/**
 * Readiness is workspace state on the identity row, logged in `readiness_changes`. A lifespan
 * event follows its entity: setting the entity's flag sets the event's in the same edit, and
 * setting the event's directly is refused. An item created in this edit has no flag to change
 * yet, so it starts as a draft and is marked ready in a later edit.
 */
export async function setReadiness(draft: Draft, op: Op<'set_readiness'>): Promise<void> {
  const { type, id, readiness } = op;
  const found = await readinessRow(draft, type, id);
  if (found === null) {
    reject(
      draft,
      'not_found',
      type,
      id,
      'does not exist (an item created in this edit is a draft)',
    );
    return;
  }
  if (found.archived_at !== null) {
    reject(draft, 'refused', type, id, 'is archived');
    return;
  }
  if (draft.readiness.some((change) => change.type === type && change.id === id)) {
    reject(draft, 'invalid', type, id, 'has its readiness set twice in one edit');
    return;
  }
  if ('owner_entity_id' in found && found.owner_entity_id !== null) {
    reject(draft, 'refused', type, id, "follows its entity's readiness: set the entity's instead");
    return;
  }
  if (found.readiness === readiness) {
    return;
  }
  readinessStep(draft, type, id, found.readiness, readiness);
  if ('lifespan_event_id' in found && typeof found.lifespan_event_id === 'string') {
    const lifespan = await readinessRow(draft, 'event', found.lifespan_event_id);
    if (lifespan !== null && lifespan.readiness !== readiness) {
      readinessStep(draft, 'event', lifespan.id, lifespan.readiness, readiness);
    }
  }
}

export async function archive(draft: Draft, op: Op<'archive'>): Promise<void> {
  if (op.type === 'entity') {
    await archiveEntity(draft, op.id, op.redirectTo);
  } else if (op.type === 'event') {
    await archiveEvent(draft, op.id, op.redirectTo);
  } else if (op.redirectTo !== undefined) {
    reject(draft, 'invalid', op.type, op.id, 'has no duplicate to redirect to');
  } else {
    await archiveItem(draft, op.type, op.id);
  }
}
