import { describe, expect, it } from 'vitest';

import { BRACKET_MIN_PX, isWide, layoutWeave } from './layout';
import type { PlacedMark } from './layout';
import { between, comparison, day, event, exact, id } from './testing/builders';

const A = 1;
const B = 2;
/** About 0.18 pixels to a day: a window of 2000 days is a bit over 350 pixels tall. */
const ZOOM = 60;

const lifespan = { born: between(-50, -49), died: between(2900, 2901) };

const markOf = (marks: readonly PlacedMark[], n: number) =>
  marks.find((mark) => mark.eventId === id(n));

describe('a wide window', () => {
  it('is wider than a fixed height, a third of a laptop-high view', () => {
    expect(BRACKET_MIN_PX).toBe(260);
    expect(isWide({ y0: 100, y1: 100 + BRACKET_MIN_PX })).toBe(false);
    expect(isWide({ y0: 100, y1: 100 + BRACKET_MIN_PX + 1 })).toBe(true);
  });

  it('is marked on the placed mark by its height at the zoom, whatever its shape', () => {
    const world = comparison({
      lives: [{ n: A, ...lifespan }],
      events: [
        event({ n: 10, title: 'Narrow', start: between(300, 310) }),
        event({ n: 11, title: 'Decade-wide', start: between(500, 2500) }),
        event({ n: 12, title: 'Open', start: between(100, null) }),
        event({
          n: 13,
          title: 'Wide span',
          kind: 'duration',
          displayClass: 'tenure',
          start: between(200, 300),
          end: between(2400, 2500),
        }),
        event({ n: 14, title: 'Known day', start: exact(400) }),
      ],
      parts: [10, 11, 12, 13, 14].map((n) => [A, n] as const),
    });
    const { marks } = layoutWeave(world, new Set(), { zoom: ZOOM });
    const height = (n: number) => {
      const mark = markOf(marks, n);
      return (mark?.y1 ?? 0) - (mark?.y0 ?? 0);
    };
    expect(height(11)).toBeGreaterThan(BRACKET_MIN_PX);
    expect(height(10)).toBeLessThan(BRACKET_MIN_PX);
    expect(marks.filter(({ wide }) => wide).map(({ title }) => title)).toEqual([
      'Decade-wide',
      'Open',
      'Wide span',
    ]);
    // The shape is the event's own: only how it is drawn changes.
    expect(markOf(marks, 11)?.mark.shape).toBe('between');
    expect(markOf(marks, 13)?.mark.shape).toBe('uncertain-span');
  });

  it('stands beside the thread, with its title at its start, and is not gathered into a period', () => {
    const world = comparison({
      lives: [{ n: A, ...lifespan }],
      events: [
        event({ n: 10, title: 'Decade-wide', start: between(500, 2500) }),
        event({ n: 11, title: 'Known day', start: exact(400) }),
      ],
      parts: [
        [A, 10],
        [A, 11],
      ],
    });
    const layout = layoutWeave(world, new Set(), { zoom: ZOOM });
    const wide = markOf(layout.marks, 10);
    const bead = markOf(layout.marks, 11);
    expect(wide?.x).toBeGreaterThan(layout.lanes[0]?.home ?? Infinity);
    expect(bead?.x).toBe(layout.lanes[0]?.home);
    const label = layout.labels.find((each) => each.eventId === id(10));
    expect(label?.y).toBe(wide?.y0);
    expect(label?.x).toBe(wide?.x);
    expect(layout.groups).toEqual([]);
  });

  it('is a bracket in each life that shares it, with no stitch drawn across them', () => {
    const world = comparison({
      lives: [
        { n: A, ...lifespan },
        { n: B, ...lifespan },
      ],
      events: [event({ n: 10, title: 'Decade-wide', start: between(500, 2500) })],
      parts: [
        [A, 10],
        [B, 10],
      ],
    });
    const layout = layoutWeave(world, new Set(), { zoom: ZOOM });
    expect(layout.marks.filter((mark) => mark.eventId === id(10) && mark.wide)).toHaveLength(2);
    expect(layout.stitches).toEqual([]);
    // The threads are not drawn together at it either: each stays at home.
    const [one, two] = layout.marks;
    expect(Math.abs((one?.x ?? 0) - (two?.x ?? 0))).toBeGreaterThan(50);
  });

  it('puts brackets that overlap in time in different columns', () => {
    const world = comparison({
      lives: [{ n: A, ...lifespan }],
      events: [
        event({ n: 10, title: 'First', start: between(500, 2500) }),
        event({ n: 11, title: 'Second', start: between(600, 2600) }),
        event({ n: 12, title: 'Later', start: between(2700, 2800) }),
      ],
      parts: [10, 11, 12].map((n) => [A, n] as const),
    });
    const { marks } = layoutWeave(world, new Set(), { zoom: ZOOM });
    expect(markOf(marks, 10)?.x).not.toBe(markOf(marks, 11)?.x);
  });
});

describe('a life with no birth or death', () => {
  const unknown = { born: between(null, null), died: between(null, null) };
  const world = comparison({
    lives: [
      { n: A, ...unknown },
      { n: B, ...lifespan },
    ],
    events: [
      event({ n: 10, title: 'Early', start: between(100, 110) }),
      event({ n: 11, title: 'Middle', start: exact(300) }),
      event({ n: 12, title: 'Late', start: between(500, 520) }),
      event({ n: 13, title: 'After', start: between(900, null) }),
      event({ n: 14, title: 'Other life', start: exact(5) }),
    ],
    parts: [
      [A, 10],
      [A, 11],
      [A, 12],
      [A, 13],
      [B, 14],
    ],
  });

  it('has a thread from its first event’s earliest date to its last event’s latest, frayed at both ends', () => {
    const layout = layoutWeave(world, new Set(), { zoom: 90 });
    const [lane] = layout.lanes;
    expect(lane?.fromEvents).toBe(true);
    expect(lane?.thread?.y0).toBe(layout.scale.toPx(day(100)));
    expect(lane?.thread?.y1).toBe(layout.scale.toPx(day(520)));
    expect(lane?.thread?.mark).toMatchObject({ shape: 'life', frayedStart: true, frayedEnd: true });
    // Nothing in it is certain: the whole thread is hatched, with no solid core.
    expect(lane?.thread?.core).toBeNull();
    expect(lane?.thread?.hatches).toHaveLength(1);
    expect(lane?.thread?.openTop).toBe(false);
    expect(lane?.thread?.openBottom).toBe(false);
  });

  it('keeps the thread of a life whose dates are known as they are', () => {
    const layout = layoutWeave(world, new Set(), { zoom: 90 });
    expect(layout.lanes[1]?.fromEvents).toBe(false);
    expect(layout.lanes[1]?.thread?.y0).toBe(layout.scale.toPx(day(-50)));
  });

  it('has no such thread in one stream, nor when its events do not bound both sides', () => {
    expect(layoutWeave(world, new Set(), { zoom: 90, mode: 'merged' }).lanes[0]?.thread).toBeNull();
    const oneSided = comparison({
      lives: [{ n: A, ...unknown }],
      events: [event({ n: 10, start: between(100, null) })],
      parts: [[A, 10]],
    });
    const lane = layoutWeave(oneSided, new Set(), { zoom: 90 }).lanes[0];
    expect(lane?.thread).toBeNull();
    expect(lane?.fromEvents).toBe(false);
  });
});

describe('the names of periods', () => {
  /** Five bands that overlap one another, each with a name about 90 pixels long. */
  const period = (n: number, from: number, to: number) =>
    event({
      n,
      title: `Period ${String(n)}`,
      kind: 'duration',
      displayClass: 'period',
      start: exact(from),
      end: exact(to),
    });
  const world = comparison({
    lives: [{ n: A, ...lifespan }],
    periods: [
      period(20, 0, 2800),
      period(21, 100, 2700),
      period(22, 200, 2600),
      period(23, 300, 2500),
      period(24, 400, 2400),
    ],
  });

  /** Every drawn name's stretch down the edge, by column. */
  const drawnNames = (zoom: number) =>
    layoutWeave(world, new Set(), { zoom }).washes.flatMap(({ name }) =>
      name === null ? [] : [name],
    );

  const overlapping = (zoom: number) => {
    const names = drawnNames(zoom);
    return names.flatMap((a, at) =>
      names.slice(at + 1).filter((b) => a.column === b.column && a.y0 < b.y1 && b.y0 < a.y1),
    );
  };

  it('never overlap, however close the bands begin', () => {
    for (const zoom of [20, 50, 60, 75, 90]) {
      expect(overlapping(zoom)).toEqual([]);
    }
  });

  it('are staggered in columns, and one that fits in none is left out while its wash stays', () => {
    const tight = layoutWeave(world, new Set(), { zoom: 60 });
    expect(tight.washes).toHaveLength(5);
    const columns = tight.washes.flatMap(({ name }) => (name === null ? [] : [name.column]));
    expect(Math.max(...columns)).toBeLessThanOrEqual(2);
    expect(columns.length).toBeGreaterThan(1);
    expect(columns.length).toBeLessThan(5);
  });

  it('are all drawn once the zoom has given them room', () => {
    expect(drawnNames(120)).toHaveLength(5);
  });
});
