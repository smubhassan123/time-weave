import { describe, expect, it } from 'vitest';

import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';
import { createWorkspaceEditRepo } from './workspace-edits';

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
    expect(Object.keys(repo).sort()).toEqual(['append', 'findUndoOf', 'get', 'listRecent']);
  });
});
