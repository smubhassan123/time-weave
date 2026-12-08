import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { createStageTimer } from '@/server/helpers/stage-timer';
import type { StageTimer } from '@/server/helpers/stage-timer';
import type { TableRow } from '@/server/repo';
import type { FeaturedComparisonPlanVersion } from '@/server/repo/featured-comparisons';
import type { ParticipationPlanVersion } from '@/server/repo/participations';
import type { ReadingPathItemPlanRow, ReadingPathPlanVersion } from '@/server/repo/reading-paths';
import type { TimingRulePlanVersion } from '@/server/repo/timing-rules';
import { roleTimingPropertySchema, timingRuleSchema } from '@/shared/model';
import type { RoleTimingProperty, TimingRule } from '@/shared/model';

import { createReferences, readEntries } from './catalog';
import type {
  Entry,
  EntityEntry,
  EventEntry,
  Known,
  PlaceEntry,
  References,
  SourceEntry,
} from './catalog';
import type { ReleaseRepos } from './deps';
import { lifespanProblems } from './lifespan';
import { readPassages } from './passages';
import type { PassageEntry } from './passages';
import { createDeriveLookup, readText } from './rich-text';
import type { TextDoc } from './rich-text';
import type { ItemRef, ValidationProblem } from './types';

export type ParticipationEntry = Entry<TableRow<'participations'>, ParticipationPlanVersion>;
export type RuleEntry = Entry<TableRow<'timing_rules'>, TimingRulePlanVersion> & {
  readonly rule: TimingRule;
};
export type PathEntry = Entry<TableRow<'reading_paths'>, ReadingPathPlanVersion> & {
  readonly items: readonly ReadingPathItemPlanRow[];
};
export type ComparisonEntry = Entry<
  TableRow<'featured_comparisons'>,
  FeaturedComparisonPlanVersion
>;

/**
 * Plan 7.5 step 2: the current version of every item a release holds, read from the workspace.
 *
 * - An entity, reading path, or featured comparison is in when it is ready and not archived
 *   (with `includeDrafts`, whatever its readiness: the author's preview, M70).
 * - An event is in when it is not archived and, if it is a lifespan, its owner is in; any other
 *   event must be ready. A lifespan follows its owner.
 * - A passage is in when it is ready and not archived, with the links of its pinned revision.
 * - A participation is in when its entity and its event are both in; otherwise it is left out
 *   without a word (plan 7.4: excluding a draft excludes its participations).
 * - A rule has no readiness: it is in when its event A is in. Its event B must then be in too,
 *   which the checks report.
 * - Sources and places are in when an item that is in refers to them (a link, an event's place,
 *   a citation in a text), and are not archived.
 *
 * `problems` holds what could not be read at all (a rule or text that does not match its
 * schema). Whether what items refer to is in the release is checked by `checkManifest`.
 */
export interface Manifest {
  readonly entities: readonly EntityEntry[];
  readonly events: readonly EventEntry[];
  readonly participations: readonly ParticipationEntry[];
  readonly rules: readonly RuleEntry[];
  readonly sources: readonly SourceEntry[];
  readonly places: readonly PlaceEntry[];
  readonly readingPaths: readonly PathEntry[];
  readonly comparisons: readonly ComparisonEntry[];
  readonly passages: readonly PassageEntry[];
  /** The hadith collections, which a hadith's reference is named with. */
  readonly collections: readonly TableRow<'hadith_collections'>[];
  /** The attachments of the pinned revision of each event. */
  readonly eventAssets: readonly TableRow<'event_assets'>[];
  /** The sources cited by the pinned revision of each entity, event, participation, and rule. */
  readonly sourceLinks: readonly {
    readonly target: ItemRef;
    readonly sourceId: string;
    /** Where in the source the citation points, if it says. */
    readonly locator: string | null;
  }[];
  /** Every rich-text field of an item in the release, derived. */
  readonly texts: readonly TextDoc[];
  /** The file of every image a text uses and every attachment: `null` when there is no such asset. */
  readonly assets: ReadonlyMap<string, TableRow<'assets'> | null>;
  /** Role key to timing property, for the compiler. */
  readonly roles: ReadonlyMap<string, RoleTimingProperty>;
  readonly references: References;
  readonly problems: readonly ValidationProblem[];
}

/**
 * What a manifest is read for. A release holds the ready items (`includeDrafts` false, the
 * default). The author's preview (M70) holds every item that is not archived, so a draft shows
 * as it will once it is ready.
 */
export interface ManifestOptions {
  readonly includeDrafts?: boolean;
  /** Where the stages are timed (`manifest`, the reads; `derive`, the rich text). Without one they are not kept. */
  readonly timer?: StageTimer;
}

const byId = <T extends { readonly row: { readonly id: string } }>(entries: Iterable<T>): T[] =>
  [...entries].sort((a, b) => (a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0));

function known<R extends { readonly archived_at: string | null }, V>(
  entries: ReadonlyMap<string, Entry<R, V>>,
  name: (version: V) => string,
  redirectTo: (row: R) => string | null = () => null,
): Map<string, Known> {
  return new Map(
    [...entries].map(([id, { row, version }]) => [
      id,
      { archived: row.archived_at !== null, redirectTo: redirectTo(row), name: name(version) },
    ]),
  );
}

/** The stored rule of a version row, or the reasons it does not match the model's schema. */
export function timingRuleOfVersion(version: TimingRulePlanVersion): TimingRule | string {
  const eventA =
    version.event_a_endpoint === null
      ? { eventId: version.event_a_id }
      : { eventId: version.event_a_id, endpoint: version.event_a_endpoint };
  const eventB =
    version.event_b_id === null
      ? {}
      : {
          eventB:
            version.event_b_endpoint === null
              ? { eventId: version.event_b_id }
              : { eventId: version.event_b_id, endpoint: version.event_b_endpoint },
        };
  const parsed = timingRuleSchema.safeParse({
    kind: version.kind,
    eventA,
    ...eventB,
    definition: version.definition,
    definitionSchemaVersion: version.definition_schema_version,
    originalText: version.original_text,
    sourceCalendar: version.source_calendar,
    sourcePrecision: version.source_precision,
    yearCountForm: version.year_count_form,
    normalizationState: version.normalization_state,
    normalizationPolicyVersion: version.normalization_policy_version,
  });
  return parsed.success
    ? parsed.data
    : parsed.error.issues
        .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
        .join('; ');
}

/** The kinds of item whose pinned revision cites sources. */
const SOURCE_LINK_TARGETS = ['entity', 'event', 'participation', 'timing_rule'] as const;

/**
 * Every participation with its current version, in any state: whether its entity and its event
 * are in is decided once they are read. One without a version is left out, as it never counts.
 */
async function readParticipations(repos: ReleaseRepos): Promise<ParticipationEntry[]> {
  const rows = await repos.participations.list();
  const versions = new Map(
    (
      await inChunks(
        rows.map((row) => row.id),
        (ids) => repos.participations.getCurrentManyForPlan(ids),
      )
    ).map((version) => [version.participation_id, version]),
  );
  return rows.flatMap((row) => {
    const version = versions.get(row.id);
    return version === undefined ? [] : [{ row, version }];
  });
}

export async function readManifest(
  repos: ReleaseRepos,
  options: ManifestOptions = {},
): Promise<Manifest> {
  const problems: ValidationProblem[] = [];
  const { includeDrafts = false, timer = createStageTimer() } = options;
  /** A record is in when it is not archived and, unless drafts are in, ready. */
  const isIn = (row: { readonly archived_at: string | null; readonly readiness: string }) =>
    row.archived_at === null && (includeDrafts || row.readiness === 'ready');

  // The reads do not depend on each other, so they go out together (a request takes a few tens
  // of milliseconds, and one after another they add up). What is in and what is not is decided
  // afterwards, from what they answered. Every record is read in any state: the releasable ones
  // are chosen from these.
  const [
    entities,
    events,
    paths,
    comparisons,
    sources,
    places,
    { passages, collections },
    participationEntries,
    ruleEntries,
    allEventAssets,
    linksByType,
    roleRows,
  ] = await timer.time('manifest', () =>
    Promise.all([
      readEntries(
        'entities',
        () => repos.entities.list({ includeArchived: true }),
        (ids) => repos.entities.getCurrentManyForPlan(ids),
        (version) => version.entity_id,
      ),
      readEntries(
        'events',
        () => repos.events.list({ includeArchived: true }),
        (ids) => repos.events.getCurrentManyForPlan(ids),
        (version) => version.event_id,
      ),
      readEntries(
        'reading_paths',
        () => repos.readingPaths.list({ includeArchived: true }),
        (ids) => repos.readingPaths.getCurrentManyForPlan(ids),
        (version) => version.path_id,
      ),
      readEntries(
        'featured_comparisons',
        () => repos.featuredComparisons.list({ includeArchived: true }),
        (ids) => repos.featuredComparisons.getCurrentManyForPlan(ids),
        (version) => version.featured_comparison_id,
      ),
      readEntries(
        'sources',
        () => repos.sources.list({ includeArchived: true }),
        (ids) => repos.sources.getCurrentManyForPlan(ids),
        (version) => version.source_id,
      ),
      readEntries(
        'places',
        () => repos.places.list({ includeArchived: true }),
        (ids) => repos.places.getCurrentManyForPlan(ids),
        (version) => version.place_id,
      ),
      readPassages(repos, problems, includeDrafts),
      readParticipations(repos),
      // A rule is in when its event A is. One that does not read as a rule is a problem, not an item.
      readEntries(
        'timing_rules',
        () => repos.timingRules.list(),
        (ids) => repos.timingRules.getCurrentManyForPlan(ids),
        (version) => version.rule_id,
      ),
      repos.events.listAllAssets(),
      Promise.all(SOURCE_LINK_TARGETS.map((type) => repos.sources.listLinksForTargetType(type))),
      repos.roles.list({ includeArchived: true }),
    ]),
  );

  const liveEntities = new Map([...entities].filter(([, { row }]) => isIn(row)));
  const liveEvents = new Map(
    [...events].filter(([, { row }]) => {
      if (row.archived_at !== null) {
        return false;
      }
      return row.owner_entity_id === null ? isIn(row) : liveEntities.has(row.owner_entity_id);
    }),
  );
  const livePaths = new Map([...paths].filter(([, { row }]) => isIn(row)));
  const liveComparisons = new Map([...comparisons].filter(([, { row }]) => isIn(row)));
  const liveSources = new Set(
    [...sources].filter(([, { row }]) => row.archived_at === null).map(([id]) => id),
  );
  const livePlaces = new Set(
    [...places].filter(([, { row }]) => row.archived_at === null).map(([id]) => id),
  );

  const references = createReferences(
    {
      entity: known(
        entities,
        (version) => version.display_name,
        (row) => row.redirect_to_entity_id,
      ),
      event: known(
        events,
        (version) => version.title,
        (row) => row.redirect_to_event_id,
      ),
      source: known(sources, (version) => version.title),
      place: known(places, (version) => version.name),
    },
    {
      entity: new Set(liveEntities.keys()),
      event: new Set(liveEvents.keys()),
      source: liveSources,
      place: livePlaces,
    },
    {
      reading_path: new Map([...paths].map(([id, { version }]) => [id, version.title])),
      featured_comparison: new Map(
        [...comparisons].map(([id, { version }]) => [id, version.title]),
      ),
      passage: new Map(passages.map(({ row, label }) => [row.id, label])),
    },
  );

  problems.push(...lifespanProblems(entities, events, references));

  // Participations join an entity to an event that are both in.
  const participations = participationEntries.filter(
    ({ row }) => liveEntities.has(row.entity_id) && liveEvents.has(row.event_id),
  );

  const rules: RuleEntry[] = [];
  for (const entry of ruleEntries.values()) {
    if (!liveEvents.has(entry.version.event_a_id)) {
      continue;
    }
    const rule = timingRuleOfVersion(entry.version);
    if (typeof rule === 'string') {
      problems.push({
        code: 'invalid_data',
        item: { type: 'timing_rule', id: entry.row.id },
        refers: null,
        message: `Timing rule ${entry.row.id} cannot be read: ${rule}`,
      });
    } else {
      rules.push({ ...entry, rule });
    }
  }

  const readingPaths: PathEntry[] = await timer.time('manifest', () =>
    Promise.all(
      [...livePaths.values()].map(async (entry) => ({
        ...entry,
        items: await repos.readingPaths.listItemsForPlan(entry.row.id, entry.version.revision),
      })),
    ),
  );

  const pinned = {
    event: new Map([...liveEvents].map(([id, { version }]) => [id, version.revision])),
    entity: new Map([...liveEntities].map(([id, { version }]) => [id, version.revision])),
    participation: new Map(participations.map(({ row, version }) => [row.id, version.revision])),
    timing_rule: new Map(rules.map(({ row, version }) => [row.id, version.revision])),
  };
  const eventAssets = allEventAssets.filter(
    (asset) => pinned.event.get(asset.event_id) === asset.revision,
  );
  const sourceLinks = SOURCE_LINK_TARGETS.flatMap((type, index) =>
    (linksByType[index] ?? []).flatMap((link) =>
      pinned[type].get(link.target_id) === link.target_revision
        ? [
            {
              target: { type, id: link.target_id },
              sourceId: link.source_id,
              locator: link.locator,
            },
          ]
        : [],
    ),
  );

  // Rich text, from every item that is in, read with every entity's names (any state) so that
  // a mention of a draft entity can be named in the problem rather than failing to read.
  const stopDerive = timer.start('derive');
  const lookup = createDeriveLookup(entities);
  const texts: TextDoc[] = [];
  const add = (text: TextDoc | null) => {
    if (text !== null) {
      texts.push(text);
    }
  };
  for (const { row, version } of liveEntities.values()) {
    const owner: ItemRef = { type: 'entity', id: row.id };
    const stored = { doc: version.about, schemaVersion: version.about_schema_version };
    add(readText('about', owner, 'about', stored, lookup, problems));
  }
  for (const { row, version } of liveEvents.values()) {
    const owner: ItemRef = { type: 'event', id: row.id };
    const stored = { doc: version.body, schemaVersion: version.body_schema_version };
    add(readText('story', owner, 'story', stored, lookup, problems));
  }
  for (const { row, version } of participations) {
    const owner: ItemRef = { type: 'participation', id: row.id };
    const stored = { doc: version.narrative, schemaVersion: version.narrative_schema_version };
    add(readText('account', owner, 'account', stored, lookup, problems));
  }
  for (const { row, items } of readingPaths) {
    for (const item of items) {
      const owner: ItemRef = { type: 'reading_path', id: row.id };
      const stored = { doc: item.narrative, schemaVersion: item.narrative_schema_version };
      const where = `note of step ${String(item.position + 1)}`;
      add(readText('pathNote', owner, where, stored, lookup, problems));
    }
  }

  for (const { row, version } of passages) {
    const owner: ItemRef = { type: 'passage', id: row.id };
    const stored = { doc: version.note, schemaVersion: version.note_schema_version };
    add(readText('passage', owner, 'note', stored, lookup, problems));
  }

  stopDerive();

  // Sources and places that items in the release refer to.
  const sourceIds = new Set([
    ...sourceLinks.map((link) => link.sourceId),
    ...passages.flatMap(({ version }) => (version.source_id === null ? [] : [version.source_id])),
    ...texts.flatMap((text) => text.derived.refs.sources),
  ]);
  const placeIds = new Set(
    [...liveEvents.values()].flatMap(({ version }) =>
      version.place_id === null ? [] : [version.place_id],
    ),
  );

  const assetIds = [
    ...new Set([
      ...texts.flatMap((text) => text.images.map((image) => image.assetId)),
      ...eventAssets.map((attachment) => attachment.asset_id),
    ]),
  ];
  const assets = new Map(
    await timer.time('manifest', () =>
      Promise.all(assetIds.map(async (id) => [id, await repos.assets.get(id)] as const)),
    ),
  );

  const roles = new Map(
    roleRows.map((role) => [role.key, roleTimingPropertySchema.parse(role.timing_property)]),
  );

  const referenced = <V>(all: ReadonlyMap<string, V>, ids: ReadonlySet<string>) =>
    [...ids].sort().flatMap((id) => {
      const entry = all.get(id);
      return entry === undefined ? [] : [entry];
    });

  return {
    entities: byId(liveEntities.values()),
    events: byId(liveEvents.values()),
    participations: byId(participations),
    rules: byId(rules),
    sources: referenced(sources, new Set([...sourceIds].filter((id) => liveSources.has(id)))),
    places: referenced(places, new Set([...placeIds].filter((id) => livePlaces.has(id)))),
    readingPaths: byId(readingPaths),
    comparisons: byId(liveComparisons.values()),
    passages: byId(passages),
    collections,
    eventAssets,
    sourceLinks,
    texts,
    assets,
    roles,
    references,
    problems,
  };
}
