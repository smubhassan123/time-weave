import { describe, expect, it } from 'vitest';

import { RepoError } from './errors';
import { createSiteStateRepo } from './site-state';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

describe('site state repository', () => {
  it('get reads the one row', async () => {
    const state = { singleton: true, current_release_id: null, updated_at: '2026-01-01T00:00:00Z' };
    const { db, queries } = createMockClient(respond(state));
    expect(await createSiteStateRepo(db).get()).toEqual(state);
    expect(queries).toEqual([
      expectedQuery('site_state', ['select'], ['eq', 'singleton', true], ['single']),
    ]);
  });

  it('advance calls advance_site_state with the release, the operation, and the report', async () => {
    const { db, queries, rpcs } = createMockClient(respond({ advanced: true, number: 3 }));
    expect(await createSiteStateRepo(db).advance('r1', 'o1', { duration_ms: 12 })).toEqual({
      advanced: true,
      number: 3,
    });
    expect(queries).toEqual([]);
    expect(rpcs).toEqual([
      {
        fn: 'advance_site_state',
        args: { p_release_id: 'r1', p_operation_id: 'o1', p_report: { duration_ms: 12 } },
      },
    ]);
  });

  it('advance returns a stale pointer as an answer, not an error', async () => {
    const { db } = createMockClient(respond({ advanced: false, current_release_id: 'r0' }));
    expect(await createSiteStateRepo(db).advance('r1', 'o1', {})).toEqual({
      advanced: false,
      current_release_id: 'r0',
    });
  });

  it('advance maps a refusal to a RepoError and rejects an answer it cannot read', async () => {
    const refused = createMockClient(respondError('42501', 'only the author may publish'));
    await expect(createSiteStateRepo(refused.db).advance('r1', 'o1', {})).rejects.toMatchObject({
      kind: 'forbidden',
      operation: 'advance',
    });
    const odd = createMockClient(respond({ advanced: 'yes' }));
    await expect(createSiteStateRepo(odd.db).advance('r1', 'o1', {})).rejects.toBeInstanceOf(
      RepoError,
    );
  });

  it('its methods are get and advance, and nothing writes the table directly', () => {
    expect(Object.keys(createSiteStateRepo(createMockClient().db))).toEqual(['get', 'advance']);
  });
});
