import { describe, expect, it } from 'vitest';

import { createPinnedInputRepo } from './pinned-inputs';
import type { PublishedRelease } from './public-release';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

const release = { id: 'r-1', number: 1, normalizerVersion: '1' } as PublishedRelease;
const [A, B] = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
] as const;

const pins = (...items: [string, number][]) =>
  respond(items.map(([item_id, revision]) => ({ item_id, revision })));

describe('what the restore check reads of a release', () => {
  it('reads each pinned entity at its pinned revision, with its lifespan event', async () => {
    const { db, queries } = createMockClient(
      pins([A, 2]),
      respond([{ id: A, lifespan_event_id: B }]),
      respond([{ entity_id: A, is_ongoing: true, about_refs: { assets: [B] } }]),
    );
    expect(await createPinnedInputRepo(db).entities(release)).toEqual([
      { id: A, lifespan_event_id: B, is_ongoing: true, about_refs: { assets: [B] } },
    ]);
    expect(queries.map((query) => query.table)).toEqual([
      'release_items',
      'entities',
      'entity_versions',
    ]);
    expect(queries[2]).toEqual(
      expectedQuery(
        'entity_versions',
        ['select', 'entity_id, is_ongoing, about_refs'],
        ['or', `and(entity_id.eq.${A},revision.eq.2)`],
        ['limit', 1],
      ),
    );
  });

  it('reads the kind and files of each pinned event revision', async () => {
    const { db, queries } = createMockClient(
      pins([A, 1]),
      respond([{ event_id: A, kind: 'duration', body_refs: null }]),
      pins([A, 1]),
      respond([{ event_id: A, asset_id: B }]),
    );
    const repo = createPinnedInputRepo(db);
    expect(await repo.events(release)).toEqual([{ id: A, kind: 'duration', body_refs: null }]);
    expect(await repo.attachments(release)).toEqual([{ event_id: A, asset_id: B }]);
    expect(queries[3]).toEqual(
      expectedQuery(
        'event_assets',
        ['select', 'event_id, asset_id'],
        ['or', `and(event_id.eq.${A},revision.eq.1)`],
        ['order', 'event_id'],
        ['order', 'asset_id'],
        ['range', 0, 999],
      ),
    );
  });

  it('joins a participation to whether its roles imply rules, at the pinned revision', async () => {
    const { db } = createMockClient(
      pins([A, 3]),
      respond([{ id: A, entity_id: B, event_id: B, role_key: 'participant' }]),
      respond([{ participation_id: A, implied_rules_enabled: false }]),
    );
    expect(await createPinnedInputRepo(db).participations(release)).toEqual([
      { id: A, entity_id: B, event_id: B, role_key: 'participant', implied_rules_enabled: false },
    ]);
  });

  it('reads whole timing rule versions, and leaves out an identity that has no pinned version', async () => {
    const version = { rule_id: A, revision: 4, kind: 'before' };
    const { db } = createMockClient(pins([A, 4]), respond([version]));
    expect(await createPinnedInputRepo(db).rules(release)).toEqual([version]);

    const missing = createMockClient(
      pins([A, 2]),
      respond([{ id: A, lifespan_event_id: B }]),
      respond([]),
    );
    expect(await createPinnedInputRepo(missing.db).entities(release)).toEqual([]);
  });
});
