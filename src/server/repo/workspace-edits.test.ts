import { describe, expect, it } from 'vitest';

import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';
import { createWorkspaceEditRepo } from './workspace-edits';
import type { WorkspaceEditPlan } from './workspace-edits';

describe('workspace edit repository', () => {
  it('append inserts the edit and returns the stored row', async () => {
    const edit = { summary: 'Edited Abu Bakr', changed_records: [], readiness_changes: [] };
    const { db, queries } = createMockClient(respond({ id: 'w1', ...edit }));
    expect(await createWorkspaceEditRepo(db).append(edit)).toEqual({ id: 'w1', ...edit });
    expect(queries).toEqual([
      expectedQuery('workspace_edits', ['insert', edit], ['select'], ['single']),
    ]);
  });

  it('append records an undo through undoes_edit_id', async () => {
    const { db, queries } = createMockClient(respond({ id: 'w2' }));
    await createWorkspaceEditRepo(db).append({ summary: 'Undo', undoes_edit_id: 'w1' });
    expect(queries[0]?.calls[0]).toEqual({
      method: 'insert',
      args: [{ summary: 'Undo', undoes_edit_id: 'w1' }],
    });
  });

  it('append reports undoing the same edit twice as a conflict', async () => {
    const { db } = createMockClient(respondError('23505', 'duplicate key value'));
    await expect(
      createWorkspaceEditRepo(db).append({ summary: 'Undo again', undoes_edit_id: 'w1' }),
    ).rejects.toMatchObject({ kind: 'conflict', table: 'workspace_edits' });
  });

  it('get and findUndoOf read at most one row', async () => {
    const get = createMockClient(respond(null));
    expect(await createWorkspaceEditRepo(get.db).get('w1')).toBeNull();
    expect(get.queries).toEqual([
      expectedQuery('workspace_edits', ['select'], ['eq', 'id', 'w1'], ['maybeSingle']),
    ]);
    const undo = createMockClient(respond({ id: 'w2' }));
    expect(await createWorkspaceEditRepo(undo.db).findUndoOf('w1')).toEqual({ id: 'w2' });
    expect(undo.queries).toEqual([
      expectedQuery('workspace_edits', ['select'], ['eq', 'undoes_edit_id', 'w1'], ['maybeSingle']),
    ]);
  });

  it('listRecent reads the newest edits first with a limit', async () => {
    const { db, queries } = createMockClient(respond([{ id: 'w2' }, { id: 'w1' }]));
    expect(await createWorkspaceEditRepo(db).listRecent(20)).toEqual([{ id: 'w2' }, { id: 'w1' }]);
    expect(queries).toEqual([
      expectedQuery(
        'workspace_edits',
        ['select'],
        ['order', 'created_at', { ascending: false }],
        ['order', 'id', { ascending: false }],
        ['limit', 20],
      ),
    ]);
  });

  it('is append-only: no update or delete', () => {
    const repo = createWorkspaceEditRepo(createMockClient().db);
    expect(Object.keys(repo).sort()).toEqual([
      'append',
      'apply',
      'findUndoOf',
      'get',
      'listRecent',
    ]);
  });

  describe('apply', () => {
    const plan: WorkspaceEditPlan = {
      edit: {
        created_at: '2026-06-01T00:00:00.000Z',
        summary: 'Add Abu Bakr',
        changed_records: [{ type: 'entity', id: 'a1', revision: 1, change: 'created' }],
        readiness_changes: [],
        undoes_edit_id: null,
      },
      steps: [
        { op: 'insert', table: 'sources', row: { id: 's1' } },
        { op: 'update', table: 'sources', id: 's1', set: { archived_at: null } },
        { op: 'delete_working_copies', target_type: 'entity', target_id: 'a1' },
      ],
    };

    it('writes the whole plan with one call to the transaction function and returns the edit id', async () => {
      const { db, queries, rpcs } = createMockClient(respond('w9'));
      expect(await createWorkspaceEditRepo(db).apply(plan)).toBe('w9');
      expect(rpcs).toEqual([{ fn: 'tw_apply_workspace_edit', args: { p_edit: plan } }]);
      expect(queries).toEqual([]);
    });

    it('reports a failed step as the error of the whole edit', async () => {
      const { db } = createMockClient(respondError('23505', 'duplicate key value'));
      await expect(createWorkspaceEditRepo(db).apply(plan)).rejects.toMatchObject({
        kind: 'conflict',
        table: 'workspace_edits',
        operation: 'apply',
        code: '23505',
      });
    });

    it('reports a refused deferred check as invalid', async () => {
      const { db } = createMockClient(respondError('23514', 'has no revision 1'));
      await expect(createWorkspaceEditRepo(db).apply(plan)).rejects.toMatchObject({
        kind: 'invalid',
      });
    });
  });
});
