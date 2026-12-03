import { describe, expect, it } from 'vitest';

import { findCrowd } from './crowd';
import { layoutWeave } from './layout';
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
