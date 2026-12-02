import 'server-only';

import type { Db, TableInsert, TableRow } from './db';
import { maybeRow, row, rows } from './outcome';

export type WorkspaceEditRow = TableRow<'workspace_edits'>;
export type NewWorkspaceEdit = TableInsert<'workspace_edits'>;

const at = (operation: string) => ({ table: 'workspace_edits', operation });

/**
 * The revision log. It is append-only: an edit is never changed or removed, and undoing an
 * edit writes a new edit whose `undoes_edit_id` points at the first one. There is no update or
 * delete method.
 */
export function createWorkspaceEditRepo(db: Db) {
  return {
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
