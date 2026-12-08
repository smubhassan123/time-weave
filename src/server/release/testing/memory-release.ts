import 'server-only';

import { parseNonEmptyNumrange } from '@/server/codec/numrange';
import type { ResolvedEvent, ResultExplanation, TableName, TableRow } from '@/server/repo';
import { ENTITY_PLAN_COLUMNS } from '@/server/repo/entities';
import { EVENT_PLAN_COLUMNS } from '@/server/repo/events';
import { COMPARISON_PLAN_COLUMNS } from '@/server/repo/featured-comparisons';
import { PARTICIPATION_PLAN_COLUMNS } from '@/server/repo/participations';
import { PASSAGE_PLAN_COLUMNS } from '@/server/repo/passages';
import { PLACE_PLAN_COLUMNS } from '@/server/repo/places';
import { PATH_ITEM_PLAN_COLUMNS, PATH_PLAN_COLUMNS } from '@/server/repo/reading-paths';
import { SOURCE_PLAN_COLUMNS } from '@/server/repo/sources';
import { RULE_PLAN_COLUMNS } from '@/server/repo/timing-rules';
import { starterRoles } from '@/shared/conventions';
import { STARTER_HADITH_COLLECTIONS } from '@/shared/model';
import type {
  AccountField,
  EntityVersion,
  EventVersion,
  PassageLink,
  PassageVersion,
  PathNoteField,
  ParticipationVersion,
  StoryField,
  TimingRule,
} from '@/shared/model';
import type { Json } from '@/shared/types';

import {
  entityVersionRow,
  eventVersionRow,
  participationVersionRow,
  passageLinkRows,
  passageVersionRow,
  placeVersionRow,
  readingPathItemRows,
  readingPathVersionRow,
  sourceVersionRow,
  timingRuleVersionRow,
} from '../../workspace/rows';
import type { ReleaseDeps } from '../deps';
import { DEFAULT_PUBLISH_LIMITS } from '../limits';
import type { PublishDeps } from '../publish';
import type { VerifyDeps } from '../verify';

type Row = Record<string, unknown>;

const TIME = '2026-01-01T00:00:00.000Z';

/** Where a revision of each kind of record keeps the id of the record it belongs to. */
const OWNER_COLUMN = {
  entity_versions: 'entity_id',
  event_versions: 'event_id',
  participation_versions: 'participation_id',
  timing_rule_versions: 'rule_id',
  source_versions: 'source_id',
  place_versions: 'place_id',
  reading_path_versions: 'path_id',
  featured_comparison_versions: 'featured_comparison_id',
  passage_versions: 'passage_id',
} as const;

type VersionTable = keyof typeof OWNER_COLUMN;

/** A story or account of the body columns the builder reads (it derives the rest itself). */
const columns = (field: StoryField | AccountField | null) =>
  field === null
    ? null
    : { doc: field.doc, schemaVersion: field.schemaVersion, text: '', search: '', refs: {} };

export interface MemoryRelease {
  readonly deps: ReleaseDeps;
  /** The rows of every table, which `createMemoryWorkspace` can write into. */
  readonly tables: Record<string, Row[]>;
  /**
   * What `publish` needs besides `deps`: operations and the site state, which behave as the
   * database function `advance_site_state` does; the default limits; a purge that does
   * nothing; and a clock that stands still until a test moves `clock.ms`.
   */
  readonly publishDeps: PublishDeps;
  readonly operations: readonly TableRow<'operations'>[];
  /**
   * What `verifyRelease` needs: the same rows read back as a release pins them, the graphs
   * written to Storage, and `storedFiles`, the keys of the objects the bucket holds (every
   * verified asset the test adds is in it, and a test removes a key to lose the file).
   */
  readonly verifyDeps: VerifyDeps;
  readonly storedFiles: Set<string>;
  /** The live pointer. A test sets it to stand for another publish that moved it. */
  readonly siteState: { current_release_id: string | null };
  readonly clock: { ms: number };
  /** Every write the builder made, in order, as a short label. */
  readonly log: string[];
  /** The JSON written to Storage, by key. */
  readonly artifacts: ReadonlyMap<string, unknown>;
  readonly results: readonly TableRow<'component_results'>[];
  /** What each result was written with, by result id. */
  readonly written: ReadonlyMap<
    string,
    { events: Omit<ResolvedEvent, 'component_result_id'>[]; explanations: ResultExplanation[] }
  >;
  readonly releases: readonly TableRow<'releases'>[];
  readonly items: readonly TableRow<'release_items'>[];
  readonly searchDocuments: readonly TableRow<'release_search_documents'>[];
  readonly links: readonly TableRow<'release_components'>[];

  /** An entity and its lifespan event, with the same readiness and archive state. */
  entity(
    id: string,
    lifespanId: string,
    options?: {
      version?: EntityVersion;
      lifespan?: EventVersion;
      readiness?: 'ready' | 'draft';
      archived?: boolean;
    },
  ): void;
  event(
    id: string,
    version: EventVersion,
    options?: {
      readiness?: 'ready' | 'draft';
      archived?: boolean;
      ownerEntityId?: string;
      /** The event's slug, which is its id unless a test needs another (an era's key). */
      slug?: string;
    },
  ): void;
  participation(id: string, version: ParticipationVersion, options?: { archived?: boolean }): void;
  rule(id: string, rule: TimingRule, options?: { archived?: boolean }): void;
  place(id: string, name: string, options?: { archived?: boolean }): void;
  source(id: string, title: string, options?: { archived?: boolean }): void;
  link(sourceId: string, targetType: string, targetId: string, targetRevision?: number): void;
  path(
    id: string,
    items: { eventId: string; narrative?: PathNoteField | null; itemId?: string }[],
    options?: {
      title?: string;
      summary?: string;
      readiness?: 'ready' | 'draft';
      perspectiveEntityId?: string;
    },
  ): void;
  comparison(
    id: string,
    entityIds: string[],
    options?: { title?: string; readiness?: 'ready' | 'draft' },
  ): void;
  /** A passage (a draft unless `readiness` says ready) with the links of its first revision. */
  passage(
    id: string,
    version: PassageVersion,
    links?: readonly PassageLink[],
    options?: { readiness?: 'ready' | 'draft'; archived?: boolean },
  ): void;
  asset(id: string, status?: 'pending' | 'verified' | 'rejected', mediaType?: string): void;
  eventAsset(
    eventId: string,
    assetId: string,
    fields: { caption: string | null; classification: string | null },
  ): void;
  /** Writes the next revision of a record: its latest revision with these columns changed. */
  revise(table: VersionTable, id: string, patch: Row): void;
  /** Writes the next revision of a rule from a model rule. */
  reviseRule(id: string, rule: TimingRule): void;
  /** Changes columns of an identity row, such as `readiness` or `archived_at`. */
  update(table: TableName, id: string, patch: Row): void;
  /** Removes a rule or other row outright, as a test of what a build does without it. */
  remove(table: TableName, id: string): void;
}

/**
 * In-memory stand-ins for the repositories the release builder uses, and for Storage. They
 * answer the way the database does for what the builder asks (current revision, archived rows
 * hidden unless asked for, an unreachable candidate), and record every write in order. They
 * check nothing else: the migration's hand checks cover the database's own rules.
 */
export function createMemoryRelease(): MemoryRelease {
  const tables: Record<string, Row[]> = {};
  const rowsOf = (table: string): Row[] => (tables[table] ??= []);
  const log: string[] = [];
  const artifacts = new Map<string, unknown>();
  const written = new Map<
    string,
    { events: Omit<ResolvedEvent, 'component_result_id'>[]; explanations: ResultExplanation[] }
  >();
  let nextId = 0;
  // Ids look like the database's uuids, so what a service builds from them passes the model's schemas.
  const newId = () => `00000000-0000-4000-9000-${String((nextId += 1)).padStart(12, '0')}`;

  const typed = <T extends TableName>(_table: T, rows: Row[]) => rows as unknown as TableRow<T>[];
  const insert = (table: string, row: Row) => {
    rowsOf(table).push({ created_at: TIME, ...row });
  };

  const live = <T extends TableName>(table: T, options?: { includeArchived?: boolean }) =>
    Promise.resolve(
      typed(
        table,
        rowsOf(table)
          .filter((row) => options?.includeArchived === true || row.archived_at === null)
          .sort((a, b) => String(a.id).localeCompare(String(b.id))),
      ),
    );

  /**
   * The current version of each of `ids`. With `columns` (a repository's select list), only
   * those columns are kept, as the database answers, so a read of one that was left out fails a test.
   */
  const currentMany = <T extends TableName>(table: T, owner: string, columns?: string) => {
    const keep = columns?.split(',');
    const only = (row: Row): Row =>
      keep === undefined ? row : Object.fromEntries(keep.map((column) => [column, row[column]]));
    return (ids: readonly string[]) => {
      const best = new Map<string, Row>();
      for (const row of rowsOf(table)) {
        const id = String(row[owner]);
        const held = best.get(id);
        if (
          ids.includes(id) &&
          (held === undefined || Number(row.revision) > Number(held.revision))
        ) {
          best.set(id, row);
        }
      }
      return Promise.resolve(typed(table, [...best.values()].map(only)));
    };
  };

  /**
   * Both reads of a version table: the whole row (`getCurrentMany`, which the author services
   * use) and the plan's columns only (`getCurrentManyForPlan`, which the release plan uses).
   */
  const versions = <T extends TableName>(table: T, owner: string, columns: string) => ({
    getCurrentMany: currentMany(table, owner),
    getCurrentManyForPlan: currentMany(table, owner, columns),
  });

  const itemsOf = (pathId: string, revision: number): Row[] =>
    rowsOf('reading_path_items')
      .filter((row) => row.path_id === pathId && row.revision === revision)
      .sort((a, b) => Number(a.position) - Number(b.position));

  const decodedWindows = <R extends { readonly view_window: unknown }>(found: R[]) =>
    found.map((row) => ({
      ...row,
      view_window:
        typeof row.view_window === 'string' ? parseNonEmptyNumrange(row.view_window) : null,
    }));

  // The author services read the whole items and versions, which the plan's repositories also offer
  // with only the plan's columns.
  const pathItems = {
    listItems: (pathId: string, revision: number) =>
      Promise.resolve(typed('reading_path_items', itemsOf(pathId, revision))),
    listItemsForPlan: (pathId: string, revision: number) =>
      Promise.resolve(
        typed(
          'reading_path_items',
          itemsOf(pathId, revision).map((row) =>
            Object.fromEntries(
              PATH_ITEM_PLAN_COLUMNS.split(',').map((column) => [column, row[column]]),
            ),
          ),
        ),
      ),
  };

  // A window a test saved through the workspace is range text, which the repository reads as bounds.
  const comparisonVersions = {
    getCurrentMany: async (ids: readonly string[]) =>
      decodedWindows(
        await currentMany('featured_comparison_versions', 'featured_comparison_id')(ids),
      ),
    getCurrentManyForPlan: async (ids: readonly string[]) =>
      decodedWindows(
        await currentMany(
          'featured_comparison_versions',
          'featured_comparison_id',
          COMPARISON_PLAN_COLUMNS,
        )(ids),
      ),
  };

  const identity = (table: string, id: string, extra: Row = {}) => {
    insert(table, { id, archived_at: null, ...extra });
  };

  const storedFiles = new Set<string>();
  const siteState: { current_release_id: string | null } = { current_release_id: null };
  const clock = { ms: Date.parse(TIME) };
  const operationRow = (id: string): Row => {
    const found = rowsOf('operations').find((candidate) => candidate.id === id);
    if (found === undefined) {
      throw new Error(`operation ${id} does not exist`);
    }
    return found;
  };

  const world: MemoryRelease = {
    tables,
    log,
    siteState,
    clock,
    get operations() {
      return typed('operations', rowsOf('operations'));
    },
    artifacts,
    written,
    get results() {
      return typed('component_results', rowsOf('component_results'));
    },
    get releases() {
      return typed('releases', rowsOf('releases'));
    },
    get items() {
      return typed('release_items', rowsOf('release_items'));
    },
    get searchDocuments() {
      return typed('release_search_documents', rowsOf('release_search_documents'));
    },
    get links() {
      return typed('release_components', rowsOf('release_components'));
    },

    deps: {
      artifacts: {
        putJson: (key, value) => {
          log.push(`artifact:${key}`);
          artifacts.set(key, value);
          return Promise.resolve();
        },
      },
      repos: {
        entities: {
          list: (options) => live('entities', options),
          ...versions('entity_versions', 'entity_id', ENTITY_PLAN_COLUMNS),
        },
        events: {
          list: (options) => live('events', options),
          ...versions('event_versions', 'event_id', EVENT_PLAN_COLUMNS),
          listAllAssets: () => Promise.resolve(typed('event_assets', rowsOf('event_assets'))),
        },
        participations: {
          list: (options) => live('participations', options),
          ...versions('participation_versions', 'participation_id', PARTICIPATION_PLAN_COLUMNS),
        },
        timingRules: {
          list: (options) => live('timing_rules', options),
          ...versions('timing_rule_versions', 'rule_id', RULE_PLAN_COLUMNS),
        },
        sources: {
          list: (options) => live('sources', options),
          ...versions('source_versions', 'source_id', SOURCE_PLAN_COLUMNS),
          listLinksForTargetType: (targetType) =>
            Promise.resolve(
              typed(
                'source_links',
                rowsOf('source_links').filter((row) => row.target_type === targetType),
              ),
            ),
        },
        places: {
          list: (options) => live('places', options),
          ...versions('place_versions', 'place_id', PLACE_PLAN_COLUMNS),
        },
        readingPaths: {
          list: (options) => live('reading_paths', options),
          ...versions('reading_path_versions', 'path_id', PATH_PLAN_COLUMNS),
          ...pathItems,
        },
        featuredComparisons: {
          list: (options) => live('featured_comparisons', options),
          ...comparisonVersions,
        },
        passages: {
          list: (options) => live('passages', options),
          ...versions('passage_versions', 'passage_id', PASSAGE_PLAN_COLUMNS),
          listAllLinks: () => Promise.resolve(typed('passage_links', rowsOf('passage_links'))),
          listCollections: () =>
            Promise.resolve(typed('hadith_collections', rowsOf('hadith_collections'))),
        },
        assets: {
          get: (id) =>
            Promise.resolve(
              typed(
                'assets',
                rowsOf('assets').filter((row) => row.id === id),
              )[0] ?? null,
            ),
        },
        roles: { list: () => Promise.resolve(typed('roles', rowsOf('roles'))) },
        results: {
          findByHashes: (hashes, versions) =>
            Promise.resolve(
              typed(
                'component_results',
                rowsOf('component_results').filter(
                  (row) =>
                    hashes.includes(String(row.input_hash)) &&
                    row.normalizer_version === versions.normalizer_version &&
                    row.compiler_version === versions.compiler_version &&
                    row.solver_version === versions.solver_version,
                ),
              ),
            ),
          write: (result, events, explanations) => {
            const id = newId();
            log.push(`result:${result.input_hash}`);
            insert('component_results', { id, ...result });
            written.set(id, { events: [...events], explanations: [...explanations] });
            return Promise.resolve(id);
          },
        },
        releases: {
          insertCandidate: (candidate) => {
            log.push('release');
            const id = newId();
            const release = {
              id,
              number: null,
              published_at: null,
              parent_release_id: null,
              notes: null,
              ...candidate,
            };
            insert('releases', release);
            return Promise.resolve(release as unknown as TableRow<'releases'>);
          },
          addItems: (releaseId, items) => {
            log.push('items');
            for (const item of items) {
              insert('release_items', { release_id: releaseId, ...item });
            }
            return Promise.resolve();
          },
          addSearchDocuments: (documents) => {
            log.push('search');
            for (const document of documents) {
              insert('release_search_documents', { ...document });
            }
            return Promise.resolve();
          },
          linkComponents: (releaseId, resultIds) => {
            log.push('link');
            for (const id of resultIds) {
              if (!rowsOf('component_results').some((row) => row.id === id)) {
                throw new Error(`component result ${id} does not exist`);
              }
              insert('release_components', { release_id: releaseId, component_result_id: id });
            }
            return Promise.resolve();
          },
        },
      },
    },

    storedFiles,
    get verifyDeps(): VerifyDeps {
      const pins = (releaseId: string, type: string) =>
        rowsOf('release_items').filter(
          (item) => item.release_id === releaseId && item.item_type === type,
        );
      const versionOf = (table: string, owner: string, pin: Row) =>
        rowsOf(table).find((row) => row[owner] === pin.item_id && row.revision === pin.revision);
      const pinnedRows = (releaseId: string, type: string, table: string, owner: string) =>
        pins(releaseId, type).flatMap((pin) => {
          const version = versionOf(table, owner, pin);
          return version === undefined ? [] : [{ pin, version }];
        });
      const identityOf = (table: string, id: unknown) =>
        rowsOf(table).find((row) => row.id === id) ?? {};
      return {
        release: (number) => {
          const release = rowsOf('releases').find(
            (row) => row.number === number && row.published_at !== null,
          );
          if (release === undefined) {
            return Promise.reject(new Error(`no published release ${String(number)}`));
          }
          return Promise.resolve({
            id: String(release.id),
            number,
            normalizerVersion: String(release.normalizer_version),
          } as unknown as Awaited<ReturnType<VerifyDeps['release']>>);
        },
        repos: {
          releases: {
            get: (id) =>
              Promise.resolve(
                typed(
                  'releases',
                  rowsOf('releases').filter((row) => row.id === id),
                )[0] ?? null,
              ),
            listComponents: (releaseId) =>
              Promise.resolve(
                typed(
                  'release_components',
                  rowsOf('release_components').filter((row) => row.release_id === releaseId),
                ),
              ),
          },
          pinnedInputs: {
            entities: (release) =>
              Promise.resolve(
                pinnedRows(release.id, 'entity', 'entity_versions', 'entity_id').map(
                  ({ pin, version }) => ({
                    id: String(pin.item_id),
                    lifespan_event_id: String(
                      identityOf('entities', pin.item_id).lifespan_event_id,
                    ),
                    is_ongoing: Boolean(version.is_ongoing),
                    about_refs: (version.about_refs ?? null) as Json | null,
                  }),
                ),
              ),
            events: (release) =>
              Promise.resolve(
                pinnedRows(release.id, 'event', 'event_versions', 'event_id').map(
                  ({ pin, version }) => ({
                    id: String(pin.item_id),
                    kind: String(version.kind),
                    body_refs: (version.body_refs ?? null) as Json | null,
                  }),
                ),
              ),
            participations: (release) =>
              Promise.resolve(
                pinnedRows(
                  release.id,
                  'participation',
                  'participation_versions',
                  'participation_id',
                ).map(({ pin, version }) => {
                  const identity = identityOf('participations', pin.item_id);
                  return {
                    id: String(pin.item_id),
                    entity_id: String(identity.entity_id),
                    event_id: String(identity.event_id),
                    role_key: String(identity.role_key),
                    implied_rules_enabled: Boolean(version.implied_rules_enabled),
                  };
                }),
              ),
            rules: (release) =>
              Promise.resolve(
                typed(
                  'timing_rule_versions',
                  pinnedRows(release.id, 'timing_rule', 'timing_rule_versions', 'rule_id').map(
                    ({ version }) => version,
                  ),
                ),
              ),
            attachments: (release) =>
              Promise.resolve(
                pins(release.id, 'event').flatMap((pin) =>
                  rowsOf('event_assets')
                    .filter((row) => row.event_id === pin.item_id && row.revision === pin.revision)
                    .map((row) => ({
                      event_id: String(row.event_id),
                      asset_id: String(row.asset_id),
                    })),
                ),
              ),
          },
          roles: { list: () => Promise.resolve(typed('roles', rowsOf('roles'))) },
          results: {
            findByHashes: (hashes, versions) =>
              world.deps.repos.results.findByHashes(hashes, versions),
            get: (id) =>
              Promise.resolve(
                typed(
                  'component_results',
                  rowsOf('component_results').filter((row) => row.id === id),
                )[0] ?? null,
              ),
            listResolvedEvents: (ids) =>
              Promise.resolve(
                ids.flatMap((id) =>
                  (written.get(id)?.events ?? []).map((event) => ({
                    ...event,
                    component_result_id: id,
                  })),
                ),
              ),
          },
          assets: {
            getMany: (ids) =>
              Promise.resolve(
                typed(
                  'assets',
                  rowsOf('assets')
                    .filter((row) => ids.includes(String(row.id)))
                    .map((row) => ({ storage_key: `assets/${String(row.id)}`, ...row })),
                ),
              ),
          },
        },
        artifacts: {
          getJson: (key) =>
            artifacts.has(key)
              ? Promise.resolve(artifacts.get(key))
              : Promise.reject(new Error(`${key}: Object not found`)),
        },
        files: { exists: (key) => Promise.resolve(storedFiles.has(key)) },
      };
    },

    get publishDeps(): PublishDeps {
      return {
        ...world.deps,
        limits: DEFAULT_PUBLISH_LIMITS,
        purgeCache: () => Promise.resolve(),
        now: () => clock.ms,
        operations: {
          start: (operation) => {
            const id = newId();
            const row = {
              id,
              kind: operation.kind,
              status: 'running',
              parent_release_id: operation.parent_release_id ?? null,
              release_id: null,
              notes: operation.notes ?? null,
              failure_reason: null,
              report: {},
              started_at: new Date(clock.ms).toISOString(),
              finished_at: null,
            };
            insert('operations', row);
            return Promise.resolve(row as unknown as TableRow<'operations'>);
          },
          finish: (id, outcome) => {
            const row = operationRow(id);
            if (row.status !== 'running') {
              return Promise.reject(new Error('a finished operation is immutable'));
            }
            Object.assign(row, { report: {}, ...outcome });
            return Promise.resolve(row as unknown as TableRow<'operations'>);
          },
        },
        siteState: {
          get: () =>
            Promise.resolve({
              singleton: true,
              updated_at: TIME,
              ...siteState,
            }),
          // What advance_site_state does in one transaction: the pointer, the release and the
          // operation change together, and only while the pointer is still the parent.
          advance: (releaseId, operationId, report) => {
            const release = rowsOf('releases').find((candidate) => candidate.id === releaseId);
            const operation = operationRow(operationId);
            if (release === undefined) {
              return Promise.reject(new Error(`release ${releaseId} does not exist`));
            }
            if (release.published_at !== null) {
              return Promise.reject(new Error(`release ${releaseId} is already published`));
            }
            if (operation.status !== 'running') {
              return Promise.reject(new Error(`operation ${operationId} is not running`));
            }
            log.push('advance');
            if (siteState.current_release_id !== release.parent_release_id) {
              return Promise.resolve({
                advanced: false as const,
                current_release_id: siteState.current_release_id,
              });
            }
            const number =
              Math.max(0, ...rowsOf('releases').map((row) => Number(row.number ?? 0))) + 1;
            const published = new Date(clock.ms).toISOString();
            Object.assign(release, { number, published_at: published });
            siteState.current_release_id = releaseId;
            Object.assign(operation, {
              status: 'succeeded',
              release_id: releaseId,
              report,
              finished_at: published,
            });
            return Promise.resolve({ advanced: true as const, number });
          },
        },
      };
    },

    entity(id, lifespanId, options = {}) {
      const version = options.version ?? {
        entityId: id,
        displayName: 'Abu Bakr',
        names: { version: 1 },
        aliases: [],
        summary: null,
        about: null,
        isOngoing: false,
        honorificKey: null,
        imageryPolicy: 'default',
      };
      const readiness = options.readiness ?? 'ready';
      const archived = options.archived === true;
      identity('entities', id, {
        slug: id,
        entity_type: 'person',
        lifespan_event_id: lifespanId,
        readiness,
        archived_at: archived ? TIME : null,
        redirect_to_entity_id: null,
      });
      insert('entity_versions', entityVersionRow(1, version, null, columns(version.about)));
      const lifespan: EventVersion = options.lifespan ?? {
        eventId: lifespanId,
        title: `Life of ${version.displayName}`,
        titleAr: null,
        summary: null,
        body: null,
        kind: 'duration',
        displayClass: 'lifespan',
        placeId: null,
        look: 'default',
      };
      world.event(lifespanId, lifespan, { readiness, archived, ownerEntityId: id });
    },

    event(id, version, options = {}) {
      identity('events', id, {
        slug: options.slug ?? id,
        owner_entity_id: options.ownerEntityId ?? null,
        readiness: options.readiness ?? 'ready',
        archived_at: options.archived === true ? TIME : null,
        redirect_to_event_id: null,
      });
      insert('event_versions', eventVersionRow(1, version, columns(version.body)));
    },

    participation(id, version, options = {}) {
      identity('participations', id, {
        entity_id: version.entityId,
        event_id: version.eventId,
        role_key: version.roleKey,
        archived_at: options.archived === true ? TIME : null,
      });
      insert(
        'participation_versions',
        participationVersionRow(id, 1, version, columns(version.narrative)),
      );
    },

    rule(id, rule, options = {}) {
      identity('timing_rules', id, { archived_at: options.archived === true ? TIME : null });
      insert('timing_rule_versions', timingRuleVersionRow(id, 1, rule));
    },

    place(id, name, options = {}) {
      identity('places', id, { archived_at: options.archived === true ? TIME : null });
      insert(
        'place_versions',
        placeVersionRow(id, 1, {
          name,
          originalScriptName: null,
          approxLat: null,
          approxLon: null,
        }),
      );
    },

    source(id, title, options = {}) {
      identity('sources', id, { archived_at: options.archived === true ? TIME : null });
      insert(
        'source_versions',
        sourceVersionRow(id, 1, {
          kind: 'book',
          title,
          author: null,
          locator: null,
          assetId: null,
          url: null,
          note: null,
        }),
      );
    },

    link(sourceId, targetType, targetId, targetRevision = 1) {
      insert('source_links', {
        source_id: sourceId,
        target_type: targetType,
        target_id: targetId,
        target_revision: targetRevision,
        locator: null,
      });
    },

    path(id, items, options = {}) {
      identity('reading_paths', id, { slug: id, readiness: options.readiness ?? 'ready' });
      insert(
        'reading_path_versions',
        readingPathVersionRow(id, 1, {
          title: options.title ?? 'A path',
          summary: options.summary ?? null,
          perspectiveEntityId: options.perspectiveEntityId ?? null,
        }),
      );
      const steps = items.map((item, position) => ({
        itemId: item.itemId ?? newId(),
        position,
        eventId: item.eventId,
        endpoint: null,
        narrative: item.narrative ?? null,
        perspectiveEntityId: null,
      }));
      const rows = readingPathItemRows(
        id,
        1,
        steps,
        steps.map((step) => columns(step.narrative)),
      );
      rows.forEach((row) => {
        insert('reading_path_items', row);
      });
    },

    comparison(id, entityIds, options = {}) {
      identity('featured_comparisons', id, { slug: id, readiness: options.readiness ?? 'ready' });
      insert('featured_comparison_versions', {
        featured_comparison_id: id,
        revision: 1,
        title: options.title ?? 'Compared lives',
        summary: null,
        entity_ids: entityIds,
        mode: 'lanes',
        view_window: null,
        display_calendars: ['hijri', 'ce'],
      });
    },

    passage(id, version, links = [], options = {}) {
      identity('passages', id, {
        slug: id,
        kind: version.reference.kind,
        readiness: options.readiness ?? 'ready',
        archived_at: options.archived === true ? TIME : null,
      });
      insert('passage_versions', passageVersionRow(id, 1, version, columns(version.note)));
      passageLinkRows(id, 1, links).forEach((row) => {
        insert('passage_links', row);
      });
    },

    asset(id, status = 'verified', mediaType = 'image/png') {
      insert('assets', { id, status, media_type: mediaType });
      if (status === 'verified') {
        storedFiles.add(`assets/${id}`);
      }
    },

    eventAsset(eventId, assetId, fields) {
      const revision = Math.max(
        ...rowsOf('event_versions')
          .filter((row) => row.event_id === eventId)
          .map((row) => Number(row.revision)),
      );
      insert('event_assets', {
        event_id: eventId,
        revision,
        asset_id: assetId,
        ordering: 0,
        ...fields,
      });
    },

    revise(table, id, patch) {
      const owner = OWNER_COLUMN[table];
      const latest = rowsOf(table)
        .filter((row) => row[owner] === id)
        .sort((a, b) => Number(b.revision) - Number(a.revision))[0];
      if (latest === undefined) {
        throw new Error(`no ${table} row for ${id}`);
      }
      insert(table, { ...latest, ...patch, revision: Number(latest.revision) + 1 });
    },

    reviseRule(id, rule) {
      const revision =
        Math.max(
          ...rowsOf('timing_rule_versions')
            .filter((row) => row.rule_id === id)
            .map((row) => Number(row.revision)),
        ) + 1;
      insert('timing_rule_versions', timingRuleVersionRow(id, revision, rule));
    },

    update(table, id, patch) {
      for (const row of rowsOf(table)) {
        if (row.id === id) {
          Object.assign(row, patch);
        }
      }
    },

    remove(table, id) {
      tables[table] = rowsOf(table).filter((row) => row.id !== id);
    },
  };
  for (const role of starterRoles) {
    insert('roles', {
      key: role.key,
      label: role.label,
      timing_property: role.timingProperty,
      archived_at: null,
    });
  }
  for (const collection of STARTER_HADITH_COLLECTIONS) {
    insert('hadith_collections', {
      key: collection.key,
      name_en: collection.nameEn,
      name_ar: collection.nameAr,
    });
  }
  return world;
}
