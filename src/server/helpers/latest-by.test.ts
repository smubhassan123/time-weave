import { describe, expect, it } from 'vitest';

import { latestBy } from './latest-by';

describe('latestBy', () => {
  it('keeps the highest revision per key, in first-seen order', () => {
    const items = [
      { id: 'b', revision: 1 },
      { id: 'a', revision: 3 },
      { id: 'b', revision: 2 },
      { id: 'a', revision: 1 },
      { id: 'c', revision: 1 },
    ];
    expect(latestBy(items, (item) => item.id)).toEqual([
      { id: 'b', revision: 2 },
      { id: 'a', revision: 3 },
      { id: 'c', revision: 1 },
    ]);
  });

  it('returns nothing for nothing', () => {
    expect(latestBy([], () => 'x')).toEqual([]);
  });
});
