import { describe, expect, it } from 'vitest';

import { EVENT_PLAN_COLUMNS, createEventRepo } from './events';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('events', {
  create: createEventRepo,
  planColumns: EVENT_PLAN_COLUMNS,
  versionTable: 'event_versions',
  currentFunction: 'tw_current_event_versions',
  keyColumn: 'event_id',
  sample: (key, revision) => ({
    event_id: key,
    revision,
    title: 'The Hijra',
    kind: 'duration',
    display_class: 'period',
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('event identity', () => {
  it('get and getBySlug read one row', async () => {
    const byId = createMockClient(respond({ id: 'v1' }));
    await createEventRepo(byId.db).get('v1');
    expect(byId.queries).toEqual([
      expectedQuery('events', ['select'], ['eq', 'id', 'v1'], ['maybeSingle']),
    ]);
    const bySlug = createMockClient(respond(null));
    await createEventRepo(bySlug.db).getBySlug('the-hijra');
    expect(bySlug.queries).toEqual([
      expectedQuery('events', ['select'], ['eq', 'slug', 'the-hijra'], ['maybeSingle']),
    ]);
  });

  it('list hides archived events unless asked', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createEventRepo(db).list();
    expect(queries).toEqual([
      expectedQuery(
        'events',
        ['select'],
        ['is', 'archived_at', null],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('updateIdentity sends the patch for one id', async () => {
    const { db, queries } = createMockClient(respond({ id: 'v1' }));
    await createEventRepo(db).updateIdentity('v1', { redirect_to_event_id: 'v2' });
    expect(queries).toEqual([
      expectedQuery(
        'events',
        ['update', { redirect_to_event_id: 'v2' }],
        ['eq', 'id', 'v1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });
});

describe('event attachments', () => {
  it('listAssets reads the attachments of one revision in display order', async () => {
    const { db, queries } = createMockClient(respond([{ asset_id: 'a1' }]));
    expect(await createEventRepo(db).listAssets('v1', 2)).toEqual([{ asset_id: 'a1' }]);
    expect(queries).toEqual([
      expectedQuery(
        'event_assets',
        ['select'],
        ['eq', 'event_id', 'v1'],
        ['eq', 'revision', 2],
        ['order', 'ordering'],
        ['order', 'asset_id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listAssetsOf reads the attachments of many revisions, 50 revisions to a request', async () => {
    const revisions = Array.from({ length: 51 }, (_, n) => ({
      eventId: `v${String(n)}`,
      revision: 2,
    }));
    const { db, queries } = createMockClient(respond([{ asset_id: 'a1' }]), respond([]));
    expect(await createEventRepo(db).listAssetsOf(revisions)).toEqual([{ asset_id: 'a1' }]);
    expect(queries.map((query) => query.calls.map((call) => call.method))).toEqual([
      ['select', 'or', 'order', 'order', 'order', 'order', 'range'],
      ['select', 'or', 'order', 'order', 'order', 'order', 'range'],
    ]);
    expect(queries[0]?.calls[1]?.args).toEqual([
      revisions
        .slice(0, 50)
        .map((at) => `and(event_id.eq.${at.eventId},revision.eq.2)`)
        .join(','),
    ]);
    expect(queries[1]?.calls[1]?.args).toEqual(['and(event_id.eq.v50,revision.eq.2)']);
    const none = createMockClient();
    expect(await createEventRepo(none.db).listAssetsOf([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('appendAssets inserts the rows, and nothing for an empty list', async () => {
    const asset = { event_id: 'v1', revision: 2, asset_id: 'a1', caption: 'A map' };
    const { db, queries } = createMockClient(respond(null));
    await createEventRepo(db).appendAssets([asset]);
    expect(queries).toEqual([expectedQuery('event_assets', ['insert', [asset]])]);
    const none = createMockClient();
    await createEventRepo(none.db).appendAssets([]);
    expect(none.queries).toEqual([]);
  });

  it('appendAssets surfaces an unverified asset as invalid', async () => {
    const { db } = createMockClient(respondError('23514', 'asset is not verified'));
    await expect(
      createEventRepo(db).appendAssets([{ event_id: 'v1', revision: 1, asset_id: 'a1' }]),
    ).rejects.toMatchObject({ kind: 'invalid', table: 'event_assets' });
  });

  it('has no update or delete for versions or attachments', () => {
    const repo = createEventRepo(createMockClient().db);
    expect(Object.keys(repo).filter((name) => /delete|remove|replace/i.test(name))).toEqual([]);
  });

  it('listAllAssets reads every revision of every event in a stable order', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createEventRepo(db).listAllAssets();
    expect(queries).toEqual([
      expectedQuery(
        'event_assets',
        ['select'],
        ['order', 'event_id'],
        ['order', 'revision'],
        ['order', 'ordering'],
        ['order', 'asset_id'],
        ['range', 0, 999],
      ),
    ]);
  });
});
