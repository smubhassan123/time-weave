import { describe, expect, it } from 'vitest';

import { rankSharedMost } from './shared-most';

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
