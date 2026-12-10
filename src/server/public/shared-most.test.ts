import { describe, expect, it } from 'vitest';

import { rankSharedMost, rankSharedPairs } from './shared-most';

const rows = (pairs: readonly (readonly [string, string])[]) =>
  pairs.map(([entity_id, event_id]) => ({ entity_id, event_id }));
const names: Record<string, string> = { me: 'Me', a: 'Abu Bakr', b: 'ʿAlī', c: 'Umar', d: 'Zayd' };
const nameOf = (id: string) => names[id] ?? id;

describe('the lives that shared the most', () => {
  it('counts the distinct events both took part in, most first', () => {
    const ranked = rankSharedMost(
      rows([
        ['me', 'e1'],
        ['me', 'e2'],
        ['me', 'e3'],
        ['a', 'e1'],
        ['b', 'e1'],
        ['b', 'e2'],
        ['b', 'e3'],
        ['c', 'e9'],
      ]),
      'me',
      nameOf,
    );
    expect(ranked).toEqual([
      { entityId: 'b', shared: 3 },
      { entityId: 'a', shared: 1 },
    ]);
  });

  it('counts an event once however many parts a life had in it, and never counts the life itself', () => {
    const ranked = rankSharedMost(
      rows([
        ['me', 'e1'],
        ['me', 'e1'],
        ['a', 'e1'],
        ['a', 'e1'],
      ]),
      'me',
      nameOf,
    );
    expect(ranked).toEqual([{ entityId: 'a', shared: 1 }]);
  });

  it('breaks a tie by name, then by id', () => {
    const ranked = rankSharedMost(
      rows([
        ['me', 'e1'],
        ['d', 'e1'],
        ['c', 'e1'],
        ['a', 'e1'],
        ['x2', 'e1'],
        ['x1', 'e1'],
      ]),
      'me',
      nameOf,
    );
    expect(ranked.map((entry) => entry.entityId)).toEqual(['a', 'c', 'd', 'x1', 'x2']);
  });

  it('is empty for a life that shares nothing, and for a life with no events', () => {
    expect(
      rankSharedMost(
        rows([
          ['me', 'e1'],
          ['a', 'e2'],
        ]),
        'me',
        nameOf,
      ),
    ).toEqual([]);
    expect(rankSharedMost(rows([['a', 'e2']]), 'me', nameOf)).toEqual([]);
    expect(rankSharedMost([], 'me', nameOf)).toEqual([]);
  });

  it('is the same whatever order the rows come in', () => {
    const list = rows([
      ['me', 'e1'],
      ['me', 'e2'],
      ['a', 'e1'],
      ['b', 'e1'],
      ['b', 'e2'],
      ['c', 'e2'],
    ]);
    expect(rankSharedMost([...list].reverse(), 'me', nameOf)).toEqual(
      rankSharedMost(list, 'me', nameOf),
    );
  });
});

describe('the pairs of lives that share the most', () => {
  const pairs = (input: readonly (readonly [string, string])[], minShared = 1, limit = 10) =>
    rankSharedPairs(rows(input), nameOf, { minShared, limit });

  it('counts the distinct events each pair took part in, most first', () => {
    expect(
      pairs([
        ['a', 'e1'],
        ['b', 'e1'],
        ['c', 'e1'],
        ['a', 'e2'],
        ['b', 'e2'],
        ['a', 'e3'],
        ['b', 'e3'],
      ]),
    ).toEqual([
      { first: 'a', second: 'b', shared: 3 },
      { first: 'a', second: 'c', shared: 1 },
      { first: 'c', second: 'b', shared: 1 },
    ]);
  });

  it('counts an event once for a life that had two parts in it', () => {
    expect(
      pairs([
        ['a', 'e1'],
        ['a', 'e1'],
        ['b', 'e1'],
        ['b', 'e1'],
      ]),
    ).toEqual([{ first: 'a', second: 'b', shared: 1 }]);
  });

  it('leaves out a pair with fewer events than the minimum', () => {
    const input = [
      ['a', 'e1'],
      ['b', 'e1'],
      ['a', 'e2'],
      ['b', 'e2'],
      ['a', 'e3'],
      ['b', 'e3'],
      ['c', 'e1'],
      ['c', 'e2'],
    ] as const;
    expect(pairs(input, 3)).toEqual([{ first: 'a', second: 'b', shared: 3 }]);
    expect(pairs(input, 4)).toEqual([]);
  });

  it('breaks a tie by the names of the pair, then by id, whatever order the rows come in', () => {
    const input = [
      ['d', 'e1'],
      ['c', 'e1'],
      ['x2', 'e2'],
      ['x1', 'e2'],
      ['a', 'e3'],
      ['b', 'e3'],
    ] as const;
    const expected = [
      { first: 'a', second: 'b', shared: 1 },
      { first: 'c', second: 'd', shared: 1 },
      { first: 'x1', second: 'x2', shared: 1 },
    ];
    expect(pairs(input)).toEqual(expected);
    expect(pairs([...input].reverse())).toEqual(expected);
  });

  it('keeps only the first few pairs', () => {
    const input = [
      ['a', 'e1'],
      ['b', 'e1'],
      ['c', 'e1'],
    ] as const;
    expect(pairs(input, 1, 2)).toHaveLength(2);
    expect(pairs([], 1)).toEqual([]);
  });

  describe('of some kinds of life only', () => {
    // `g` is a tribe that was in every event, so without the kinds it pairs with everyone.
    const kinds: Record<string, string> = { a: 'person', b: 'person', c: 'person', g: 'group' };
    const input = [
      ['a', 'e1'],
      ['b', 'e1'],
      ['g', 'e1'],
      ['a', 'e2'],
      ['b', 'e2'],
      ['g', 'e2'],
      ['c', 'e2'],
      ['a', 'e3'],
      ['g', 'e3'],
    ] as const;
    const people = { only: ['person'], typeOf: (id: string) => kinds[id] };

    it('leaves a group out of every pair', () => {
      const ranked = rankSharedPairs(rows(input), nameOf, {
        minShared: 1,
        limit: 10,
        types: people,
      });
      expect(ranked.flatMap((pair) => [pair.first, pair.second])).not.toContain('g');
      expect(ranked).toEqual([
        { first: 'a', second: 'b', shared: 2 },
        { first: 'a', second: 'c', shared: 1 },
        { first: 'c', second: 'b', shared: 1 },
      ]);
    });

    it('is the ranking of every life when no kind is asked for', () => {
      const all = rankSharedPairs(rows(input), nameOf, { minShared: 1, limit: 10 });
      expect(all.some((pair) => pair.first === 'g' || pair.second === 'g')).toBe(true);
      expect(all[0]).toEqual({ first: 'a', second: 'g', shared: 3 });
      expect(all).toHaveLength(6);
    });

    it('leaves out a life whose kind is not known', () => {
      const unknown = { only: ['person'], typeOf: () => undefined };
      expect(
        rankSharedPairs(rows(input), nameOf, { minShared: 1, limit: 10, types: unknown }),
      ).toEqual([]);
    });
  });
});
