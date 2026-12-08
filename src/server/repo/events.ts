import 'server-only';

import { FILTERS_PER_REQUEST, inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow, TableUpdate } from './db';
import { done, listAll, maybeRow, row, rows } from './outcome';

export type EventRow = TableRow<'events'>;
export type EventVersionRow = TableRow<'event_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const EVENT_PLAN_COLUMNS =
  'event_id,revision,title,title_ar,summary,body,body_schema_version,body_refs,kind,display_class,place_id,look';
export type EventPlanVersion = SelectedRow<'event_versions', typeof EVENT_PLAN_COLUMNS>;
export type NewEventVersion = TableInsert<'event_versions'>;
export type EventAssetRow = TableRow<'event_assets'>;
export type NewEventAsset = TableInsert<'event_assets'>;

/** `owner_entity_id` and `created_at` are immutable (a trigger refuses them). */
export type EventPatch = Pick<
  TableUpdate<'events'>,
  'slug' | 'readiness' | 'archived_at' | 'redirect_to_event_id'
>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Events, their versions, and the attachments copied forward with each version. "Current" is
 * the highest revision (ADR 0002). Versions and attachment rows are append-only, so there is no
 * update or delete for them. A new event needs its identity row and revision 1 in one
 * transaction, which a single request cannot do; M20 does that.
 */
export function createEventRepo(db: Db) {
  return {
    async get(id: string): Promise<EventRow | null> {
      return maybeRow(
        await db.from('events').select().eq('id', id).maybeSingle(),
        at('events', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<EventRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('events').select().in('id', chunk), at('events', 'getMany')),
      );
    },

    async getBySlug(slug: string): Promise<EventRow | null> {
      return maybeRow(
        await db.from('events').select().eq('slug', slug).maybeSingle(),
        at('events', 'getBySlug'),
      );
    },

    /** The identity rows with these slugs that exist, in no particular order. */
    async getManyBySlug(slugs: readonly string[]): Promise<EventRow[]> {
      return inChunks(slugs, async (chunk) =>
        rows(await db.from('events').select().in('slug', chunk), at('events', 'getManyBySlug')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<EventRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('events').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('events', 'list'),
      );
    },

    /** Changes the mutable identity columns: slug, readiness, archive state, and redirect. */
    async updateIdentity(id: string, patch: EventPatch): Promise<EventRow> {
      return row(
        await db.from('events').update(patch).eq('id', id).select().maybeSingle(),
        at('events', 'updateIdentity'),
      );
    },

    async getCurrent(id: string): Promise<EventVersionRow | null> {
      return maybeRow(
        await db
          .from('event_versions')
          .select()
          .eq('event_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('event_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<EventVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('event_versions')
            .select()
            .in('event_id', [...ids])
            .order('event_id')
            .order('revision', { ascending: false }),
        at('event_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.event_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`EVENT_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<EventPlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.event_id,
        (chunk) =>
          db
            .from('event_versions')
            .select(EVENT_PLAN_COLUMNS)
            .in('event_id', chunk)
            .order('event_id')
            .order('revision', { ascending: false }),
        at('event_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<EventVersionRow | null> {
      return maybeRow(
        await db
          .from('event_versions')
          .select()
          .eq('event_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('event_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<EventVersionRow[]> {
      return listAll(
        () =>
          db
            .from('event_versions')
            .select()
            .eq('event_id', id)
            .order('revision', { ascending: false }),
        at('event_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of an existing event. A revision written twice is a `conflict`. */
    async appendVersion(version: NewEventVersion): Promise<EventVersionRow> {
      return row(
        await db.from('event_versions').insert(version).select().single(),
        at('event_versions', 'appendVersion'),
      );
    },

    /** The attachments of one event revision, in display order. */
    async listAssets(eventId: string, revision: number): Promise<EventAssetRow[]> {
      return listAll(
        () =>
          db
            .from('event_assets')
            .select()
            .eq('event_id', eventId)
            .eq('revision', revision)
            .order('ordering')
            .order('asset_id'),
        at('event_assets', 'listAssets'),
      );
    },

    /** The attachments of each of these event revisions (`listAssets` for many), in no set order. */
    async listAssetsOf(
      revisions: readonly { readonly eventId: string; readonly revision: number }[],
    ): Promise<EventAssetRow[]> {
      return inChunks(
        revisions,
        (chunk) =>
          listAll(
            () =>
              db
                .from('event_assets')
                .select()
                .or(
                  chunk
                    .map(
                      (asset) =>
                        `and(event_id.eq.${asset.eventId},revision.eq.${String(asset.revision)})`,
                    )
                    .join(','),
                )
                .order('event_id')
                .order('revision')
                .order('ordering')
                .order('asset_id'),
            at('event_assets', 'listAssetsOf'),
          ),
        FILTERS_PER_REQUEST,
      );
    },

    /**
     * The attachments of every revision of every event. The release builder keeps the rows of
     * the revisions it pins, which is one read instead of one per event.
     */
    async listAllAssets(): Promise<EventAssetRow[]> {
      return listAll(
        () =>
          db
            .from('event_assets')
            .select()
            .order('event_id')
            .order('revision')
            .order('ordering')
            .order('asset_id'),
        at('event_assets', 'listAllAssets'),
      );
    },

    /** Writes attachments for a revision that was just written. Each asset must be verified. */
    async appendAssets(assets: readonly NewEventAsset[]): Promise<void> {
      if (assets.length === 0) {
        return;
      }
      done(await db.from('event_assets').insert([...assets]), at('event_assets', 'appendAssets'));
    },
  };
}

export type EventRepo = ReturnType<typeof createEventRepo>;
