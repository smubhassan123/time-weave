import { describe, expect, it } from 'vitest';

import { createEntityRepo } from './entities';
import { createEventRepo } from './events';
import { createFeaturedComparisonRepo } from './featured-comparisons';
import { createParticipationRepo } from './participations';
import { createPassageRepo } from './passages';
import { createPlaceRepo } from './places';
import { createReadingPathRepo } from './reading-paths';
import { createSourceRepo } from './sources';
import { createMockClient, respond } from './testing/mock-client';
import { createTimingRuleRepo } from './timing-rules';

/** The records with a slug of their own. */
const slugged = [
  ['entities', createEntityRepo],
  ['events', createEventRepo],
  ['passages', createPassageRepo],
  ['reading_paths', createReadingPathRepo],
  ['featured_comparisons', createFeaturedComparisonRepo],
] as const;

const repos = [
  ...slugged,
  ['participations', createParticipationRepo],
  ['timing_rules', createTimingRuleRepo],
  ['sources', createSourceRepo],
  ['places', createPlaceRepo],
] as const;

describe.each(repos)('%s: getMany', (table, create) => {
  it('reads the identity rows with these ids a chunk at a time', async () => {
    const ids = Array.from({ length: 320 }, (_, n) => `i${String(n)}`);
    const { db, queries } = createMockClient(
      respond([{ id: 'i1' }]),
      respond([{ id: 'i151' }]),
      respond([]),
    );
    expect(await create(db).getMany(ids)).toEqual([{ id: 'i1' }, { id: 'i151' }]);
    expect(queries.map((query) => [query.table, query.calls])).toEqual(
      [0, 150, 300].map((from) => [
        table,
        [
          { method: 'select', args: [] },
          { method: 'in', args: ['id', ids.slice(from, from + 150)] },
        ],
      ]),
    );
  });

  it('sends no request for no ids', async () => {
    const { db, queries } = createMockClient();
    expect(await create(db).getMany([])).toEqual([]);
    expect(queries).toEqual([]);
  });
});

describe.each(slugged)('%s: getManyBySlug', (table, create) => {
  it('reads the identity rows with these slugs a chunk at a time', async () => {
    const slugs = Array.from({ length: 160 }, (_, n) => `s${String(n)}`);
    const { db, queries } = createMockClient(
      respond([{ slug: 's1' }]),
      respond([{ slug: 's151' }]),
    );
    expect(await create(db).getManyBySlug(slugs)).toEqual([{ slug: 's1' }, { slug: 's151' }]);
    expect(queries.map((query) => [query.table, query.calls])).toEqual(
      [0, 150].map((from) => [
        table,
        [
          { method: 'select', args: [] },
          { method: 'in', args: ['slug', slugs.slice(from, from + 150)] },
        ],
      ]),
    );
  });

  it('sends no request for no slugs', async () => {
    const { db, queries } = createMockClient();
    expect(await create(db).getManyBySlug([])).toEqual([]);
    expect(queries).toEqual([]);
  });
});
