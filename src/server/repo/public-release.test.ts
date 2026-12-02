import { describe, expect, it } from 'vitest';

import { getCurrentRelease, getPublishedRelease } from './public-release';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

const COLUMNS = 'id, number, normalizer_version, published_at';
const release = {
  id: 'r-42',
  number: 42,
  normalizer_version: '1',
  published_at: '2026-12-02T00:00:00Z',
};

describe('the published release', () => {
  it('is read by number, only when published, with named columns', async () => {
    const { db, queries } = createMockClient(respond(release));
    expect(await getPublishedRelease(db, 42)).toEqual({
      id: 'r-42',
      number: 42,
      normalizerVersion: '1',
    });
    expect(queries).toEqual([
      expectedQuery(
        'releases',
        ['select', COLUMNS],
        ['eq', 'number', 42],
        ['not', 'published_at', 'is', null],
        ['single'],
      ),
    ]);
  });

  it('is not found for an unknown number, and a candidate has no number to ask for', async () => {
    const { db } = createMockClient(respondError('PGRST116', 'no rows'));
    await expect(getPublishedRelease(db, 9)).rejects.toMatchObject({ kind: 'not_found' });

    const candidate = createMockClient(respond({ ...release, number: null, published_at: null }));
    await expect(getPublishedRelease(candidate.db, 9)).rejects.toMatchObject({
      kind: 'not_found',
    });
  });

  it('is the one the live pointer names, and not found before the first publish', async () => {
    const live = createMockClient(respond({ releases: release }));
    expect(await getCurrentRelease(live.db)).toMatchObject({ number: 42 });
    expect(live.queries).toEqual([
      expectedQuery(
        'site_state',
        ['select', `releases (${COLUMNS})`],
        ['eq', 'singleton', true],
        ['single'],
      ),
    ]);

    const none = createMockClient(respond({ releases: null }));
    await expect(getCurrentRelease(none.db)).rejects.toMatchObject({ kind: 'not_found' });
  });
});
