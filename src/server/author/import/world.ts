import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { timingRuleOfVersion } from '@/server/release';
import type { ReleaseRepos } from '@/server/release';
import type { TableRow } from '@/server/repo';
import { entityTypeSchema, sourceVersionSchema } from '@/shared/model';
import type {
  EntityType,
  EntityVersion,
  EventVersion,
  FeaturedComparisonVersion,
  ParticipationVersion,
  ReadingPathItem,
  ReadingPathVersion,
  SourceVersion,
  TimingRule,
} from '@/shared/model';

import { entityVersionOfRow } from '../entities';
import { eventVersionOfRow, participationVersionOfRow } from '../events';
import {
  featuredComparisonVersionOfRow,
  readingPathItemOfRow,
  readingPathVersionOfRow,
} from '../paths';

/** The repository methods an import reads: every record in any state, with its current version. */
export type ImportRepos = Pick<
  ReleaseRepos,
  | 'entities'
  | 'events'
  | 'participations'
  | 'timingRules'
  | 'sources'
  | 'roles'
  | 'readingPaths'
  | 'featuredComparisons'
>;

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
    readonly sourceIds: readonly string[];
  })[];
  readonly events: readonly (Held & {
    readonly slug: string;
    /** The entity whose lifespan this is, or `null`. */
    readonly ownerEntityId: string | null;
    readonly version: EventVersion;
    readonly sourceIds: readonly string[];
  })[];
  readonly participations: readonly (Held & {
    readonly version: ParticipationVersion;
    readonly sourceIds: readonly string[];
  })[];
  /** `rule` is `null` for a stored rule that does not read as its schema says. */
  readonly rules: readonly (Held & {
    readonly rule: TimingRule | null;
    readonly sourceIds: readonly string[];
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
  /** The keys of the roles a participation can be given. */
  readonly roles: ReadonlySet<string>;
}

const archived = (row: { readonly archived_at: string | null }) => row.archived_at !== null;

function sourceVersionOfRow(row: TableRow<'source_versions'>): SourceVersion {
  return sourceVersionSchema.parse({
    kind: row.kind,
    title: row.title,
    author: row.author,
    locator: row.locator,
    url: row.url,
    note: row.note,
  });
}

/** Reads the whole workspace in any state, so a match can say a record is archived rather than missing. */
export async function loadWorld(repos: ImportRepos): Promise<World> {
  const all = { includeArchived: true };
  const [entityRows, eventRows, participationRows, ruleRows, sourceRows, pathRows, comparisonRows] =
    await Promise.all([
      repos.entities.list(all),
      repos.events.list(all),
      repos.participations.list(all),
      repos.timingRules.list(all),
      repos.sources.list(all),
      repos.readingPaths.list(all),
      repos.featuredComparisons.list(all),
    ]);
  const roles = await repos.roles.list();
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
  const [entities, events, participations, rules, sources, pathVersions, comparisons] =
    await Promise.all([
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
  const cited = new Map<string, Set<string>>();
  for (const [type, versions] of [
    ['entity', entities],
    ['event', events],
    ['participation', participations],
    ['timing_rule', rules],
  ] as const) {
    for (const link of await repos.sources.listLinksForTargetType(type)) {
      if (versions.get(link.target_id)?.revision === link.target_revision) {
        cited.set(link.target_id, (cited.get(link.target_id) ?? new Set()).add(link.source_id));
      }
    }
  }
  const sourceIdsOf = (id: string): string[] => [...(cited.get(id) ?? [])].sort();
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
      sourceIds: sourceIdsOf(row.id),
    })),
    events: eventRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      slug: row.slug,
      ownerEntityId: row.owner_entity_id,
      version: eventVersionOfRow(versionOf(events, row.id)),
      sourceIds: sourceIdsOf(row.id),
    })),
    participations: participationRows.map((row) => ({
      id: row.id,
      archived: archived(row),
      version: participationVersionOfRow(versionOf(participations, row.id)),
      sourceIds: sourceIdsOf(row.id),
    })),
    rules: ruleRows.map((row) => {
      const rule = timingRuleOfVersion(versionOf(rules, row.id));
      return {
        id: row.id,
        archived: archived(row),
        rule: typeof rule === 'string' ? null : rule,
        sourceIds: sourceIdsOf(row.id),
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
    roles: new Set(roles.map((role) => role.key)),
  };
}
