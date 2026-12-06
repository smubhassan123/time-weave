import { describe, expect, it } from 'vitest';

import { createReleaseRepo } from './releases';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

const candidate = {
  input_hash: 'h1',
  conventions_version: 'c1',
  normalizer_version: 'n1',
  compiler_version: 'k1',
  solver_version: 's1',
  parent_release_id: null,
  notes: null,
};

describe('release repository', () => {
  it('get and getByNumber read at most one row', async () => {
    const get = createMockClient(respond({ id: 'r1' }));
    await createReleaseRepo(get.db).get('r1');
    expect(get.queries).toEqual([
      expectedQuery('releases', ['select'], ['eq', 'id', 'r1'], ['maybeSingle']),
    ]);
    const byNumber = createMockClient(respond(null));
    expect(await createReleaseRepo(byNumber.db).getByNumber(4)).toBeNull();
    expect(byNumber.queries).toEqual([
      expectedQuery('releases', ['select'], ['eq', 'number', 4], ['maybeSingle']),
    ]);
  });

  it('list filters by published state, newest first', async () => {
    const order = [
      ['order', 'created_at', { ascending: false }],
      ['order', 'id', { ascending: false }],
      ['range', 0, 999],
    ] as const;
    const everything = createMockClient(respond([]));
    await createReleaseRepo(everything.db).list();
    expect(everything.queries).toEqual([expectedQuery('releases', ['select'], ...order)]);
    const published = createMockClient(respond([]));
    await createReleaseRepo(published.db).list({ published: true });
    expect(published.queries).toEqual([
      expectedQuery('releases', ['select'], ['not', 'published_at', 'is', null], ...order),
    ]);
    const candidates = createMockClient(respond([]));
    await createReleaseRepo(candidates.db).list({ published: false });
    expect(candidates.queries).toEqual([
      expectedQuery('releases', ['select'], ['is', 'published_at', null], ...order),
    ]);
  });

  it('insertCandidate never sends a number or a publish time', async () => {
    const { db, queries } = createMockClient(respond({ id: 'r1', number: null }));
    await createReleaseRepo(db).insertCandidate(candidate);
    expect(queries).toEqual([
      expectedQuery('releases', ['insert', candidate], ['select'], ['single']),
    ]);
  });

  it('insertCandidate drops number and published_at even if a caller sneaks them in', async () => {
    const { db, queries } = createMockClient(respond({ id: 'r1' }));
    const sneaky = { ...candidate, number: 7, published_at: '2026-01-01T00:00:00Z', id: 'forced' };
    await createReleaseRepo(db).insertCandidate(sneaky);
    const sent = queries[0]?.calls[0]?.args[0] as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(Object.keys(candidate).sort());
  });

  it('insertCandidate defaults the parent and notes to null', async () => {
    const { db, queries } = createMockClient(respond({ id: 'r1' }));
    const { parent_release_id: _parent, notes: _notes, ...rest } = candidate;
    await createReleaseRepo(db).insertCandidate(rest);
    expect(queries[0]?.calls[0]?.args[0]).toMatchObject({ parent_release_id: null, notes: null });
  });

  it('insertCandidate reports a refusal as a typed error', async () => {
    const { db } = createMockClient(respondError('23001', 'a release is inserted as a candidate'));
    await expect(createReleaseRepo(db).insertCandidate(candidate)).rejects.toMatchObject({
      kind: 'immutable',
      table: 'releases',
    });
  });

  it('listItems reads every item, or one type, in a stable order', async () => {
    const all = createMockClient(respond([]));
    await createReleaseRepo(all.db).listItems('r1');
    expect(all.queries).toEqual([
      expectedQuery(
        'release_items',
        ['select'],
        ['eq', 'release_id', 'r1'],
        ['order', 'item_type'],
        ['order', 'item_id'],
        ['range', 0, 999],
      ),
    ]);
    const events = createMockClient(respond([]));
    await createReleaseRepo(events.db).listItems('r1', { itemType: 'event' });
    expect(events.queries[0]?.calls.slice(0, 3)).toEqual([
      { method: 'select', args: [] },
      { method: 'eq', args: ['release_id', 'r1'] },
      { method: 'eq', args: ['item_type', 'event'] },
    ]);
  });

  it('addItems stamps the release id on every item, and sends nothing for none', async () => {
    const { db, queries } = createMockClient(respond(null));
    await createReleaseRepo(db).addItems('r1', [
      { item_type: 'event', item_id: 'v1', revision: 2 },
      { item_type: 'entity', item_id: 'e1', revision: 1 },
    ]);
    expect(queries).toEqual([
      expectedQuery('release_items', [
        'insert',
        [
          { release_id: 'r1', item_type: 'event', item_id: 'v1', revision: 2 },
          { release_id: 'r1', item_type: 'entity', item_id: 'e1', revision: 1 },
        ],
      ]),
    ]);
    const none = createMockClient();
    await createReleaseRepo(none.db).addItems('r1', []);
    expect(none.queries).toEqual([]);
  });

  it('addItems to a published release is an immutable error', async () => {
    const { db } = createMockClient(respondError('23001', 'the release is published'));
    await expect(
      createReleaseRepo(db).addItems('r1', [{ item_type: 'event', item_id: 'v1', revision: 1 }]),
    ).rejects.toMatchObject({ kind: 'immutable', table: 'release_items' });
  });

  it('linkComponents links each result to the release, and sends nothing for none', async () => {
    const { db, queries } = createMockClient(respond(null));
    await createReleaseRepo(db).linkComponents('r1', ['c1', 'c2']);
    expect(queries).toEqual([
      expectedQuery('release_components', [
        'insert',
        [
          { release_id: 'r1', component_result_id: 'c1' },
          { release_id: 'r1', component_result_id: 'c2' },
        ],
      ]),
    ]);
    const none = createMockClient();
    await createReleaseRepo(none.db).linkComponents('r1', []);
    expect(none.queries).toEqual([]);
  });

  it('listComponents reads the results a release uses', async () => {
    const { db, queries } = createMockClient(respond([{ component_result_id: 'c1' }]));
    await createReleaseRepo(db).listComponents('r1');
    expect(queries).toEqual([
      expectedQuery(
        'release_components',
        ['select'],
        ['eq', 'release_id', 'r1'],
        ['order', 'component_result_id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('search documents are listed per release and added as given', async () => {
    const list = createMockClient(respond([]));
    await createReleaseRepo(list.db).listSearchDocuments('r1');
    expect(list.queries[0]).toEqual(
      expectedQuery(
        'release_search_documents',
        ['select'],
        ['eq', 'release_id', 'r1'],
        ['order', 'target_type'],
        ['order', 'target_id'],
        ['range', 0, 999],
      ),
    );
    const document = {
      release_id: 'r1',
      target_type: 'entity',
      target_id: 'e1',
      label: 'Abu Bakr',
      name_search: 'abu bakr',
    };
    const add = createMockClient(respond(null));
    await createReleaseRepo(add.db).addSearchDocuments([document]);
    expect(add.queries).toEqual([
      expectedQuery('release_search_documents', ['insert', [document]]),
    ]);
    const none = createMockClient();
    await createReleaseRepo(none.db).addSearchDocuments([]);
    expect(none.queries).toEqual([]);
  });

  it('listHolding finds the releases that hold any of the items, once each', async () => {
    const { db, queries } = createMockClient(
      respond([{ release_id: 'r1' }, { release_id: 'r2' }]),
      respond([{ release_id: 'r1' }]),
      respond([{ id: 'r1' }, { id: 'r2' }]),
    );
    const found = await createReleaseRepo(db).listHolding([
      { type: 'entity', id: 'e1' },
      { type: 'event', id: 'v1' },
    ]);
    expect(found).toEqual([{ id: 'r1' }, { id: 'r2' }]);
    expect(queries.map((query) => query.table)).toEqual([
      'release_items',
      'release_items',
      'releases',
    ]);
    expect(queries[0]?.calls).toEqual(
      expect.arrayContaining([
        { method: 'eq', args: ['item_type', 'entity'] },
        { method: 'in', args: ['item_id', ['e1']] },
      ]),
    );
    expect(queries[2]?.calls).toEqual(
      expect.arrayContaining([{ method: 'in', args: ['id', ['r1', 'r2']] }]),
    );
  });

  it('listHolding asks nothing of the releases when no item is held', async () => {
    const { db, queries } = createMockClient(respond([]));
    expect(await createReleaseRepo(db).listHolding([{ type: 'entity', id: 'e1' }])).toEqual([]);
    expect(queries.map((query) => query.table)).toEqual(['release_items']);
    const none = createMockClient();
    expect(await createReleaseRepo(none.db).listHolding([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('has no way to publish, change, or delete a release', () => {
    const repo = createReleaseRepo(createMockClient().db);
    expect(
      Object.keys(repo).filter((name) => /publish|update|delete|remove|prune/i.test(name)),
    ).toEqual([]);
  });
});
