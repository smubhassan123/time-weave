import { describe, expect, it } from 'vitest';

import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';
import { RULE_PLAN_COLUMNS, createTimingRuleRepo } from './timing-rules';

const EVENT = '0b6f3f0e-1c6e-4f3a-9d57-3a5c1b0e8a11';

describeVersionedRepo('timing rules', {
  create: createTimingRuleRepo,
  planColumns: RULE_PLAN_COLUMNS,
  versionTable: 'timing_rule_versions',
  currentFunction: 'tw_current_timing_rule_versions',
  keyColumn: 'rule_id',
  sample: (key, revision) => ({
    rule_id: key,
    revision,
    kind: 'occurrence_window',
    definition_schema_version: 1,
    event_a_id: 'v1',
    event_a_endpoint: null,
    event_b_id: null,
    event_b_endpoint: null,
    definition: {},
    normalization_state: 'pending',
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('timing rule identity', () => {
  it('get, list and setArchived build the expected queries', async () => {
    const get = createMockClient(respond({ id: 't1' }));
    await createTimingRuleRepo(get.db).get('t1');
    expect(get.queries).toEqual([
      expectedQuery('timing_rules', ['select'], ['eq', 'id', 't1'], ['maybeSingle']),
    ]);
    const list = createMockClient(respond([]));
    await createTimingRuleRepo(list.db).list({ includeArchived: true });
    expect(list.queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'order',
      'order',
      'range',
    ]);
    const archive = createMockClient(respond({ id: 't1' }));
    await createTimingRuleRepo(archive.db).setArchived('t1', '2026-02-01T00:00:00Z');
    expect(archive.queries[0]?.calls[0]).toEqual({
      method: 'update',
      args: [{ archived_at: '2026-02-01T00:00:00Z' }],
    });
  });

  it('listVersionsReferencingEvent finds rules by either endpoint event', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createTimingRuleRepo(db).listVersionsReferencingEvent(EVENT);
    expect(queries).toEqual([
      expectedQuery(
        'timing_rule_versions',
        ['select'],
        ['or', `event_a_id.eq.${EVENT},event_b_id.eq.${EVENT}`],
        ['order', 'rule_id'],
        ['order', 'revision', { ascending: false }],
        ['range', 0, 999],
      ),
    ]);
  });

  it('refuses an event id that is not a uuid, so it cannot alter the filter', async () => {
    const { db, queries } = createMockClient();
    await expect(
      createTimingRuleRepo(db).listVersionsReferencingEvent('x),event_b_id.not.is.null'),
    ).rejects.toMatchObject({ kind: 'invalid' });
    expect(queries).toEqual([]);
  });
});
