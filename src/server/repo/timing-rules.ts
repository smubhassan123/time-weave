import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow } from './db';
import { RepoError } from './errors';
import { listAll, maybeRow, row, rows } from './outcome';

export type TimingRuleRow = TableRow<'timing_rules'>;
export type TimingRuleVersionRow = TableRow<'timing_rule_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const RULE_PLAN_COLUMNS =
  'rule_id,revision,kind,event_a_id,event_a_endpoint,event_b_id,event_b_endpoint,definition,definition_schema_version,original_text,source_calendar,source_precision,year_count_form,normalization_state,normalization_policy_version';
export type TimingRulePlanVersion = SelectedRow<'timing_rule_versions', typeof RULE_PLAN_COLUMNS>;
export type NewTimingRuleVersion = TableInsert<'timing_rule_versions'>;

const at = (table: string, operation: string) => ({ table, operation });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Timing rules and their versions. A rule is "active" when it is not archived and its highest
 * revision is current (ADR 0002). Version rows are append-only: replacing a rule writes a new
 * revision. Rules have no readiness. A new rule needs its identity row and revision 1 in one
 * transaction, which a single request cannot do; M20 does that.
 */
export function createTimingRuleRepo(db: Db) {
  return {
    async get(id: string): Promise<TimingRuleRow | null> {
      return maybeRow(
        await db.from('timing_rules').select().eq('id', id).maybeSingle(),
        at('timing_rules', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<TimingRuleRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('timing_rules').select().in('id', chunk), at('timing_rules', 'getMany')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<TimingRuleRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('timing_rules').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('timing_rules', 'list'),
      );
    },

    async setArchived(id: string, archivedAt: string | null): Promise<TimingRuleRow> {
      return row(
        await db
          .from('timing_rules')
          .update({ archived_at: archivedAt })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('timing_rules', 'setArchived'),
      );
    },

    async getCurrent(id: string): Promise<TimingRuleVersionRow | null> {
      return maybeRow(
        await db
          .from('timing_rule_versions')
          .select()
          .eq('rule_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('timing_rule_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<TimingRuleVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('timing_rule_versions')
            .select()
            .in('rule_id', [...ids])
            .order('rule_id')
            .order('revision', { ascending: false }),
        at('timing_rule_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.rule_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`RULE_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<TimingRulePlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.rule_id,
        (chunk) =>
          db
            .from('timing_rule_versions')
            .select(RULE_PLAN_COLUMNS)
            .in('rule_id', chunk)
            .order('rule_id')
            .order('revision', { ascending: false }),
        at('timing_rule_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<TimingRuleVersionRow | null> {
      return maybeRow(
        await db
          .from('timing_rule_versions')
          .select()
          .eq('rule_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('timing_rule_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<TimingRuleVersionRow[]> {
      return listAll(
        () =>
          db
            .from('timing_rule_versions')
            .select()
            .eq('rule_id', id)
            .order('revision', { ascending: false }),
        at('timing_rule_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of an existing rule. A revision written twice is a `conflict`. */
    async appendVersion(version: NewTimingRuleVersion): Promise<TimingRuleVersionRow> {
      return row(
        await db.from('timing_rule_versions').insert(version).select().single(),
        at('timing_rule_versions', 'appendVersion'),
      );
    },

    /**
     * Every version, in any revision, whose first or second event is `eventId`. The caller
     * keeps only the rules whose current revision still matches (dependency discovery, plan 6.7).
     */
    async listVersionsReferencingEvent(eventId: string): Promise<TimingRuleVersionRow[]> {
      // The id goes into a filter expression, so it must be a plain uuid and nothing else.
      if (!UUID.test(eventId)) {
        throw new RepoError(
          'invalid',
          at('timing_rule_versions', 'listVersionsReferencingEvent'),
          'eventId is not a uuid',
        );
      }
      return listAll(
        () =>
          db
            .from('timing_rule_versions')
            .select()
            .or(`event_a_id.eq.${eventId},event_b_id.eq.${eventId}`)
            .order('rule_id')
            .order('revision', { ascending: false }),
        at('timing_rule_versions', 'listVersionsReferencingEvent'),
      );
    },
  };
}

export type TimingRuleRepo = ReturnType<typeof createTimingRuleRepo>;
