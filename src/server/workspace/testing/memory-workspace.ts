import 'server-only';

import { parseNonEmptyNumrange } from '@/server/codec/numrange';
import { RepoError } from '@/server/repo';
import type { TableName, TableRow, WorkspaceEditPlan } from '@/server/repo';
import type { FeaturedComparisonVersion } from '@/server/repo/featured-comparisons';
import { advanceCurrentRevision } from '@/server/repo/testing/current-revision';
import { STARTER_HADITH_COLLECTIONS } from '@/shared/model';

import type { DeleteDeps, WorkspaceDeps, WorkspaceRepos } from '../deps';

/**
 * In-memory stand-ins for the repositories the workspace service reads through, with a
 * `workspaceEdits.apply` that carries out a plan the way `tw_apply_workspace_edit` does: insert
 * rows (with the column defaults the database has), update identity rows, delete working copies,
 * and add the revision-log row. It checks nothing else: the service must get it right, and the
 * migration's hand checks cover the database's own rules.
 */

type Row = Record<string, unknown>;

/** Rows by table: what a memory world holds. The release world can share them (`createMemoryRelease`). */
export type MemoryTables = Record<string, Row[]>;

const DEFAULTS: Readonly<Record<string, Row>> = {
  entities: { readiness: 'draft', archived_at: null, redirect_to_entity_id: null },
  events: {
    readiness: 'draft',
    archived_at: null,
    redirect_to_event_id: null,
    owner_entity_id: null,
  },
  reading_paths: { readiness: 'draft', archived_at: null },
  featured_comparisons: { readiness: 'draft', archived_at: null },
  participations: { archived_at: null },
  timing_rules: { archived_at: null },
  sources: { archived_at: null },
  places: { archived_at: null },
  passages: { readiness: 'draft', archived_at: null },
};

/** A role that exists and is archived, to check that it cannot be given to a new participation. */
export const ARCHIVED_ROLE = 'retired-role';

const ROLES = ['participant', 'leader', 'born', 'died', ARCHIVED_ROLE];

/**
 * Pass the `tables` of a release world to write into it, so a test can save an edit and then
 * check and publish what it wrote. Such a world has its own roles, so none are added here.
 */
export function createMemoryWorkspace(shared?: MemoryTables) {
  const tables: MemoryTables = shared ?? {};
  const rowsOf = (table: string): Row[] => (tables[table] ??= []);
  const applied: WorkspaceEditPlan[] = [];
  let clock = 0;
  let nextId = 0;

  for (const key of shared === undefined ? ROLES : []) {
    rowsOf('roles').push({
      key,
      label: key,
      timing_property: 'none',
      is_builtin: false,
      archived_at: key === ARCHIVED_ROLE ? '2026-01-01T00:00:00.000Z' : null,
    });
  }

  for (const collection of shared === undefined ? STARTER_HADITH_COLLECTIONS : []) {
    rowsOf('hadith_collections').push({
      key: collection.key,
      name_en: collection.nameEn,
      name_ar: collection.nameAr,
    });
  }

  const typed = <T extends TableName>(_table: T, rows: Row[]) => rows as TableRow<T>[];
  const one = <T extends TableName>(_table: T, rows: Row[]) =>
    (rows[0] ?? null) as TableRow<T> | null;
  const where = (table: string, test: (row: Row) => boolean) => rowsOf(table).filter(test);

  /** get, getMany, getCurrent, getCurrentMany and getVersion over an identity table and its version table. */
  function versioned<I extends TableName, V extends TableName>(
    identity: I,
    versions: V,
    key: string,
  ) {
    const history = (id: string) =>
      where(versions, (row) => row[key] === id).sort(
        (a, b) => Number(b.revision) - Number(a.revision),
      );
    return {
      get: (id: string) =>
        Promise.resolve(
          one(
            identity,
            where(identity, (row) => row.id === id),
          ),
        ),
      getMany: (ids: readonly string[]) =>
        Promise.resolve(
          typed(
            identity,
            where(identity, (row) => ids.includes(String(row.id))),
          ),
        ),
      getCurrent: (id: string) => Promise.resolve(one(versions, history(id).slice(0, 1))),
      getCurrentMany: (ids: readonly string[]) =>
        Promise.resolve(
          typed(
            versions,
            ids.flatMap((id) => history(id).slice(0, 1)),
          ),
        ),
      getVersion: (id: string, revision: number) =>
        Promise.resolve(
          one(
            versions,
            history(id).filter((row) => row.revision === revision),
          ),
        ),
    };
  }

  /** getBySlug and getManyBySlug over an identity table with slugs. */
  const bySlug = <T extends TableName>(table: T) => ({
    getBySlug: (slug: string) =>
      Promise.resolve(
        one(
          table,
          where(table, (row) => row.slug === slug),
        ),
      ),
    getManyBySlug: (slugs: readonly string[]) =>
      Promise.resolve(
        typed(
          table,
          where(table, (row) => slugs.includes(String(row.slug))),
        ),
      ),
  });

  /** Rows of a table that match, as a resolved list: what a repository's list method returns. */
  const list = <T extends TableName>(table: T, test: (row: Row) => boolean) =>
    Promise.resolve(typed(table, where(table, test)));

  /** A comparison's version as the repository reads it: the window text decoded into bounds. */
  const withWindow = (found: Row | null): FeaturedComparisonVersion | null =>
    found === null
      ? null
      : ({
          ...found,
          view_window:
            typeof found.view_window === 'string' ? parseNonEmptyNumrange(found.view_window) : null,
        } as unknown as FeaturedComparisonVersion);
  const comparisons = versioned(
    'featured_comparisons',
    'featured_comparison_versions',
    'featured_comparison_id',
  );

  const repos: WorkspaceRepos = {
    assets: {
      get: (id) => list('assets', (row) => row.id === id).then((rows) => rows[0] ?? null),
    },
    entities: {
      ...versioned('entities', 'entity_versions', 'entity_id'),
      ...bySlug('entities'),
    },
    events: {
      ...versioned('events', 'event_versions', 'event_id'),
      ...bySlug('events'),
      listAssets: (eventId, revision) =>
        list('event_assets', (row) => row.event_id === eventId && row.revision === revision),
      listAssetsOf: (revisions) =>
        list('event_assets', (row) =>
          revisions.some((at) => row.event_id === at.eventId && row.revision === at.revision),
        ),
    },
    participations: {
      ...versioned('participations', 'participation_versions', 'participation_id'),
      listByEntity: (entityId, options) =>
        list('participations', (row) => row.entity_id === entityId).then((rows) =>
          rows.filter((row) => options?.includeArchived === true || row.archived_at === null),
        ),
      listByEntities: (entityIds) =>
        list('participations', (row) => entityIds.includes(String(row.entity_id))).then((rows) =>
          rows.filter((row) => row.archived_at === null),
        ),
      listByEvent: (eventId, options) =>
        list('participations', (row) => row.event_id === eventId).then((rows) =>
          rows.filter((row) => options?.includeArchived === true || row.archived_at === null),
        ),
    },
    timingRules: {
      ...versioned('timing_rules', 'timing_rule_versions', 'rule_id'),
      listVersionsReferencingEvent: (eventId) =>
        list(
          'timing_rule_versions',
          (row) => row.event_a_id === eventId || row.event_b_id === eventId,
        ),
    },
    sources: {
      ...versioned('sources', 'source_versions', 'source_id'),
      listLinksForTarget: (targetType, targetId, revision) =>
        list(
          'source_links',
          (row) =>
            row.target_type === targetType &&
            row.target_id === targetId &&
            row.target_revision === revision,
        ),
    },
    places: versioned('places', 'place_versions', 'place_id'),
    passages: {
      ...versioned('passages', 'passage_versions', 'passage_id'),
      ...bySlug('passages'),
      listLinks: (passageId, revision) =>
        list(
          'passage_links',
          (row) => row.passage_id === passageId && row.passage_revision === revision,
        ),
      listLinksReferencingEvent: (eventId) =>
        list('passage_links', (row) => row.event_id === eventId),
      listLinksOf: (revisions) =>
        list('passage_links', (row) =>
          revisions.some(
            (at) => row.passage_id === at.passageId && row.passage_revision === at.revision,
          ),
        ),
      listCollections: () => list('hadith_collections', () => true),
    },
    readingPaths: {
      ...versioned('reading_paths', 'reading_path_versions', 'path_id'),
      ...bySlug('reading_paths'),
      listItems: (pathId, revision) =>
        list('reading_path_items', (row) => row.path_id === pathId && row.revision === revision),
      listItemsReferencingEvent: (eventId) =>
        list('reading_path_items', (row) => row.event_id === eventId),
      listItemsWithPerspective: (entityId) =>
        list('reading_path_items', (row) => row.perspective_entity_id === entityId),
      listVersionsWithPerspective: (entityId) =>
        list('reading_path_versions', (row) => row.perspective_entity_id === entityId),
    },
    featuredComparisons: {
      get: comparisons.get,
      getMany: comparisons.getMany,
      getCurrent: (id) => comparisons.getCurrent(id).then(withWindow),
      getCurrentMany: (ids) =>
        comparisons
          .getCurrentMany(ids)
          .then((found) => found.flatMap((row) => withWindow(row) ?? [])),
      getVersion: (id, revision) => comparisons.getVersion(id, revision).then(withWindow),
      ...bySlug('featured_comparisons'),
      listVersionsWithEntity: (entityId) =>
        list('featured_comparison_versions', (row) =>
          (row.entity_ids as string[]).includes(entityId),
        ).then((rows) =>
          rows.flatMap((row) => {
            const version = withWindow(row);
            return version === null ? [] : [version];
          }),
        ),
    },
    roles: {
      list: (options) =>
        list('roles', (row) => options?.includeArchived === true || row.archived_at === null),
    },
    siteState: {
      get: () =>
        Promise.resolve({
          singleton: true,
          updated_at: '2026-06-01T00:00:00.000Z',
          current_release_id:
            (rowsOf('site_state')[0]?.current_release_id as string | null) ?? null,
        }),
    },
    releases: {
      get: (id) => list('releases', (row) => row.id === id).then((rows) => rows[0] ?? null),
      listItems: (releaseId) => list('release_items', (row) => row.release_id === releaseId),
    },
    workspaceEdits: {
      get: (id) => list('workspace_edits', (row) => row.id === id).then((rows) => rows[0] ?? null),
      findUndoOf: (editId) =>
        list('workspace_edits', (row) => row.undoes_edit_id === editId).then(
          (rows) => rows[0] ?? null,
        ),
      apply: (plan) => {
        applied.push(plan);
        nextId += 1;
        const editId = `00000000-0000-4000-8000-${String(900000 + nextId).padStart(12, '0')}`;
        rowsOf('workspace_edits').push({ id: editId, ...plan.edit });
        for (const step of plan.steps) {
          if (step.op === 'insert') {
            rowsOf(step.table).push({ ...DEFAULTS[step.table], ...step.row });
            advanceCurrentRevision(rowsOf, step.table, step.row);
          } else if (step.op === 'update') {
            const target = rowsOf(step.table).find((row) => row.id === step.id);
            if (target === undefined) {
              return Promise.reject(new Error(`no ${step.table} row ${step.id}`));
            }
            Object.assign(target, step.set);
          } else {
            tables.rich_text_working_copies = rowsOf('rich_text_working_copies').filter(
              (row) => row.target_type !== step.target_type || row.target_id !== step.target_id,
            );
          }
        }
        return Promise.resolve(editId);
      },
    },
  };

  const deps: WorkspaceDeps = {
    repos,
    now: () => {
      clock += 1;
      return `2026-06-01T00:00:${String(clock).padStart(2, '0')}.000Z`;
    },
  };

  /**
   * Removes the rows `tw_delete_entity` removes, as it does: the entity, its lifespan, their
   * versions, and the archived participations and rules that name them. Like the database, it
   * refuses (as `immutable`) an entity that is not archived, and (as `reference`) one that another
   * item's history still refers to.
   */
  function removeEntity(entityId: string): void {
    const entity = rowsOf('entities').find((row) => row.id === entityId);
    if (entity === undefined || entity.archived_at === null) {
      throw new RepoError('immutable', { table: 'entities', operation: 'delete' }, 'not archived');
    }
    const eventId = entity.lifespan_event_id;
    const participations = rowsOf('participations')
      .filter((row) => row.entity_id === entityId || row.event_id === eventId)
      .map((row) => row.id);
    const rules = rowsOf('timing_rule_versions')
      .filter((row) => row.event_a_id === eventId || row.event_b_id === eventId)
      .map((row) => row.rule_id)
      .filter((ruleId) =>
        rowsOf('timing_rules').some((row) => row.id === ruleId && row.archived_at !== null),
      );
    const referred =
      rowsOf('entities').some((row) => row.redirect_to_entity_id === entityId) ||
      rowsOf('reading_path_versions').some((row) => row.perspective_entity_id === entityId) ||
      rowsOf('reading_path_items').some(
        (row) => row.perspective_entity_id === entityId || row.event_id === eventId,
      ) ||
      rowsOf('passage_links').some((row) => row.event_id === eventId) ||
      rowsOf('timing_rule_versions').some(
        (row) =>
          (row.event_a_id === eventId || row.event_b_id === eventId) &&
          !rules.includes(row.rule_id),
      );
    if (referred) {
      throw new RepoError('reference', { table: 'entities', operation: 'delete' }, 'referred to');
    }
    const targeted = (row: Row, of: [string, readonly unknown[]][]) =>
      of.some(([type, ids]) => row.target_type === type && ids.includes(row.target_id));
    const targets: [string, readonly unknown[]][] = [
      ['entity', [entityId]],
      ['event', [eventId]],
      ['participation', participations],
    ];
    const results = rowsOf('resolved_events')
      .filter((row) => row.event_id === eventId)
      .map((row) => row.component_result_id);
    const keep = (table: string, test: (row: Row) => boolean) => {
      tables[table] = rowsOf(table).filter((row) => !test(row));
    };
    keep('source_links', (row) => targeted(row, [...targets, ['timing_rule', rules]]));
    keep('rich_text_working_copies', (row) => targeted(row, targets));
    keep('component_results', (row) => results.includes(row.id));
    keep('resolved_events', (row) => results.includes(row.component_result_id));
    keep('participation_versions', (row) => participations.includes(row.participation_id));
    keep('participations', (row) => participations.includes(row.id));
    keep('timing_rule_versions', (row) => rules.includes(row.rule_id));
    keep('timing_rules', (row) => rules.includes(row.id));
    keep('event_assets', (row) => row.event_id === eventId);
    keep('event_versions', (row) => row.event_id === eventId);
    keep('entity_versions', (row) => row.entity_id === entityId);
    keep('entities', (row) => row.id === entityId);
    keep('events', (row) => row.id === eventId);
  }

  /**
   * Publishes what the workspace holds, as `publish` records it: a release that pins every ready,
   * unarchived item at its current revision with its parts (a lifespan with its entity, a
   * participation whose entity and event are in, a rule whose first event is in), and becomes the
   * live one. Nothing is built or solved.
   */
  function publishPins(number: number): string {
    const releaseId = `00000000-0000-4000-8000-${String(800000 + number).padStart(12, '0')}`;
    const live = (row: Row) => row.archived_at === null && row.readiness !== 'draft';
    const revisionOf = (table: string, key: string, id: unknown): number =>
      Math.max(
        0,
        ...rowsOf(table)
          .filter((row) => row[key] === id)
          .map((row) => Number(row.revision)),
      );
    const pin = (itemType: string, itemId: unknown, table: string, key: string) => {
      rowsOf('release_items').push({
        release_id: releaseId,
        item_type: itemType,
        item_id: itemId,
        revision: revisionOf(table, key, itemId),
      });
    };
    rowsOf('releases').push({ id: releaseId, number, published_at: '2026-06-01T00:00:00.000Z' });
    const people = rowsOf('entities').filter(live);
    const personIds = new Set(people.map((row) => row.id));
    for (const row of people) {
      pin('entity', row.id, 'entity_versions', 'entity_id');
    }
    const events = rowsOf('events').filter((row) =>
      row.owner_entity_id === null
        ? live(row)
        : row.archived_at === null && personIds.has(row.owner_entity_id),
    );
    const eventIds = new Set(events.map((row) => row.id));
    for (const row of events) {
      pin('event', row.id, 'event_versions', 'event_id');
    }
    for (const row of rowsOf('participations')) {
      if (row.archived_at === null && personIds.has(row.entity_id) && eventIds.has(row.event_id)) {
        pin('participation', row.id, 'participation_versions', 'participation_id');
      }
    }
    for (const row of rowsOf('timing_rules').filter((rule) => rule.archived_at === null)) {
      const current = rowsOf('timing_rule_versions').find(
        (version) =>
          version.rule_id === row.id &&
          version.revision === revisionOf('timing_rule_versions', 'rule_id', row.id),
      );
      if (current !== undefined && eventIds.has(current.event_a_id)) {
        pin('timing_rule', row.id, 'timing_rule_versions', 'rule_id');
      }
    }
    for (const row of rowsOf('passages').filter(live)) {
      pin('passage', row.id, 'passage_versions', 'passage_id');
    }
    for (const row of rowsOf('reading_paths').filter(live)) {
      pin('reading_path', row.id, 'reading_path_versions', 'path_id');
    }
    for (const row of rowsOf('featured_comparisons').filter(live)) {
      pin('featured_comparison', row.id, 'featured_comparison_versions', 'featured_comparison_id');
    }
    tables.site_state = [{ singleton: true, current_release_id: releaseId }];
    return releaseId;
  }

  const deleteDeps: DeleteDeps = {
    repos: {
      entities: {
        get: repos.entities.get,
        deletePermanently: (id) => {
          removeEntity(id);
          return Promise.resolve();
        },
      },
      releases: {
        listHolding: (items) => {
          const releaseIds = new Set(
            rowsOf('release_items')
              .filter((row) =>
                items.some((item) => item.type === row.item_type && item.id === row.item_id),
              )
              .map((row) => row.release_id),
          );
          return list('releases', (row) => releaseIds.has(row.id));
        },
      },
    },
  };

  return {
    deps,
    /** What deleting an entity for good reads and calls, over the same rows. */
    deleteDeps,
    /** Every plan the service applied, oldest first. */
    applied,
    /** Publishes the workspace as release `number`: the live pointer and the pins of what is ready. */
    publishPins,
    /** The rows of a table, as stored. */
    rows: (table: TableName): Row[] => [...rowsOf(table)],
    /** Puts a row straight into a table, the way an earlier edit or an import would have. */
    seed: (table: TableName, row: Row): void => {
      rowsOf(table).push({ ...DEFAULTS[table], ...row });
      advanceCurrentRevision(rowsOf, table, row);
    },
  };
}

export type MemoryWorkspace = ReturnType<typeof createMemoryWorkspace>;
