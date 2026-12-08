import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow, TableUpdate } from './db';
import { done, maybeRow, row, listAll, rows } from './outcome';

export type EntityRow = TableRow<'entities'>;
export type EntityVersionRow = TableRow<'entity_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const ENTITY_PLAN_COLUMNS =
  'entity_id,revision,display_name,names,aliases,summary,about,about_schema_version,about_refs,is_ongoing,honorific_key,imagery_policy,name_search';
export type EntityPlanVersion = SelectedRow<'entity_versions', typeof ENTITY_PLAN_COLUMNS>;
export type NewEntityVersion = TableInsert<'entity_versions'>;

/**
 * The columns of an entity that may change. `entity_type`, `lifespan_event_id` and
 * `created_at` are immutable (a trigger refuses them), so they are not in the type.
 */
export type EntityPatch = Pick<
  TableUpdate<'entities'>,
  'slug' | 'readiness' | 'archived_at' | 'redirect_to_entity_id'
>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Entities and their versions. "Current" is the highest revision (ADR 0002). Version rows are
 * append-only, so there is no update or delete for them. A new entity needs its identity row,
 * its lifespan event and both revision 1 rows in one transaction, which a single request cannot
 * do; M20 does that.
 */
export function createEntityRepo(db: Db) {
  return {
    async get(id: string): Promise<EntityRow | null> {
      return maybeRow(
        await db.from('entities').select().eq('id', id).maybeSingle(),
        at('entities', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<EntityRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('entities').select().in('id', chunk), at('entities', 'getMany')),
      );
    },

    async getBySlug(slug: string): Promise<EntityRow | null> {
      return maybeRow(
        await db.from('entities').select().eq('slug', slug).maybeSingle(),
        at('entities', 'getBySlug'),
      );
    },

    /** The identity rows with these slugs that exist, in no particular order. */
    async getManyBySlug(slugs: readonly string[]): Promise<EntityRow[]> {
      return inChunks(slugs, async (chunk) =>
        rows(await db.from('entities').select().in('slug', chunk), at('entities', 'getManyBySlug')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<EntityRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('entities').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('entities', 'list'),
      );
    },

    /** Changes the mutable identity columns: slug, readiness, archive state, and redirect. */
    async updateIdentity(id: string, patch: EntityPatch): Promise<EntityRow> {
      return row(
        await db.from('entities').update(patch).eq('id', id).select().maybeSingle(),
        at('entities', 'updateIdentity'),
      );
    },

    /**
     * Deletes an archived entity for good, with its lifespan event and the archived history that
     * belongs to them, in one transaction (`tw_delete_entity`). The database refuses it while a kept
     * release holds it or another item's history refers to it. It cannot be undone.
     */
    async deletePermanently(id: string): Promise<void> {
      done(await db.rpc('tw_delete_entity', { p_entity_id: id }), at('entities', 'delete'));
    },

    async getCurrent(id: string): Promise<EntityVersionRow | null> {
      return maybeRow(
        await db
          .from('entity_versions')
          .select()
          .eq('entity_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('entity_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<EntityVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('entity_versions')
            .select()
            .in('entity_id', [...ids])
            .order('entity_id')
            .order('revision', { ascending: false }),
        at('entity_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.entity_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`ENTITY_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<EntityPlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.entity_id,
        (chunk) =>
          db
            .from('entity_versions')
            .select(ENTITY_PLAN_COLUMNS)
            .in('entity_id', chunk)
            .order('entity_id')
            .order('revision', { ascending: false }),
        at('entity_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<EntityVersionRow | null> {
      return maybeRow(
        await db
          .from('entity_versions')
          .select()
          .eq('entity_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('entity_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<EntityVersionRow[]> {
      return listAll(
        () =>
          db
            .from('entity_versions')
            .select()
            .eq('entity_id', id)
            .order('revision', { ascending: false }),
        at('entity_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of an existing entity. A revision written twice is a `conflict`. */
    async appendVersion(version: NewEntityVersion): Promise<EntityVersionRow> {
      return row(
        await db.from('entity_versions').insert(version).select().single(),
        at('entity_versions', 'appendVersion'),
      );
    },
  };
}

export type EntityRepo = ReturnType<typeof createEntityRepo>;
