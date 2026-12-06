import 'server-only';

import type { ChangedRecord, ReadinessChange } from '@/shared/model';
import type { Json } from '@/shared/types';

import type { Db, TableInsert, TableRow, TableUpdate } from './db';
import { maybeRow, row, rows } from './outcome';
import type { WorkingCopyTargetType } from './working-copies';

export type WorkspaceEditRow = TableRow<'workspace_edits'>;
export type NewWorkspaceEdit = TableInsert<'workspace_edits'>;

/** The tables `tw_apply_workspace_edit` inserts into. Nothing else can be written through it. */
export type PlanInsertTable =
  | 'places'
  | 'place_versions'
  | 'sources'
  | 'source_versions'
  | 'source_links'
  | 'entities'
  | 'entity_versions'
  | 'events'
  | 'event_versions'
  | 'event_assets'
  | 'participations'
  | 'participation_versions'
  | 'passages'
  | 'passage_versions'
  | 'passage_links'
  | 'reading_paths'
  | 'reading_path_versions'
  | 'reading_path_items'
  | 'featured_comparisons'
  | 'featured_comparison_versions'
  | 'timing_rules'
  | 'timing_rule_versions';

/** One row to insert. `T` is generic so a caller names the table and gets that table's row type. */
export interface InsertStep<T extends PlanInsertTable = PlanInsertTable> {
  readonly op: 'insert';
  readonly table: T;
  readonly row: TableInsert<T>;
}

/**
 * A change to an identity row, limited to the columns that may change after creation: the
 * readiness flag, the archive state, and the redirect.
 */
export type UpdateStep =
  | {
      readonly op: 'update';
      readonly table: 'entities';
      readonly id: string;
      readonly set: Pick<
        TableUpdate<'entities'>,
        'readiness' | 'archived_at' | 'redirect_to_entity_id'
      >;
    }
  | {
      readonly op: 'update';
      readonly table: 'events';
      readonly id: string;
      readonly set: Pick<
        TableUpdate<'events'>,
        'readiness' | 'archived_at' | 'redirect_to_event_id'
      >;
    }
  | {
      readonly op: 'update';
      readonly table: 'reading_paths' | 'featured_comparisons' | 'passages';
      readonly id: string;
      readonly set: Pick<TableUpdate<'reading_paths'>, 'readiness' | 'archived_at'>;
    }
  | {
      readonly op: 'update';
      readonly table: 'participations' | 'timing_rules' | 'sources' | 'places';
      readonly id: string;
      readonly set: Pick<TableUpdate<'participations'>, 'archived_at'>;
    };

/** Deletes the editor's autosaved copies of one record: a version was written for it. */
export interface DeleteWorkingCopiesStep {
  readonly op: 'delete_working_copies';
  readonly target_type: WorkingCopyTargetType;
  readonly target_id: string;
}

export type PlanStep = InsertStep | UpdateStep | DeleteWorkingCopiesStep;

/**
 * Everything one workspace edit writes, in the order it is written: the revision-log row
 * (`edit`) and the `steps`. The id of the log row is chosen by the database.
 */
export interface WorkspaceEditPlan {
  readonly edit: {
    readonly created_at: string;
    readonly summary: string;
    readonly changed_records: readonly ChangedRecord[];
    readonly readiness_changes: readonly ReadinessChange[];
    readonly undoes_edit_id: string | null;
  };
  readonly steps: readonly PlanStep[];
}

const at = (operation: string) => ({ table: 'workspace_edits', operation });

/**
 * The revision log. It is append-only: an edit is never changed or removed, and undoing an
 * edit writes a new edit whose `undoes_edit_id` points at the first one. There is no update or
 * delete method.
 */
export function createWorkspaceEditRepo(db: Db) {
  return {
    /**
     * Writes a whole edit in one transaction and returns the id of its log row. This is the
     * way to create an identity row (it needs its revision 1 and, for an entity, its lifespan
     * event in the same transaction, because the deferred checks run at commit). A failed step
     * rolls everything back. A revision written twice is a `conflict`.
     */
    async apply(plan: WorkspaceEditPlan): Promise<string> {
      // The plan is plain JSON, which its interface types cannot say (they have no index signature).
      return row(
        await db.rpc('tw_apply_workspace_edit', { p_edit: plan as unknown as Json }),
        at('apply'),
      );
    },

    async append(edit: NewWorkspaceEdit): Promise<WorkspaceEditRow> {
      return row(await db.from('workspace_edits').insert(edit).select().single(), at('append'));
    },

    async get(id: string): Promise<WorkspaceEditRow | null> {
      return maybeRow(
        await db.from('workspace_edits').select().eq('id', id).maybeSingle(),
        at('get'),
      );
    },

    /** The edit that undid `editId`, or `null` when it has not been undone. */
    async findUndoOf(editId: string): Promise<WorkspaceEditRow | null> {
      return maybeRow(
        await db.from('workspace_edits').select().eq('undoes_edit_id', editId).maybeSingle(),
        at('findUndoOf'),
      );
    },

    /** The newest edits first, at most `limit` of them (the log can be long, so it is not unbounded). */
    async listRecent(limit: number): Promise<WorkspaceEditRow[]> {
      return rows(
        await db
          .from('workspace_edits')
          .select()
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit),
        at('listRecent'),
      );
    },
  };
}

export type WorkspaceEditRepo = ReturnType<typeof createWorkspaceEditRepo>;
