import { describe, expect, it } from 'vitest';

import { SOURCE_PLAN_COLUMNS, createSourceRepo } from './sources';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('sources', {
  create: createSourceRepo,
  planColumns: SOURCE_PLAN_COLUMNS,
  versionTable: 'source_versions',
  currentFunction: 'tw_current_source_versions',
  keyColumn: 'source_id',
  sample: (key, revision) => ({
    source_id: key,
    revision,
    kind: 'book',
    title: 'Sirat Rasul Allah',
    author: null,
    locator: null,
    note: null,
    url: null,
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('source identity', () => {
  it('get, list and setArchived build the expected queries', async () => {
    const get = createMockClient(respond({ id: 's1' }));
    await createSourceRepo(get.db).get('s1');
    expect(get.queries).toEqual([
      expectedQuery('sources', ['select'], ['eq', 'id', 's1'], ['maybeSingle']),
    ]);
    const list = createMockClient(respond([]));
    await createSourceRepo(list.db).list();
    expect(list.queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'is',
      'order',
      'order',
      'range',
    ]);
    const archive = createMockClient(respond({ id: 's1' }));
    await createSourceRepo(archive.db).setArchived('s1', null);
    expect(archive.queries).toEqual([
      expectedQuery(
        'sources',
        ['update', { archived_at: null }],
        ['eq', 'id', 's1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });
});

describe('source links', () => {
  it('listLinksForTarget reads the links of one record revision', async () => {
    const { db, queries } = createMockClient(respond([{ source_id: 's1' }]));
    await createSourceRepo(db).listLinksForTarget('event', 'v1', 3);
    expect(queries).toEqual([
      expectedQuery(
        'source_links',
        ['select'],
        ['eq', 'target_type', 'event'],
        ['eq', 'target_id', 'v1'],
        ['eq', 'target_revision', 3],
        ['order', 'source_id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listLinksForSource reads every citation of a source', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createSourceRepo(db).listLinksForSource('s1');
    expect(queries).toEqual([
      expectedQuery(
        'source_links',
        ['select'],
        ['eq', 'source_id', 's1'],
        ['order', 'target_type'],
        ['order', 'target_id'],
        ['order', 'target_revision'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('appendLinks inserts the rows, and nothing for an empty list', async () => {
    const link = { source_id: 's1', target_type: 'event', target_id: 'v1', target_revision: 2 };
    const { db, queries } = createMockClient(respond(null));
    await createSourceRepo(db).appendLinks([link]);
    expect(queries).toEqual([expectedQuery('source_links', ['insert', [link]])]);
    const none = createMockClient();
    await createSourceRepo(none.db).appendLinks([]);
    expect(none.queries).toEqual([]);
  });

  it('offers no way to change or remove a link or a version', () => {
    const repo = createSourceRepo(createMockClient().db);
    expect(Object.keys(repo).filter((name) => /update|delete|remove|unlink/i.test(name))).toEqual(
      [],
    );
  });

  it('listLinksForTargetType reads the links of one record type, every revision', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createSourceRepo(db).listLinksForTargetType('event');
    expect(queries).toEqual([
      expectedQuery(
        'source_links',
        ['select'],
        ['eq', 'target_type', 'event'],
        ['order', 'target_id'],
        ['order', 'target_revision'],
        ['order', 'source_id'],
        ['range', 0, 999],
      ),
    ]);
  });
});
