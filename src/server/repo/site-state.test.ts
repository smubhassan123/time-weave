import { describe, expect, it } from 'vitest';

import { createSiteStateRepo } from './site-state';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

describe('site state repository', () => {
  it('get reads the one row', async () => {
    const state = { singleton: true, current_release_id: null, updated_at: '2026-01-01T00:00:00Z' };
    const { db, queries } = createMockClient(respond(state));
    expect(await createSiteStateRepo(db).get()).toEqual(state);
    expect(queries).toEqual([
      expectedQuery('site_state', ['select'], ['eq', 'singleton', true], ['single']),
    ]);
  });

  it('is read-only: its only method is get', () => {
    expect(Object.keys(createSiteStateRepo(createMockClient().db))).toEqual(['get']);
  });
});
