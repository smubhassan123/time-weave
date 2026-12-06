import { describe, expect, it } from 'vitest';

import { clearOf, crowdBox, findCrowd } from './crowd';
import { labelBox, layoutWeave } from './layout';
import type { PlacedMark } from './layout';
import { between, comparison, event, exact } from './testing/builders';

/** Marks of events on the given days, all taken part in by one life, at a zoom level. */
function marksOn(days: readonly number[], zoom: number): readonly PlacedMark[] {
  const world = comparison({
    lives: [{ n: 1, born: between(-50, -49), died: between(900, 901) }],
    events: days.map((offset, index) => event({ n: 10 + index, start: exact(offset) })),
    parts: days.map((_, index) => [1, 10 + index]),
  });
  return layoutWeave(world, new Set(), { zoom }).marks;
}

const everything = { top: 0, bottom: 1_000_000 };

describe('a crowd of events', () => {
  it('is three or more events with two closer than 24 pixels, in the stretch on screen', () => {
    const marks = marksOn([100, 101, 102, 300], 40);
    const crowd = findCrowd(marks, 40, everything);
    expect(crowd?.count).toBe(4);
    expect(findCrowd(marks, 40, { top: 0, bottom: 1 })).toBeNull();
  });

  it('is not a crowd when the events are far apart, or only two', () => {
    expect(findCrowd(marksOn([100, 400, 700], 60), 60, everything)).toBeNull();
    expect(findCrowd(marksOn([100, 101], 40), 40, everything)).toBeNull();
  });

  it('asks for a zoom at which the closest pair is spread apart, at least ten levels in', () => {
    const marks = marksOn([100, 101, 102], 30);
    const crowd = findCrowd(marks, 30, everything);
    expect(crowd?.zoom).toBeGreaterThanOrEqual(40);
    const spread = findCrowd(
      marksOn([100, 101, 102], crowd?.zoom ?? 0),
      crowd?.zoom ?? 0,
      everything,
    );
    expect(spread).toBeNull();
  });

  it('is never offered at the closest zoom, and events at one moment do not make one', () => {
    expect(findCrowd(marksOn([100, 101, 102], 100), 100, everything)).toBeNull();
    const same = marksOn([100, 100, 100, 100], 40);
    expect(new Set(same.map((mark) => mark.y0)).size).toBe(1);
    expect(findCrowd(same, 40, everything)).toBeNull();
  });
});

describe('a crowd and wide windows', () => {
  it('leaves wide windows out of the count', () => {
    const world = comparison({
      lives: [{ n: 1, born: between(-50, -49), died: between(2900, 2901) }],
      events: [
        event({ n: 10, start: exact(100) }),
        event({ n: 11, start: exact(101) }),
        event({ n: 12, start: exact(102) }),
        event({ n: 13, start: between(90, 2000) }),
        event({ n: 14, start: between(95, 2100) }),
      ],
      parts: [10, 11, 12, 13, 14].map((n) => [1, n] as const),
    });
    const { marks } = layoutWeave(world, new Set(), { zoom: 60 });
    expect(marks.filter(({ wide }) => wide)).toHaveLength(2);
    expect(findCrowd(marks, 60, everything)?.count).toBe(3);
  });
});

describe('what the pill covers', () => {
  const items = [
    { name: 'above', y0: 0, y1: 100 },
    { name: 'across', y0: 150, y1: 200 },
    { name: 'inside', y0: 1100, y1: 1124 },
    { name: 'below', y0: 1500, y1: 1530 },
  ];
  const range = (item: { y0: number; y1: number }) => item;

  it('is a stretch of the canvas that moves with the scroll', () => {
    const near = crowdBox({ top: 0 });
    const scrolled = crowdBox({ top: 1000 });
    expect(scrolled.y0 - near.y0).toBe(1000);
    expect(scrolled.y1 - near.y1).toBe(1000);
  });

  it('takes out whatever lies under it, and keeps what only touches it or is clear', () => {
    const box = crowdBox({ top: 1000 });
    expect(clearOf(items, range, box).map(({ name }) => name)).toEqual([
      'above',
      'across',
      'below',
    ]);
    expect(clearOf(items, range, { y0: 100, y1: 150 })).toEqual(items.slice(0, 4));
    expect(clearOf(items, range, null)).toEqual(items);
  });

  it('leaves no label of a layout under it', () => {
    const world = comparison({
      lives: [{ n: 1, born: between(-50, -49), died: between(900, 901) }],
      events: Array.from({ length: 12 }, (_, at) => event({ n: 10 + at, start: exact(at * 70) })),
      parts: Array.from({ length: 12 }, (_, at) => [1, 10 + at] as const),
    });
    const { labels } = layoutWeave(world, new Set(), { zoom: 90 });
    const box = crowdBox({ top: 300 });
    const kept = clearOf(labels, labelBox, box);
    expect(kept.length).toBeLessThan(labels.length);
    for (const label of kept) {
      const { y0, y1 } = labelBox(label);
      expect(y1 <= box.y0 || y0 >= box.y1).toBe(true);
    }
  });
});
