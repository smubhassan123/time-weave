import { describe, expect, it } from 'vitest';

import { PATH_ITEM_PLAN_COLUMNS, PATH_PLAN_COLUMNS, createReadingPathRepo } from './reading-paths';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { DROPPED_COLUMNS, describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('reading paths', {
  create: createReadingPathRepo,
  planColumns: PATH_PLAN_COLUMNS,
  versionTable: 'reading_path_versions',
  currentFunction: 'tw_current_reading_path_versions',
  keyColumn: 'path_id',
  sample: (key, revision) => ({
    path_id: key,
    revision,
    title: 'The first years',
    summary: null,
    perspective_entity_id: null,
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('reading path identity', () => {
  it('get, getBySlug and updateIdentity build the expected queries', async () => {
    const get = createMockClient(respond({ id: 'r1' }));
    await createReadingPathRepo(get.db).get('r1');
    expect(get.queries).toEqual([
      expectedQuery('reading_paths', ['select'], ['eq', 'id', 'r1'], ['maybeSingle']),
    ]);
    const bySlug = createMockClient(respond(null));
    await createReadingPathRepo(bySlug.db).getBySlug('first-years');
    expect(bySlug.queries[0]?.calls[1]).toEqual({ method: 'eq', args: ['slug', 'first-years'] });
    const update = createMockClient(respond({ id: 'r1' }));
    await createReadingPathRepo(update.db).updateIdentity('r1', { readiness: 'draft' });
    expect(update.queries).toEqual([
      expectedQuery(
        'reading_paths',
        ['update', { readiness: 'draft' }],
        ['eq', 'id', 'r1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('list hides archived paths unless asked', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createReadingPathRepo(db).list();
    expect(queries[0]?.calls[1]).toEqual({ method: 'is', args: ['archived_at', null] });
  });
});

describe('reading path items', () => {
  it('listItems reads one revision in reading order', async () => {
    const { db, queries } = createMockClient(respond([{ item_id: 'i1' }]));
    expect(await createReadingPathRepo(db).listItems('r1', 2)).toEqual([{ item_id: 'i1' }]);
    expect(queries).toEqual([
      expectedQuery(
        'reading_path_items',
        ['select'],
        ['eq', 'path_id', 'r1'],
        ['eq', 'revision', 2],
        ['order', 'position'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listItemsForPlan reads the same items with only the plan columns, none of them derived text', async () => {
    const { db, queries } = createMockClient(respond([{ item_id: 'i1' }]));
    expect(await createReadingPathRepo(db).listItemsForPlan('r1', 2)).toEqual([{ item_id: 'i1' }]);
    expect(queries).toEqual([
      expectedQuery(
        'reading_path_items',
        ['select', PATH_ITEM_PLAN_COLUMNS],
        ['eq', 'path_id', 'r1'],
        ['eq', 'revision', 2],
        ['order', 'position'],
        ['range', 0, 999],
      ),
    ]);
    const columns = PATH_ITEM_PLAN_COLUMNS.split(',');
    expect(columns).toEqual(
      expect.arrayContaining(['path_id', 'revision', 'position', 'event_id']),
    );
    for (const dropped of DROPPED_COLUMNS) {
      expect(columns).not.toContain(dropped);
    }
  });

  it('listItemsReferencingEvent finds every item that points at an event', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createReadingPathRepo(db).listItemsReferencingEvent('v1');
    expect(queries).toEqual([
      expectedQuery(
        'reading_path_items',
        ['select'],
        ['eq', 'event_id', 'v1'],
        ['order', 'path_id'],
        ['order', 'revision', { ascending: false }],
        ['order', 'position'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('finds the versions and items whose perspective is an entity, in any revision', async () => {
    const versions = createMockClient(respond([]));
    await createReadingPathRepo(versions.db).listVersionsWithPerspective('p1');
    expect(versions.queries).toEqual([
      expectedQuery(
        'reading_path_versions',
        ['select'],
        ['eq', 'perspective_entity_id', 'p1'],
        ['order', 'path_id'],
        ['order', 'revision', { ascending: false }],
        ['range', 0, 999],
      ),
    ]);
    const items = createMockClient(respond([]));
    await createReadingPathRepo(items.db).listItemsWithPerspective('p1');
    expect(items.queries).toEqual([
      expectedQuery(
        'reading_path_items',
        ['select'],
        ['eq', 'perspective_entity_id', 'p1'],
        ['order', 'path_id'],
        ['order', 'revision', { ascending: false }],
        ['order', 'position'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('appendItems inserts the rows, and nothing for an empty list', async () => {
    const item = { path_id: 'r1', revision: 2, item_id: 'i1', position: 0, event_id: 'v1' };
    const { db, queries } = createMockClient(respond(null));
    await createReadingPathRepo(db).appendItems([item]);
    expect(queries).toEqual([expectedQuery('reading_path_items', ['insert', [item]])]);
    const none = createMockClient();
    await createReadingPathRepo(none.db).appendItems([]);
    expect(none.queries).toEqual([]);
  });

  it('offers no way to change or remove an item', () => {
    const repo = createReadingPathRepo(createMockClient().db);
    expect(
      Object.keys(repo).filter((name) => /delete|remove|reorder|moveItem/i.test(name)),
    ).toEqual([]);
  });
});
