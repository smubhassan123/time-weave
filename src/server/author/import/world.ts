import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { timingRuleOfVersion } from '@/server/release';
import { citationsOf } from '@/server/repo';
import type { Repositories, SourceLinkRow } from '@/server/repo';
import { entityTypeSchema } from '@/shared/model';
import type {
  CollectionNames,
  Citation,
  EntityType,
  EntityVersion,
  EventVersion,
  FeaturedComparisonVersion,
  ParticipationVersion,
  PassageLink,
  PassageVersion,
  ReadingPathItem,
  ReadingPathVersion,
  SourceVersion,
  TimingRule,
} from '@/shared/model';

import { entityVersionOfRow } from '../entities';
import { eventVersionOfRow, participationVersionOfRow } from '../events';
import { linkOfRow, passageVersionOfRow } from '../passage-catalog';
import {
  featuredComparisonVersionOfRow,
  readingPathItemOfRow,
  readingPathVersionOfRow,
} from '../paths';
import { sourceVersionOfRow } from '../sources';

type Methods<Name extends keyof Repositories, Method extends keyof Repositories[Name]> = Pick<
  Repositories[Name],
  Method
>;

/** The repository methods an import reads: every record in any state, with its current version. */
export interface ImportRepos {
  readonly entities: Methods<'entities', 'list' | 'getCurrentMany'>;
  readonly events: Methods<'events', 'list' | 'getCurrentMany'>;
  readonly participations: Methods<'participations', 'list' | 'getCurrentMany'>;
  readonly passages: Methods<
    'passages',
    'list' | 'getCurrentMany' | 'listAllLinks' | 'listCollections'
  >;
  readonly places: Methods<'places', 'list' | 'getCurrentMany'>;
  readonly timingRules: Methods<'timingRules', 'list' | 'getCurrentMany'>;
  readonly sources: Methods<'sources', 'list' | 'getCurrentMany' | 'listLinksForTargetType'>;
  readonly roles: Methods<'roles', 'list'>;
  readonly readingPaths: Methods<'readingPaths', 'list' | 'getCurrentMany' | 'listItems'>;
  readonly featuredComparisons: Methods<'featuredComparisons', 'list' | 'getCurrentMany'>;
}

interface Held {
  readonly id: string;
  readonly archived: boolean;
}

/** What the workspace holds now, as the model's shapes: what an incoming record is compared with. */
export interface World {
  readonly entities: readonly (Held & {
    readonly slug: string;
    readonly entityType: EntityType;
    readonly lifespanEventId: string;
    readonly version: EntityVersion;
    readonly citations: readonly Citation[];
  })[];
  readonly events: readonly (Held & {
    readonly slug: string;
    /** The entity whose lifespan this is, or `null`. */
    readonly ownerEntityId: string | null;
    readonly version: EventVersion;
    readonly citations: readonly Citation[];
  })[];
  readonly participations: readonly (Held & {
    readonly version: ParticipationVersion;
    readonly citations: readonly Citation[];
  })[];
  /** `rule` is `null` for a stored rule that does not read as its schema says. */
  readonly rules: readonly (Held & {
    readonly rule: TimingRule | null;
    readonly citations: readonly Citation[];
  })[];
  readonly sources: readonly (Held & { readonly version: SourceVersion })[];
  /** Each reading path with the steps of its current revision, in reading order. */
  readonly paths: readonly (Held & {
    readonly slug: string;
    readonly version: ReadingPathVersion;
    readonly items: readonly ReadingPathItem[];
  })[];
  readonly comparisons: readonly (Held & {
    readonly slug: string;
    readonly version: FeaturedComparisonVersion;
  })[];
  /** Each passage with the links of its current revision. */
  readonly passages: readonly (Held & {
    readonly version: PassageVersion;
    readonly links: readonly PassageLink[];
  })[];
  /** The hadith collections a reference can name. */
  readonly collections: CollectionNames;
  /** The places an event can be at, by name. */
  readonly places: readonly (Held & { readonly name: string })[];
  /** The roles a participation can be given: each key with its label. */
  readonly roles: ReadonlyMap<string, string>;
}

const archived = (row: { readonly archived_at: string | null }) => row.archived_at !== null;

/** Reads the whole workspace in any state, so a match can say a record is archived rather than missing. */
export async function loadWorld(repos: ImportRepos): Promise<World> {
  const all = { includeArchived: true };
  const [
    entityRows,
    eventRows,
    participationRows,
    ruleRows,
    sourceRows,
    pathRows,
    comparisonRows,
    passageRows,
    placeRows,
  ] = await Promise.all([
    repos.entities.list(all),
    repos.events.list(all),
    repos.participations.list(all),
    repos.timingRules.list(all),
    repos.sources.list(all),
    repos.readingPaths.list(all),
    repos.featuredComparisons.list(all),
    repos.passages.list(all),
    repos.places.list(all),
  ]);
  const roles = await repos.roles.list();
  const [collections, passageLinks] = await Promise.all([
    repos.passages.listCollections(),
    repos.passages.listAllLinks(),
  ]);
  // The links of each revision, found by passage and revision (a list is not searched for each passage).
  const linksOf = new Map<string, typeof passageLinks>();
  for (const link of passageLinks) {
    const key = `${link.passage_id}:${String(link.passage_revision)}`;
    linksOf.set(key, [...(linksOf.get(key) ?? []), link]);
  }
  const current = async <V>(
    rows: readonly { readonly id: string }[],
    read: (ids: string[]) => Promise<V[]>,
    ownerOf: (version: V) => string,
  ) =>
    new Map(
      (
        await inChunks(
          rows.map((row) => row.id),
          read,
        )
      ).map((version) => [ownerOf(version), version]),
    );
  const [
    entities,
    events,
    participations,
    rules,
    sources,
    pathVersions,
    comparisons,
    passages,
    places,
  ] = await Promise.all([
    current(
      entityRows,
      (ids) => repos.entities.getCurrentMany(ids),
      (v) => v.entity_id,
    ),
    current(
      eventRows,
      (ids) => repos.events.getCurrentMany(ids),
      (v) => v.event_id,
    ),
    current(
      participationRows,
      (ids) => repos.participations.getCurrentMany(ids),
      (v) => v.participation_id,
    ),
    current(
      ruleRows,
      (ids) => repos.timingRules.getCurrentMany(ids),
      (v) => v.rule_id,
    ),
    current(
      sourceRows,
      (ids) => repos.sources.getCurrentMany(ids),
      (v) => v.source_id,
    ),
    current(
      pathRows,
      (ids) => repos.readingPaths.getCurrentMany(ids),
      (v) => v.path_id,
    ),
    current(
      comparisonRows,
      (ids) => repos.featuredComparisons.getCurrentMany(ids),
      (v) => v.featured_comparison_id,
    ),
    current(
      passageRows,
      (ids) => repos.passages.getCurrentMany(ids),
      (v) => v.passage_id,
    ),
    current(
      placeRows,
      (ids) => repos.places.getCurrentMany(ids),
      (v) => v.place_id,
    ),
  ]);
  const pathItems = new Map(
    await Promise.all(
      pathRows.map(async (row) => {
        const revision = pathVersions.get(row.id)?.revision;
        const items =
          revision === undefined ? [] : await repos.readingPaths.listItems(row.id, revision);
        return [row.id, items.map(readingPathItemOfRow)] as const;
      }),
    ),
  );

  // The sources each record's current revision cites.
  const cited = new Map<string, SourceLinkRow[]>();
  for (const [type, versions] of [
    ['entity', entities],
    ['event', events],
    ['participation', participations],
    ['timing_rule', rules],
  ] as const) {
    for (const link of await repos.sources.listLinksForTargetType(type)) {
      if (versions.get(link.target_id)?.revision === link.target_revision) {
        cited.set(link.target_id, [...(cited.get(link.target_id) ?? []), link]);
      }
    }
  }
  const citationsOfRecord = (id: string): Citation[] => citationsOf(cited.get(id) ?? []);
  const versionOf = <V>(versions: ReadonlyMap<string, V>, id: string): V => {
    const version = versions.get(id);
    if (version === undefined) {
      throw new Error(`${id} has no version`);
    }
    return version;
  };

  return {
    entities: entityRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      slug: row.slug,
      entityType: entityTypeSchema.parse(row.entity_type),
      lifespanEventId: row.lifespan_event_id,
      version: entityVersionOfRow(versionOf(entities, row.id)),
      citations: citationsOfRecord(row.id),
    })),
    events: eventRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      slug: row.slug,
      ownerEntityId: row.owner_entity_id,
      version: eventVersionOfRow(versionOf(events, row.id)),
      citations: citationsOfRecord(row.id),
    })),
    participations: participationRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      version: participationVersionOfRow(versionOf(participations, row.id)),
      citations: citationsOfRecord(row.id),
    })),
    rules: ruleRows.map((row) => {
      const rule = timingRuleOfVersion(versionOf(rules, row.id));
      return {
        id: row.id,
        archived: archived(row),
        rule: typeof rule === 'string' ? null : rule,
        citations: citationsOfRecord(row.id),
      };
    }),
    sources: sourceRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      version: sourceVersionOfRow(versionOf(sources, row.id)),
    })),
    paths: pathRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      slug: row.slug,
      version: readingPathVersionOfRow(versionOf(pathVersions, row.id)),
      items: [...(pathItems.get(row.id) ?? [])].sort((a, b) => a.position - b.position),
    })),
    comparisons: comparisonRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      slug: row.slug,
      version: featuredComparisonVersionOfRow(versionOf(comparisons, row.id)),
    })),
    passages: passageRows.map((row) => {
      const version = versionOf(passages, row.id);
      return {
        id: row.id,
        archived: archived(row),
        version: passageVersionOfRow(version),
        links: (linksOf.get(`${row.id}:${String(version.revision)}`) ?? []).map(linkOfRow),
      };
    }),
    collections: collections.map((collection) => ({
      key: collection.key,
      nameEn: collection.name_en,
    })),
    places: placeRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      name: versionOf(places, row.id).name,
    })),
    roles: new Map(roles.map((role) => [role.key, role.label])),
  };
}
