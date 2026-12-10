import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { crossings, orderColumns } from './column-order';

describe('crossings', () => {
  it('counts a life between a thread and the knot it bends to, once for each thread', () => {
    // Lives 0 and 2 meet in column 0; life 1 stands between them.
    expect(crossings([0, 1, 2], [[0, 2]])).toBe(1);
    expect(
      crossings(
        [0, 1, 2],
        [
          [0, 2],
          [0, 2],
        ],
      ),
    ).toBe(2);
    // The knot is in the first column of its lives, so it is the same either way round.
    expect(crossings([2, 1, 0], [[0, 2]])).toBe(1);
  });

  it('does not count a life that is in the event, or an event of one life', () => {
    expect(crossings([0, 1, 2], [[0, 1, 2]])).toBe(0);
    expect(crossings([0, 1, 2], [[0, 1], [1, 2], [2]])).toBe(0);
  });
});

describe('ordering the columns', () => {
  it('puts the busiest life first, a tie to the lower number', () => {
    expect(orderColumns([0, 1, 2], [[1], [1], [1], [0], [2]])).toEqual([1, 0, 2]);
    expect(orderColumns([0, 1, 2], [])).toEqual([0, 1, 2]);
  });

  it('swaps neighbours while that removes crossings, three lives with alternating pairs', () => {
    // Life 1 is in every pair, so it starts first; life 0 then stands between it and life 2.
    const events = [
      [0, 1],
      [1, 2],
      [0, 1],
      [1, 2],
    ];
    expect(crossings([1, 0, 2], events)).toBe(2);
    const order = orderColumns([0, 1, 2], events);
    expect(order).toEqual([0, 1, 2]);
    expect(crossings(order, events)).toBe(0);
  });

  it('is a permutation of the lives, never worse than busiest first, and the same every time', () => {
    const life = fc.integer({ min: 0, max: 4 });
    const event = fc.uniqueArray(life, { minLength: 1, maxLength: 5 });
    fc.assert(
      fc.property(fc.array(event, { maxLength: 12 }), (events) => {
        const lives = [0, 1, 2, 3, 4];
        const order = orderColumns(lives, events);
        expect([...order].sort()).toEqual(lives);
        expect(orderColumns(lives, events)).toEqual(order);
        const busy = (n: number) => events.filter((each) => each.includes(n)).length;
        const first = [...lives].sort((a, b) => busy(b) - busy(a) || a - b);
        expect(crossings(order, events)).toBeLessThanOrEqual(crossings(first, events));
      }),
    );
  });
});
