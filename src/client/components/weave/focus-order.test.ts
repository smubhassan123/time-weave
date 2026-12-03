import { describe, expect, it } from 'vitest';

import { focusOrder, neighbourMark } from './focus-order';
import { layoutWeave } from './layout';
import type { PlacedMark } from './layout';
import { between, comparison, event, exact, id } from './testing/builders';

const world = comparison({
  lives: [
    { n: 1, born: between(-50, -49), died: between(440, 470) },
    { n: 2, born: between(-40, -39), died: between(460, 461) },
  ],
  events: [
    event({ n: 30, title: 'Late', start: exact(300) }),
    event({ n: 10, title: 'Early', start: exact(100) }),
    event({ n: 20, title: 'Shared', start: exact(200) }),
    event({ n: 21, title: 'Same day, other life', start: exact(200) }),
  ],
  parts: [
    [2, 30],
    [1, 10],
    [2, 20],
    [1, 20],
    [2, 21],
  ],
});

const marks: readonly PlacedMark[] = layoutWeave(world, new Set()).marks;
const titles = (list: readonly PlacedMark[]) =>
  list.map((mark) => `${mark.title}/${String(mark.laneIndex)}`);

describe('focus order', () => {
  it('walks the weave down in time, then across the lives, whatever order the marks were drawn in', () => {
    expect(titles(focusOrder(marks))).toEqual([
      'Early/0',
      'Shared/0',
      'Shared/1',
      'Same day, other life/1',
      'Late/1',
    ]);
    expect(titles(focusOrder([...marks].reverse()))).toEqual(titles(focusOrder(marks)));
  });

  it('breaks a tie on the same place by life, then by event', () => {
    const same = focusOrder(
      marks.filter((mark) => mark.eventId === id(20) || mark.eventId === id(21)),
    );
    expect(same.map((mark) => mark.eventId)).toEqual([id(20), id(20), id(21)]);
  });

  it('steps from one event to the next, once for an event of several lives, and stops at the ends', () => {
    const order = focusOrder(marks);
    expect(neighbourMark(order, id(10), 1)?.eventId).toBe(id(20));
    expect(neighbourMark(order, id(20), 1)?.eventId).toBe(id(21));
    expect(neighbourMark(order, id(20), -1)?.eventId).toBe(id(10));
    expect(neighbourMark(order, id(10), -1)).toBeNull();
    expect(neighbourMark(order, id(30), 1)).toBeNull();
    expect(neighbourMark(order, id(99), 1)).toBeNull();
  });
});
