import { describe, expect, it } from 'vitest';

import { createEntityRepo } from './entities';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('entities', {
  create: createEntityRepo,
  versionTable: 'entity_versions',
  keyColumn: 'entity_id',
  sample: (key, revision) => ({
    entity_id: key,
    revision,
    display_name: 'Abu Bakr',
    names: {},
    aliases: [],
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('entity identity', () => {
  it('get and getBySlug read one row', async () => {
    const byId = createMockClient(respond({ id: 'e1' }));
    await createEntityRepo(byId.db).get('e1');
    expect(byId.queries).toEqual([
      expectedQuery('entities', ['select'], ['eq', 'id', 'e1'], ['maybeSingle']),
    ]);
    const bySlug = createMockClient(respond(null));
    expect(await createEntityRepo(bySlug.db).getBySlug('abu-bakr')).toBeNull();
    expect(bySlug.queries).toEqual([
      expectedQuery('entities', ['select'], ['eq', 'slug', 'abu-bakr'], ['maybeSingle']),
    ]);
  });

  it('list hides archived entities unless asked', async () => {
    const hidden = createMockClient(respond([]));
    await createEntityRepo(hidden.db).list();
    expect(hidden.queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'is',
      'order',
      'order',
      'range',
    ]);
    const all = createMockClient(respond([]));
    await createEntityRepo(all.db).list({ includeArchived: true });
    expect(all.queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'order',
      'order',
      'range',
    ]);
  });

  it('updateIdentity sends the patch for one id and returns the new row', async () => {
    const { db, queries } = createMockClient(respond({ id: 'e1', readiness: 'ready' }));
    const updated = await createEntityRepo(db).updateIdentity('e1', { readiness: 'ready' });
    expect(updated).toEqual({ id: 'e1', readiness: 'ready' });
    expect(queries).toEqual([
      expectedQuery(
        'entities',
        ['update', { readiness: 'ready' }],
        ['eq', 'id', 'e1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('updateIdentity sets an archive and its redirect together', async () => {
    const { db, queries } = createMockClient(respond({ id: 'e1' }));
    await createEntityRepo(db).updateIdentity('e1', {
      archived_at: '2026-02-01T00:00:00Z',
      redirect_to_entity_id: 'e2',
    });
    expect(queries[0]?.calls[0]).toEqual({
      method: 'update',
      args: [{ archived_at: '2026-02-01T00:00:00Z', redirect_to_entity_id: 'e2' }],
    });
  });

  it('updateIdentity fails with not_found when no row matches', async () => {
    const { db } = createMockClient(respond(null));
    await expect(createEntityRepo(db).updateIdentity('x', { slug: 'y' })).rejects.toMatchObject({
      kind: 'not_found',
      table: 'entities',
      operation: 'updateIdentity',
    });
  });
});

describe('entity delete', () => {
  it('lists the duplicates archived into an entity', async () => {
    const { db, queries } = createMockClient(respond([{ id: 'e2' }]));
    expect(await createEntityRepo(db).listRedirectingTo('e1')).toEqual([{ id: 'e2' }]);
    expect(queries[0]?.calls.slice(0, 3)).toEqual([
      { method: 'select', args: [] },
      { method: 'eq', args: ['redirect_to_entity_id', 'e1'] },
      { method: 'order', args: ['id'] },
    ]);
  });

  it('deletes through the transaction function, one call for everything that goes', async () => {
    const { db, queries, rpcs } = createMockClient(respond(null));
    await createEntityRepo(db).deletePermanently('e1');
    expect(rpcs).toEqual([{ fn: 'tw_delete_entity', args: { p_entity_id: 'e1' } }]);
    expect(queries).toEqual([]);
  });

  it('reports a refused delete as a typed error', async () => {
    const { db } = createMockClient(respondError('23001', 'in a kept release'));
    await expect(createEntityRepo(db).deletePermanently('e1')).rejects.toMatchObject({
      kind: 'immutable',
      table: 'entities',
      operation: 'delete',
    });
  });
});
