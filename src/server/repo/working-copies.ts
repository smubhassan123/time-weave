import 'server-only';

import type { Db, TableInsert, TableRow } from './db';
import { done, maybeRow, row } from './outcome';

export type WorkingCopyRow = TableRow<'rich_text_working_copies'>;
export type WorkingCopyTargetType = WorkingCopyRow['target_type'];
export type WorkingCopyField = WorkingCopyRow['field'];

/** `updated_at` is required: the caller supplies the audit timestamp, so saves are deterministic. */
export type WorkingCopyInput = Omit<TableInsert<'rich_text_working_copies'>, 'updated_at'> & {
  readonly updated_at: string;
};

const TABLE = 'rich_text_working_copies';
const at = (operation: string) => ({ table: TABLE, operation });

/**
 * The editor's autosave. This is the one authored table that is overwritten in place: `save`
 * replaces the copy for one field of one record, and `remove` deletes it when a version is
 * written. Releases never read it.
 */
export function createWorkingCopyRepo(db: Db) {
  return {
    async get(
      targetType: WorkingCopyTargetType,
      targetId: string,
      field: WorkingCopyField,
    ): Promise<WorkingCopyRow | null> {
      return maybeRow(
        await db
          .from(TABLE)
          .select()
          .eq('target_type', targetType)
          .eq('target_id', targetId)
          .eq('field', field)
          .maybeSingle(),
        at('get'),
      );
    },

    async save(copy: WorkingCopyInput): Promise<WorkingCopyRow> {
      return row(
        await db
          .from(TABLE)
          .upsert(copy, { onConflict: 'target_type,target_id,field' })
          .select()
          .single(),
        at('save'),
      );
    },

    async remove(
      targetType: WorkingCopyTargetType,
      targetId: string,
      field: WorkingCopyField,
    ): Promise<void> {
      done(
        await db
          .from(TABLE)
          .delete()
          .eq('target_type', targetType)
          .eq('target_id', targetId)
          .eq('field', field),
        at('remove'),
      );
    },
  };
}

export type WorkingCopyRepo = ReturnType<typeof createWorkingCopyRepo>;
