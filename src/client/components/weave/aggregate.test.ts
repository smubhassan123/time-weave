import { describe, expect, it } from 'vitest';

import { GROUP_MIN, groupDense } from './aggregate';
import type { Boundary, Candidate } from './aggregate';

const ROW = 24;
/** Four buckets of 100 pixels each, on the ticks of days 0, 100, 200, 300 and 400. */
const boundaries: Boundary[] = [0, 1, 2, 3, 4].map((n) => ({
  y: n * 100,
  value: String(n * 100 * 86_400),
  label: `Tick ${String(n)}`,
}));

const candidate = (n: number, y0: number, y1 = y0, extra: Partial<Candidate> = {}): Candidate => ({
  eventId: `event-${String(n)}`,
  lane: 0,
  y0,
  y1,
  kept: false,
  ...extra,
});

/** `count` events spread through the bucket that starts at `from`. */
const crowd = (count: number, from: number, first = 0): Candidate[] =>
  Array.from({ length: count }, (_, index) => candidate(first + index, from + 10 + index * 5));

describe('gathering a crowded bucket', () => {
  it('counts the events of a bucket and leaves them out, when a row for each would not fit', () => {
    const { groups, grouped } = groupDense(crowd(6, 0), boundaries, 40, ROW);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      lane: 0,
      y0: 0,
      y1: 100,
      count: 6,
      from: 'Tick 0',
      to: 'Tick 1',
    });
    expect(grouped.size).toBe(6);
  });

  it('leaves alone a bucket with fewer than the least, or with room for a row of each', () => {
    expect(groupDense(crowd(GROUP_MIN - 1, 0), boundaries, 40, ROW).groups).toEqual([]);
    // Five events need 120 pixels of rows, and the bucket has 100; with rows of 20 they fit.
    expect(groupDense(crowd(GROUP_MIN, 0), boundaries, 40, 20).groups).toEqual([]);
  });

  it('counts an event that could fall in two buckets in both, and leaves it out only if both are gathered', () => {
    const across = candidate(100, 95, 105);
    const both = groupDense([...crowd(5, 0, 0), ...crowd(5, 100, 10), across], boundaries, 40, ROW);
    expect(both.groups.map((group) => group.count)).toEqual([6, 6]);
    expect(both.grouped.has('event-100')).toBe(true);

    const one = groupDense([...crowd(5, 0, 0), across], boundaries, 40, ROW);
    expect(one.groups.map((group) => group.count)).toEqual([6]);
    expect(one.grouped.has('event-100')).toBe(false);
    expect(one.grouped.size).toBe(5);
  });

  it('keeps counting the events of a lane apart from the other lanes', () => {
    const lanes = crowd(5, 0).map((each, index) => ({ ...each, lane: index % 2 }));
    expect(groupDense(lanes, boundaries, 40, ROW).groups).toEqual([]);
  });

  it('never leaves out the kept event, though it is counted', () => {
    const events = crowd(6, 0).map((each, index) => (index === 2 ? { ...each, kept: true } : each));
    const { groups, grouped } = groupDense(events, boundaries, 40, ROW);
    expect(groups[0]?.count).toBe(6);
    expect(grouped.has('event-2')).toBe(false);
    expect(grouped.size).toBe(5);
  });

  it('draws as bands the events that could fall in more than two buckets, or outside the ticks', () => {
    const wide = candidate(200, 20, 320);
    const outside = candidate(201, -30, -20);
    const { groups, grouped } = groupDense([...crowd(5, 0), wide, outside], boundaries, 40, ROW);
    expect(groups[0]?.count).toBe(5);
    expect(grouped.has('event-200')).toBe(false);
    expect(grouped.has('event-201')).toBe(false);
  });

  it('is never closer than the zoom the weave is at, and gathers nothing at the closest zoom', () => {
    const { groups } = groupDense(crowd(6, 0), boundaries, 40, ROW);
    expect(groups[0]?.zoom).toBeGreaterThan(40);
    expect(groupDense(crowd(6, 0), boundaries, 100, ROW)).toEqual({
      groups: [],
      grouped: new Set(),
    });
  });
});
