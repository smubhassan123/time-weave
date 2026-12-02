import { describe, expect, it } from 'vitest';

import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { createWorkingCopyRepo } from './working-copies';

const copy = {
  target_type: 'entity',
  target_id: 'e1',
  field: 'body',
  doc: { type: 'doc', content: [] },
  schema_version: 1,
  base_revision: 2,
  updated_at: '2026-03-01T10:00:00Z',
};

describe('working copy repository', () => {
  it('get reads the copy for one field of one record', async () => {
    const { db, queries } = createMockClient(respond(copy));
    expect(await createWorkingCopyRepo(db).get('entity', 'e1', 'body')).toEqual(copy);
    expect(queries).toEqual([
      expectedQuery(
        'rich_text_working_copies',
        ['select'],
        ['eq', 'target_type', 'entity'],
        ['eq', 'target_id', 'e1'],
        ['eq', 'field', 'body'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('save overwrites in place on the table key, with the caller timestamp', async () => {
    const { db, queries } = createMockClient(respond(copy));
    await createWorkingCopyRepo(db).save(copy);
    expect(queries).toEqual([
      expectedQuery(
        'rich_text_working_copies',
        ['upsert', copy, { onConflict: 'target_type,target_id,field' }],
        ['select'],
        ['single'],
      ),
    ]);
  });

  it('remove deletes the copy for one field', async () => {
    const { db, queries } = createMockClient(respond(null));
    await createWorkingCopyRepo(db).remove('entity', 'e1', 'body');
    expect(queries).toEqual([
      expectedQuery(
        'rich_text_working_copies',
        ['delete'],
        ['eq', 'target_type', 'entity'],
        ['eq', 'target_id', 'e1'],
        ['eq', 'field', 'body'],
      ),
    ]);
  });
});
