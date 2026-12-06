import { describe, expect, it } from 'vitest';

import { createEntityRepo } from './entities';
import { createEventRepo } from './events';
import { createFeaturedComparisonRepo } from './featured-comparisons';
import { createPassageRepo } from './passages';
import { createReadingPathRepo } from './reading-paths';
import { createMockClient, respond } from './testing/mock-client';

const repos = [
  ['entities', createEntityRepo],
  ['events', createEventRepo],
  ['passages', createPassageRepo],
  ['reading_paths', createReadingPathRepo],
  ['featured_comparisons', createFeaturedComparisonRepo],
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
