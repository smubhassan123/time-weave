import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';
import { timingRuleOfVersion } from '@/server/release';
import { RepoError, citationsOf, createRepositories } from '@/server/repo';
import type { Repositories, TableRow } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import {
  authoredParticipationSchema,
  eventEditorOptionsSchema,
  eventEditorPageSchema,
  eventListItemSchema,
  eventVersionSchema,
  participationVersionSchema,
  readinessSchema,
} from '@/shared/model';
import type {
  AuthoredParticipation,
  AuthoredRule,
  EventEditorOptions,
  EventEditorPage,
  EventListItem,
  EventVersion,
  ParticipationVersion,
  ReleasePin,
} from '@/shared/model';

import { imageIdsOf, loadAssetFiles } from './asset-files';
import type { AssetFileRepos } from './asset-files';
import { loadBodyDraft, loadNarrativeDraft } from './body-draft';
import { candidateOf, readEntities } from './entities';
import type { EntityEntry, EntityPageRepos } from './entities';
import { listPassageCatalogFrom } from './passage-catalog';
import type { PassageCatalogRepos } from './passage-catalog';
import { readEditorPin } from './release-pin';
import { listSourceOptionsFrom } from './source-options';

/** The repository methods the event pages read. A test can supply a smaller set. */
export interface EventPageRepos extends EntityPageRepos, AssetFileRepos {
  readonly sources: Pick<Repositories['sources'], 'listLinksForTarget' | 'list' | 'getCurrentMany'>;
  readonly events: Pick<Repositories['events'], 'list' | 'getCurrentMany' | 'listAssets'>;
  readonly participations: Pick<
    Repositories['participations'],
    'list' | 'listByEvent' | 'getCurrentMany'
  >;
  readonly roles: Pick<Repositories['roles'], 'list'>;
  readonly places: Pick<Repositories['places'], 'list' | 'getCurrentMany'>;
  readonly timingRules: Pick<
    Repositories['timingRules'],
    'list' | 'listVersionsReferencingEvent' | 'getCurrentMany'
  >;
}

/** What the event editor reads: the event pages' repositories and the passages it can link. */
export interface EventEditorRepos extends EventPageRepos, PassageCatalogRepos {}

type EventRow = TableRow<'events'>;
type EventVersionRow = TableRow<'event_versions'>;
type ParticipationVersionRow = TableRow<'participation_versions'>;

/** The model's version of a stored one. Rows are parsed, never trusted (AGENTS.md section 3). */
export function eventVersionOfRow(row: EventVersionRow): EventVersion {
  const body = row.body === null ? null : { schemaVersion: row.body_schema_version, doc: row.body };
  return eventVersionSchema.parse({
    eventId: row.event_id,
    title: row.title,
    titleAr: row.title_ar,
    summary: row.summary,
    body,
    kind: row.kind,
    displayClass: row.display_class,
    placeId: row.place_id,
    look: row.look,
  });
}

export function participationVersionOfRow(row: ParticipationVersionRow): ParticipationVersion {
  const narrative =
    row.narrative === null
      ? null
      : { schemaVersion: row.narrative_schema_version, doc: row.narrative };
  return participationVersionSchema.parse({
    entityId: row.entity_id,
    eventId: row.event_id,
    roleKey: row.role_key,
    roleLabel: row.role_label,
    headline: row.headline,
    narrative,
    editorialOrder: row.editorial_order,
    impliedRulesEnabled: row.implied_rules_enabled,
  });
}

const missingVersion = (table: string, id: string) =>
  new RepoError('not_found', { table, operation: 'getCurrentMany' }, `${id} has no version`);

export interface EventEntry {
  readonly row: EventRow;
  readonly version: EventVersionRow;
}

/** Every event that is not archived, with its current version, by title. */
export async function readEvents(repos: EventPageRepos): Promise<EventEntry[]> {
  const rows = await repos.events.list();
  const versions = new Map(
    (
      await inChunks(
        rows.map((row) => row.id),
        (ids) => repos.events.getCurrentMany(ids),
      )
    ).map((version) => [version.event_id, version]),
  );
  return rows
    .map((row) => {
      const version = versions.get(row.id);
      if (version === undefined) {
        throw missingVersion('event_versions', row.id);
      }
      return { row, version };
    })
    .sort(
      (a, b) =>
        compareText(normalizeSearchText(a.version.title), normalizeSearchText(b.version.title)) ||
        compareText(a.row.id, b.row.id),
    );
}

/**
 * Every event that is not archived, as the editor lists and offers them. A lifespan event says
 * whose it is, from its entity's current name. Participants are the entities of its active
 * participations.
 */
export function itemsOf(
  events: readonly EventEntry[],
  entities: readonly EntityEntry[],
  participations: readonly TableRow<'participations'>[],
): EventListItem[] {
  const owners = new Map(entities.map((entry) => [entry.row.lifespan_event_id, entry]));
  const people = new Map<string, Set<string>>();
  for (const { event_id: eventId, entity_id: entityId } of participations) {
    people.set(eventId, (people.get(eventId) ?? new Set()).add(entityId));
  }
  return events.flatMap(({ row, version }) => {
    const owner = owners.get(row.id);
    if (row.owner_entity_id !== null && owner === undefined) {
      // The lifespan of an entity that is archived goes with it.
      return [];
    }
    return [
      eventListItemSchema.parse({
        id: row.id,
        title: version.title,
        titleAr: version.title_ar,
        kind: version.kind,
        displayClass: version.display_class,
        readiness: row.readiness,
        lifespanOf:
          owner === undefined
            ? null
            : { entityType: owner.row.entity_type, name: owner.version.display_name },
        participantIds: [...(people.get(row.id) ?? [])],
      }),
    ];
  });
}

/** The events of the workspace that are not archived and not an entity's lifespan. */
export async function listEventsFrom(repos: EventPageRepos): Promise<EventListItem[]> {
  const [events, entities, participations] = await Promise.all([
    readEvents(repos),
    readEntities(repos),
    repos.participations.list(),
  ]);
  return itemsOf(events, entities, participations).filter((item) => item.lifespanOf === null);
}

export function listAuthorEvents(db: SessionClient): Promise<EventListItem[]> {
  return listEventsFrom(createRepositories(db));
}

/** What the pickers offer: every role, every place, every entity, and every other event. */
async function readOptions(
  repos: EventEditorRepos,
  entities: readonly EntityEntry[],
  items: readonly EventListItem[],
  eventId: string | null,
  currentPlaceId: string | null,
): Promise<EventEditorOptions> {
  const [roles, placeRows] = await Promise.all([
    repos.roles.list({ includeArchived: true }),
    repos.places.list({ includeArchived: true }),
  ]);
  const wanted = placeRows.filter((row) => row.archived_at === null || row.id === currentPlaceId);
  const names = new Map(
    (
      await inChunks(
        wanted.map((row) => row.id),
        (ids) => repos.places.getCurrentMany(ids),
      )
    ).map((version) => [version.place_id, version.name]),
  );
  return eventEditorOptionsSchema.parse({
    roles: roles.map((role) => ({
      key: role.key,
      label: role.label,
      timingProperty: role.timing_property,
      archived: role.archived_at !== null,
    })),
    places: wanted
      .map((row) => ({ id: row.id, name: names.get(row.id) ?? '' }))
      .sort((a, b) => compareText(normalizeSearchText(a.name), normalizeSearchText(b.name))),
    entities: entities.map(candidateOf),
    events: items.filter((item) => item.id !== eventId),
    sources: await listSourceOptionsFrom(repos),
    catalog: await listPassageCatalogFrom(repos),
  });
}

/**
 * The active rules that have the event as their first or second event, with the sources their
 * current revision cites. A rule counts only if its current revision still names the event: an
 * older revision may have named it and a later one not.
 */
async function loadRules(repos: EventPageRepos, eventId: string): Promise<AuthoredRule[]> {
  const active = new Set((await repos.timingRules.list()).map((rule) => rule.id));
  const named = latestBy(
    await repos.timingRules.listVersionsReferencingEvent(eventId),
    (version) => version.rule_id,
  ).filter((version) => active.has(version.rule_id));
  const current = await inChunks(
    named.map((version) => version.rule_id),
    (ids) => repos.timingRules.getCurrentMany(ids),
  );
  const relevant = current.filter(
    (stored) => stored.event_a_id === eventId || stored.event_b_id === eventId,
  );
  // One request per rule, all at once; Promise.all keeps the order.
  const rules = await Promise.all(
    relevant.map(async (stored): Promise<AuthoredRule> => {
      const rule = timingRuleOfVersion(stored);
      if (typeof rule === 'string') {
        throw new RepoError(
          'invalid_data',
          { table: 'timing_rule_versions', operation: 'loadEventEditor' },
          `rule ${stored.rule_id} cannot be read: ${rule}`,
        );
      }
      const links = await repos.sources.listLinksForTarget(
        'timing_rule',
        stored.rule_id,
        stored.revision,
      );
      return { ruleId: stored.rule_id, rule, citations: citationsOf(links) };
    }),
  );
  return rules;
}

async function loadParticipations(
  repos: EventPageRepos,
  eventId: string,
): Promise<AuthoredParticipation[]> {
  const rows = await repos.participations.listByEvent(eventId);
  const versions = new Map(
    (
      await inChunks(
        rows.map((row) => row.id),
        (ids) => repos.participations.getCurrentMany(ids),
      )
    ).map((version) => [version.participation_id, version]),
  );
  // One request per participation, all at once; Promise.all keeps the order.
  const participations = await Promise.all(
    rows.map(async (row): Promise<AuthoredParticipation> => {
      const version = versions.get(row.id);
      if (version === undefined) {
        throw missingVersion('participation_versions', row.id);
      }
      const links = await repos.sources.listLinksForTarget(
        'participation',
        row.id,
        version.revision,
      );
      return authoredParticipationSchema.parse({
        participationId: row.id,
        version: participationVersionOfRow(version),
        revision: version.revision,
        narrativeDraft: await loadNarrativeDraft(repos, row.id, version.revision),
        citations: citationsOf(links),
      });
    }),
  );
  return participations.sort(
    (a, b) =>
      a.version.editorialOrder - b.version.editorialOrder ||
      compareText(a.participationId, b.participationId),
  );
}

/**
 * What the event editor starts from. With no `id` it is a new event: no data, and what the
 * pickers offer. Otherwise `null` when there is no such event, it is archived, or it is the
 * lifespan of an entity, which the entity's editor owns.
 */
export async function loadEventEditor(
  repos: EventEditorRepos,
  id: string | null,
  pin: ReleasePin | null = null,
): Promise<EventEditorPage | null> {
  const [events, entities, participations] = await Promise.all([
    readEvents(repos),
    readEntities(repos),
    repos.participations.list(),
  ]);
  const items = itemsOf(events, entities, participations);
  if (id === null) {
    return eventEditorPageSchema.parse({
      data: null,
      options: await readOptions(repos, entities, items, null, null),
    });
  }
  const entry = events.find(({ row }) => row.id === id);
  // Not listed (so archived or missing), or listed as an entity's lifespan: not this editor's.
  if (entry === undefined || items.find((item) => item.id === id)?.lifespanOf !== null) {
    return null;
  }
  const { row, version } = entry;
  const links = await repos.sources.listLinksForTarget('event', id, version.revision);
  const bodyDraft = await loadBodyDraft(repos, id, version.revision);
  const attached = await repos.events.listAssets(id, version.revision);
  const eventVersion = eventVersionOfRow(version);
  return eventEditorPageSchema.parse({
    data: {
      id,
      readiness: readinessSchema.parse(row.readiness),
      pin,
      version: eventVersion,
      revision: version.revision,
      bodyDraft,
      citations: citationsOf(links),
      participations: await loadParticipations(repos, id),
      rules: await loadRules(repos, id),
      assets: attached.map((asset) => ({
        assetId: asset.asset_id,
        caption: asset.caption,
        classification: asset.classification,
        ordering: asset.ordering,
      })),
      assetFiles: await loadAssetFiles(repos, [
        ...attached.map((asset) => asset.asset_id),
        ...imageIdsOf(eventVersion.body?.doc),
        ...imageIdsOf(bodyDraft?.doc),
      ]),
    },
    options: await readOptions(repos, entities, items, id, version.place_id),
  });
}

export async function loadAuthorEventEditor(
  db: SessionClient,
  id: string | null,
): Promise<EventEditorPage | null> {
  const repos = createRepositories(db);
  return loadEventEditor(repos, id, await readEditorPin(repos, 'event', id));
}
