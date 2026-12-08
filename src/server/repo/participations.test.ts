import { describe, expect, it } from 'vitest';

import { PARTICIPATION_PLAN_COLUMNS, createParticipationRepo } from './participations';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('participations', {
  create: createParticipationRepo,
  planColumns: PARTICIPATION_PLAN_COLUMNS,
  versionTable: 'participation_versions',
  currentFunction: 'tw_current_participation_versions',
  keyColumn: 'participation_id',
  sample: (key, revision) => ({
    participation_id: key,
    revision,
    entity_id: 'e1',
    event_id: 'v1',
    role_key: 'witness',
    editorial_order: 0,
    implied_rules_enabled: true,
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('participation identity', () => {
  it('get reads one row', async () => {
    const { db, queries } = createMockClient(respond({ id: 'p1' }));
    await createParticipationRepo(db).get('p1');
    expect(queries).toEqual([
      expectedQuery('participations', ['select'], ['eq', 'id', 'p1'], ['maybeSingle']),
    ]);
  });

  it('listByEvent and listByEntity hide archived rows unless asked', async () => {
    const byEvent = createMockClient(respond([]));
    await createParticipationRepo(byEvent.db).listByEvent('v1');
    expect(byEvent.queries).toEqual([
      expectedQuery(
        'participations',
        ['select'],
        ['eq', 'event_id', 'v1'],
        ['is', 'archived_at', null],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
    const byEntity = createMockClient(respond([]));
    await createParticipationRepo(byEntity.db).listByEntity('e1', { includeArchived: true });
    expect(byEntity.queries).toEqual([
      expectedQuery(
        'participations',
        ['select'],
        ['eq', 'entity_id', 'e1'],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listByEntities reads the active participations of many entities a chunk at a time', async () => {
    const ids = Array.from({ length: 151 }, (_, n) => `e${String(n)}`);
    const { db, queries } = createMockClient(respond([{ id: 'p1' }]), respond([{ id: 'p2' }]));
    expect(await createParticipationRepo(db).listByEntities(ids)).toEqual([
      { id: 'p1' },
      { id: 'p2' },
    ]);
    expect(queries).toEqual(
      [ids.slice(0, 150), ids.slice(150)].map((chunk) =>
        expectedQuery(
          'participations',
          ['select'],
          ['in', 'entity_id', chunk],
          ['is', 'archived_at', null],
          ['order', 'created_at'],
          ['order', 'id'],
          ['range', 0, 999],
        ),
      ),
    );
    const none = createMockClient();
    expect(await createParticipationRepo(none.db).listByEntities([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('setArchived updates only archived_at', async () => {
    const { db, queries } = createMockClient(respond({ id: 'p1' }));
    await createParticipationRepo(db).setArchived('p1', '2026-02-01T00:00:00Z');
    expect(queries).toEqual([
      expectedQuery(
        'participations',
        ['update', { archived_at: '2026-02-01T00:00:00Z' }],
        ['eq', 'id', 'p1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('list hides archived rows unless asked', async () => {
    const live = createMockClient(respond([]));
    await createParticipationRepo(live.db).list();
    expect(live.queries).toEqual([
      expectedQuery(
        'participations',
        ['select'],
        ['is', 'archived_at', null],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
    const all = createMockClient(respond([]));
    await createParticipationRepo(all.db).list({ includeArchived: true });
    expect(all.queries).toEqual([
      expectedQuery(
        'participations',
        ['select'],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });
});
