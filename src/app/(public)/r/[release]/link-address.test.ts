import { describe, expect, it } from 'vitest';

import { addressOf, entityRefs } from './link-address';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('addressOf', () => {
  it('writes the path and the query, and repeats a repeated parameter', () => {
    expect(
      addressOf({ pathname: '/r/7/weave', query: { a: ['1', '2'], b: undefined, c: 'x' } }),
    ).toBe('/r/7/weave?a=1&a=2&c=x');
    expect(addressOf({ pathname: '/r/7/weave', query: {} })).toBe('/r/7/weave');
  });
});

describe('the lives of a query', () => {
  it('are the ids and slugs of `entities`, no more than a weave may hold', () => {
    expect(entityRefs({ entities: `${A},ali` })).toEqual([
      { type: 'entity', ref: A },
      { type: 'entity', ref: 'ali' },
    ]);
    expect(
      entityRefs({ entities: Array.from({ length: 40 }, (_, n) => `l${String(n)}`).join(',') }),
    ).toHaveLength(20);
  });

  it('are none for a query that has none, or has it twice', () => {
    expect(entityRefs({})).toEqual([]);
    expect(entityRefs({ entities: [A, B] })).toEqual([]);
  });
});
