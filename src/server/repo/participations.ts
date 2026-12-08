import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow } from './db';
import { maybeRow, row, listAll, rows } from './outcome';

export type ParticipationRow = TableRow<'participations'>;
export type ParticipationVersionRow = TableRow<'participation_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const PARTICIPATION_PLAN_COLUMNS =
  'participation_id,revision,entity_id,event_id,role_key,role_label,headline,editorial_order,implied_rules_enabled,narrative,narrative_schema_version,narrative_refs';
export type ParticipationPlanVersion = SelectedRow<
  'participation_versions',
  typeof PARTICIPATION_PLAN_COLUMNS
>;
export type NewParticipationVersion = TableInsert<'participation_versions'>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Participations (one entity in one event in one role) and their versions. The entity, event
 * and role never change, so the only identity change is archiving. A new participation needs
 * its identity row and revision 1 in one transaction, which a single request cannot do; M20
 * does that. Changing a role is a new participation plus an archive, also done by M20.
 */
export function createParticipationRepo(db: Db) {
  return {
    async get(id: string): Promise<ParticipationRow | null> {
      return maybeRow(
        await db.from('participations').select().eq('id', id).maybeSingle(),
        at('participations', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<ParticipationRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(
          await db.from('participations').select().in('id', chunk),
          at('participations', 'getMany'),
        ),
      );
    },

    /** Every participation, for the release builder. Archived ones only on request. */
    async list(options: { includeArchived?: boolean } = {}): Promise<ParticipationRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('participations').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('participations', 'list'),
      );
    },

    async listByEvent(
      eventId: string,
      options: { includeArchived?: boolean } = {},
    ): Promise<ParticipationRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('participations').select().eq('event_id', eventId);
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('participations', 'listByEvent'),
      );
    },

    async listByEntity(
      entityId: string,
      options: { includeArchived?: boolean } = {},
    ): Promise<ParticipationRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('participations').select().eq('entity_id', entityId);
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('participations', 'listByEntity'),
      );
    },

    /** The active participations of these entities, which `listByEntity` reads for one. */
    async listByEntities(entityIds: readonly string[]): Promise<ParticipationRow[]> {
      return inChunks(entityIds, (chunk) =>
        listAll(
          () =>
            db
              .from('participations')
              .select()
              .in('entity_id', chunk)
              .is('archived_at', null)
              .order('created_at')
              .order('id'),
          at('participations', 'listByEntities'),
        ),
      );
    },

    async setArchived(id: string, archivedAt: string | null): Promise<ParticipationRow> {
      return row(
        await db
          .from('participations')
          .update({ archived_at: archivedAt })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('participations', 'setArchived'),
      );
    },

    async getCurrent(id: string): Promise<ParticipationVersionRow | null> {
      return maybeRow(
        await db
          .from('participation_versions')
          .select()
          .eq('participation_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('participation_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<ParticipationVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('participation_versions')
            .select()
            .in('participation_id', [...ids])
            .order('participation_id')
            .order('revision', { ascending: false }),
        at('participation_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.participation_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`PARTICIPATION_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<ParticipationPlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.participation_id,
        (chunk) =>
          db
            .from('participation_versions')
            .select(PARTICIPATION_PLAN_COLUMNS)
            .in('participation_id', chunk)
            .order('participation_id')
            .order('revision', { ascending: false }),
        at('participation_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<ParticipationVersionRow | null> {
      return maybeRow(
        await db
          .from('participation_versions')
          .select()
          .eq('participation_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('participation_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<ParticipationVersionRow[]> {
      return listAll(
        () =>
          db
            .from('participation_versions')
            .select()
            .eq('participation_id', id)
            .order('revision', { ascending: false }),
        at('participation_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of an existing participation. A repeated revision is a `conflict`. */
    async appendVersion(version: NewParticipationVersion): Promise<ParticipationVersionRow> {
      return row(
        await db.from('participation_versions').insert(version).select().single(),
        at('participation_versions', 'appendVersion'),
      );
    },
  };
}

export type ParticipationRepo = ReturnType<typeof createParticipationRepo>;
