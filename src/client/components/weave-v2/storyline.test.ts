import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { ComparisonResponse, NumrangeBounds } from '@/shared/model';

import { listOfWeave } from '../weave/list-rows';
import { between, comparison, event, id } from '../weave/testing/builders';

import { ASSUMED_ROW_HEIGHT, PHONE_COLUMNS, layoutStoryline } from './storyline';
import type { Storyline, StorylineOptions, StorylineRow } from './storyline';
import { KEY_EVENTS, releaseOne } from './testing/release-one';

const YEAR = 31_556_952;
/** Exactly this many years from the origin of the axis: a bound for a distance, not a date. */
const years = (count: number): NumrangeBounds => ({
  lower: String(Math.round(count * YEAR)),
  lowerInclusive: true,
  upper: String(Math.round(count * YEAR)),
  upperInclusive: true,
});
/** A window of whole years. */
const window = (from: number, to: number): NumrangeBounds => ({
  lower: String(from * YEAR),
  lowerInclusive: true,
  upper: String(to * YEAR),
  upperInclusive: false,
});

const web = { phone: false, width: 1280, sharedOnly: false } satisfies StorylineOptions;
const phone = { phone: true, width: 375, sharedOnly: false } satisfies StorylineOptions;

const weaveOf = (response: ComparisonResponse) => ({
  comparison: response,
  lives: response.lanes.map((lane) => ({ id: lane.entityId, isOngoing: false })),
});
const layout = (response: ComparisonResponse, options: StorylineOptions = web): Storyline =>
  layoutStoryline(weaveOf(response), options);

/** One long life, and one event at each of the years. */
const oneLife = (at: readonly number[]) =>
  comparison({
    lives: [{ n: 1, born: years(-10), died: years(500) }],
    events: at.map((year, index) => event({ n: 100 + index, start: years(year) })),
    parts: at.map((_, index) => [1, 100 + index] as const),
  });

const rowOf = (storyline: Storyline, n: number): StorylineRow => {
  const found = [...storyline.rows, ...storyline.maybe].find((row) => row.eventId === id(n));
  if (found === undefined) {
    throw new Error(`event ${String(n)} is not a row`);
  }
  return found;
};

describe('row spacing', () => {
  const rows = layout(oneLife([0, 1, 7, 27, 27.4]));
  const steps = rows.rows.slice(1).map((row, at) => row.y - (rows.rows[at]?.y ?? 0));

  it('is a unit plus 0.3 of a unit a year, up to six years: 46px on the web', () => {
    expect(rows.rows[0]?.y).toBe(40);
    expect(steps[0]).toBeCloseTo(46 * 1.3, 6);
  });

  it('is the same step for a gap of 6 years and of 20', () => {
    expect(steps[1]).toBeCloseTo(46 * 2.8, 6);
    expect(steps[2]).toBeCloseTo(46 * 2.8, 6);
    expect(steps[3]).toBeCloseTo(46 * 1.12, 6);
  });

  it('is 40px a unit on a phone', () => {
    const small = layout(oneLife([0, 1, 7]), phone);
    expect((small.rows[1]?.y ?? 0) - (small.rows[0]?.y ?? 0)).toBeCloseTo(40 * 1.3, 6);
  });

  it('labels a gap in whole years, halfway between the rows, exactly when it is 2 years or more', () => {
    expect(rows.gaps).toEqual([
      { afterRow: 1, years: 6, y: ((rows.rows[1]?.y ?? 0) + (rows.rows[2]?.y ?? 0)) / 2 },
      { afterRow: 2, years: 20, y: ((rows.rows[2]?.y ?? 0) + (rows.rows[3]?.y ?? 0)) / 2 },
    ]);
    expect(layout(oneLife([0, 6.001])).gaps.map((gap) => gap.years)).toEqual([6]);
    expect(layout(oneLife([0, 5, 12])).gaps.map((gap) => gap.years)).toEqual([5, 7]);
  });

  it('labels a gap of 2, 5 and 20 years, and not one of 1.5; a labelled step is at least 2.2 units', () => {
    const labelled = (gap: number) => layout(oneLife([0, gap]));
    expect(labelled(1.5).gaps).toEqual([]);
    expect(labelled(2).gaps.map((one) => one.years)).toEqual([2]);
    expect(labelled(5).gaps.map((one) => one.years)).toEqual([5]);
    expect(labelled(20).gaps.map((one) => one.years)).toEqual([20]);
    const step = (gap: number) => {
      const [first, second] = labelled(gap).rows;
      return (second?.y ?? 0) - (first?.y ?? 0);
    };
    expect(step(1.5)).toBeCloseTo(46 * 1.45, 6);
    expect(step(2)).toBeCloseTo(46 * 2.2, 6);
    expect(step(3)).toBeCloseTo(46 * 2.2, 6);
    expect(step(4.5)).toBeCloseTo(46 * 2.35, 6);
    expect(step(5)).toBeCloseTo(46 * 2.5, 6);
    expect(step(20)).toBeCloseTo(46 * 2.8, 6);
  });

  it('is as tall as the last row and its room', () => {
    expect(rows.height).toBeGreaterThan(rows.rows.at(-1)?.y ?? Infinity);
  });
});

describe('rows sized by their text (M100)', () => {
  const heights = (...each: number[]): StorylineOptions => ({
    ...phone,
    rowHeights: new Map(each.map((height, at) => [id(100 + at), height])),
  });
  const ys = (storyline: Storyline) => storyline.rows.map((row) => row.y);
  const gap = (storyline: Storyline, at: number) =>
    (storyline.rows[at + 1]?.y ?? 0) - (storyline.rows[at]?.y ?? 0);

  it('steps by the half-heights of two same-year rows and a gap of 8px, where that is more than a unit', () => {
    const tall = layout(oneLife([5, 5, 5]), heights(52, 33, 20));
    expect(gap(tall, 0)).toBe(52 / 2 + 33 / 2 + 8);
    // Two short rows still keep the unit.
    expect(gap(tall, 1)).toBe(40);
    expect(tall.rows.map((row) => row.height)).toEqual([52, 40, 40]);
  });

  it('keeps today’s positions with no heights, and with heights that fit in a unit', () => {
    const at = [0, 0, 1, 7, 27];
    const today = layout(oneLife(at), phone);
    expect(ys(layout(oneLife(at), heights(30, 30, 30, 30, 30)))).toEqual(ys(today));
    expect(today.rows.map((row) => row.height)).toEqual(at.map(() => 40));
  });

  it('assumes a height for a row that is not measured: two lines on a phone, one on the web', () => {
    const phoneRows = layout(oneLife([5, 5]), { ...phone, rowHeights: new Map() }).rows;
    expect(phoneRows.map((row) => row.height)).toEqual([53, 53]);
    expect(gap(layout(oneLife([5, 5]), { ...phone, rowHeights: new Map() }), 0)).toBe(
      ASSUMED_ROW_HEIGHT.phone + 8,
    );
    const webRows = layout(oneLife([5, 5]), { ...web, rowHeights: new Map() });
    expect(ys(webRows)).toEqual(ys(layout(oneLife([5, 5]))));
  });

  it('applies the rule on the web only to a row taller than its step', () => {
    const long = layout(oneLife([5, 5]), { ...web, rowHeights: new Map([[id(100), 100]]) });
    expect(gap(long, 0)).toBe(100 / 2 + ASSUMED_ROW_HEIGHT.web / 2 + 8);
  });

  it('keeps a gap’s label clear of both rows, halfway between their edges', () => {
    const tall = layout(oneLife([0, 3]), heights(104, 52));
    const [first, second] = tall.rows;
    const [label] = tall.gaps;
    expect(label?.years).toBe(3);
    // The label is a line of 18px between 8px gaps below one row and above the other.
    expect(gap(tall, 0)).toBeGreaterThanOrEqual(104 / 2 + 52 / 2 + 18 + 16);
    expect((label?.y ?? 0) - 9).toBeGreaterThanOrEqual((first?.y ?? 0) + 52 + 8);
    expect((label?.y ?? 0) + 9).toBeLessThanOrEqual((second?.y ?? 0) - 26 - 8);
    expect((label?.y ?? 0) - ((first?.y ?? 0) + 52)).toBeCloseTo(
      (second?.y ?? 0) - 26 - (label?.y ?? 0),
      6,
    );
  });

  it('follows the new centres with the threads, the bands and the height of the canvas', () => {
    const response = oneLife([5, 5]);
    const tight = layout(response, phone);
    const tall = layout(response, heights(120, 120));
    expect(tall.columns[0]?.thread?.points.at(-1)?.y).toBe(tall.rows[1]?.y);
    expect(tall.rows[1]?.y).toBeGreaterThan(tight.rows[1]?.y ?? Infinity);
    expect(tall.height).toBe((tall.rows[1]?.y ?? 0) + 60 + 8);
    expect(tight.height).toBe((tight.rows[1]?.y ?? 0) + 50);
  });

  it('stacks the might-fall rows by their heights too', () => {
    const response = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [
        event({ n: 100, start: years(100) }),
        event({ n: 101, start: window(0, 100) }),
        event({ n: 102, start: window(10, 90) }),
      ],
      parts: [100, 101, 102].map((n) => [1, n] as const),
    });
    const period = { ...phone, range: window(90, 110) };
    const before = layout(response, period);
    const after = layout(response, {
      ...period,
      rowHeights: new Map([
        [id(101), 70],
        [id(102), 30],
      ]),
    });
    expect(before.maybe).toHaveLength(2);
    expect(after.maybe[1]?.y).toBeCloseTo((after.maybe[0]?.y ?? 0) + (70 + 8) / 2 + 20, 6);
    expect(after.height).toBeGreaterThan(before.height);
  });
});

describe('the same weave', () => {
  it('gives the same layout twice, whatever order it came in', () => {
    const response = releaseOne(3);
    const reversed = {
      ...response,
      events: [...response.events].reverse(),
      participations: [...response.participations].reverse(),
    };
    expect(layout(response)).toEqual(layout(response));
    expect(layout(reversed)).toEqual(layout(response));
  });

  it('puts the rows in time order, each below the last', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 80 }), { maxLength: 12 }), (at) => {
        const storyline = layout(oneLife(at));
        const ys = storyline.rows.map((row) => row.y);
        expect(storyline.rows).toHaveLength(at.length);
        expect(ys).toEqual([...ys].sort((a, b) => a - b));
        expect(new Set(ys).size).toBe(ys.length);
        // The order the events come in changes nothing but which event is which.
        expect(layout(oneLife([...at].reverse())).rows.map((row) => row.y)).toEqual(ys);
      }),
    );
  });

  it('has the rows of the list view, in its order', () => {
    const response = releaseOne(3);
    const listed = listOfWeave(
      response,
      { events: [], participations: [] },
      false,
    ).sections.flatMap((section) => section.rows);
    const storyline = layout(response);
    expect(storyline.rows.map((row) => row.eventId)).toEqual(listed.map((row) => row.eventId));
  });
});

describe('release 1', () => {
  for (const lives of [1, 3] as const) {
    for (const [name, options] of [
      ['web', web],
      ['a phone', phone],
    ] as const) {
      it(`lays out ${String(lives)} ${lives === 1 ? 'life' : 'lives'} on ${name}`, () => {
        const storyline = layout(releaseOne(lives), options);
        const unit = options.phone ? 40 : 46;
        const pitch = options.phone ? 28 : 36;
        expect(storyline.columns.map((column) => column.x)).toEqual(
          Array.from({ length: lives }, (_, at) => at * pitch),
        );
        expect(storyline.columns.every((column) => column.thread !== null)).toBe(true);
        expect(storyline.rows.length).toBeGreaterThan(10);
        storyline.rows.slice(1).forEach((row, at) => {
          const step = row.y - (storyline.rows[at]?.y ?? 0);
          expect(step).toBeGreaterThanOrEqual(unit);
          expect(step).toBeLessThanOrEqual(unit * 2.8 + 1e-9);
        });
        // A knot for each event of two or more lives, a dot for each of one.
        for (const row of storyline.rows) {
          expect(row.knot === null ? row.dots.length : row.dots.length + 1).toBe(1);
        }
        expect(storyline.rows.filter((row) => row.knot !== null)).toHaveLength(
          lives === 1 ? 0 : 10,
        );
        // With one life nothing is left for the Caliphate: the Prophet’s thread ends before it.
        expect(storyline.bands.map((band) => band.name)).toEqual([
          'Before prophethood',
          'Meccan period',
          'Medinan period',
          ...(lives === 1 ? [] : ['Caliphate']),
        ]);
      });
    }
  }

  it('marks the key events and the windows', () => {
    const storyline = layoutStoryline(weaveOf(releaseOne(3)), {
      ...web,
      keyEventIds: new Set(KEY_EVENTS),
    });
    expect(storyline.rows.filter((row) => row.key).map((row) => row.title)).toEqual([
      'The first revelation',
      'The Hijra',
      'Battle of Badr',
      'Conquest of Mecca',
      'Death of the Prophet',
      'Death of ʿUmar',
    ]);
    expect(storyline.rows.filter((row) => row.window).map((row) => row.title)).toContain(
      'Ḥilf al-Fuḍūl',
    );
  });
});

describe('columns', () => {
  /** Lives 1, 2 and 3 meet in alternating pairs: the first two, then the last two. */
  const pairs = comparison({
    lives: [1, 2, 3].map((n) => ({ n, born: years(-10), died: years(500) })),
    events: [0, 1, 2, 3].map((at) => event({ n: 100 + at, start: years(at * 3) })),
    parts: [
      [1, 100],
      [2, 100],
      [2, 101],
      [3, 101],
      [1, 102],
      [2, 102],
      [2, 103],
      [3, 103],
    ],
  });

  it('puts the busiest life first and swaps neighbours to avoid crossings', () => {
    const storyline = layout(pairs);
    // Life 2 is in every event, but with it first, life 1 would stand between it and life 3.
    expect(storyline.columns.map((column) => column.entityId)).toEqual([id(1), id(2), id(3)]);
    // Every knot is in the column of the first of its lives, and no thread crosses a life outside it.
    expect(storyline.rows.map((row) => row.knot?.x)).toEqual([0, 36, 0, 36]);
  });

  it('keeps the busiest life first when swapping would not help', () => {
    const one = comparison({
      lives: [1, 2].map((n) => ({ n, born: years(-10), died: years(500) })),
      events: [event({ n: 100, start: years(0) }), event({ n: 101, start: years(2) })],
      parts: [
        [2, 100],
        [2, 101],
        [1, 101],
      ],
    });
    expect(layout(one).columns.map((column) => column.entityId)).toEqual([id(2), id(1)]);
  });

  it('is a column for a life with a thread or an event, 36px apart on the web and 28 on a phone with 3 lives', () => {
    expect(layout(pairs).columns.map((column) => column.x)).toEqual([0, 36, 72]);
    expect(layout(pairs, phone).columns.map((column) => column.x)).toEqual([0, 28, 56]);
  });
});

describe('knots and dots', () => {
  /** Event 100 is shared by the first two lives, or by all three. */
  const shared = (lives: 2 | 3) =>
    comparison({
      lives: [1, 2, 3].map((n) => ({ n, born: years(-10), died: years(500) })),
      events: [
        event({ n: 99, start: years(-1) }),
        event({ n: 100, start: years(5) }),
        event({ n: 101, start: years(50) }),
      ],
      parts: [
        [1, 99],
        [2, 99],
        [3, 99],
        ...Array.from({ length: lives }, (_, at) => [at + 1, 100] as const),
        [3, 101],
      ],
    });

  it('is one knot for a shared event, in the first of its lives’ columns, whatever the number', () => {
    const two = layout(shared(2));
    const three = layout(shared(3));
    for (const storyline of [two, three]) {
      expect(storyline.rows.filter((row) => row.eventId === id(100))).toHaveLength(1);
      expect(rowOf(storyline, 100).dots).toEqual([]);
    }
    expect(rowOf(two, 100).knot).toEqual({ x: 0, entityIds: [id(1), id(2)] });
    expect(rowOf(three, 100).knot).toEqual({ x: 0, entityIds: [id(1), id(2), id(3)] });
    expect(rowOf(two, 100).y).toBe(rowOf(three, 100).y);
    // Nothing of the knot grows with the lives: it is a place, not a size.
    expect(Object.keys(rowOf(three, 100).knot ?? {}).sort()).toEqual(['entityIds', 'x']);
  });

  it('is passed through by each sharing thread, which leaves its column 13px before it and returns 13px after', () => {
    for (const [options, lead] of [
      [web, 13],
      [phone, 11],
    ] as const) {
      const storyline = layout(shared(3), options);
      const row = rowOf(storyline, 100);
      for (const column of storyline.columns) {
        const points = column.thread?.points ?? [];
        expect(points).toContainEqual({ x: row.knot?.x, y: row.y });
        if (column.x !== row.knot?.x) {
          expect(points).toContainEqual({ x: column.x, y: row.y - lead });
          expect(points).toContainEqual({ x: column.x, y: row.y + lead });
        }
      }
    }
  });

  it('is a dot on its life’s column for an event of one life', () => {
    const storyline = layout(shared(2));
    expect(rowOf(storyline, 101).dots).toEqual([{ entityId: id(3), x: 72 }]);
    expect(rowOf(storyline, 101).knot).toBeNull();
  });

  it('marks a dot window for a sometime-between date, and key for a key event', () => {
    const response = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [
        event({ n: 100, start: years(5) }),
        event({ n: 101, start: window(10, 12) }),
        event({ n: 102, start: window(20, 120) }),
      ],
      parts: [
        [1, 100],
        [1, 101],
        [1, 102],
      ],
    });
    const storyline = layoutStoryline(weaveOf(response), {
      ...web,
      keyEventIds: new Set([id(100)]),
    });
    expect(rowOf(storyline, 100)).toMatchObject({ key: true, window: false });
    expect(rowOf(storyline, 101)).toMatchObject({ key: false, window: true });
    expect(rowOf(storyline, 102)).toMatchObject({ key: false, window: true });
  });
});

describe('the date column', () => {
  it('has the years an event can fall in, short, and a phone reads "between" for a stretch of them', () => {
    const storyline = layout(releaseOne(3));
    // A day is its year in both calendars; a window is the years it touches.
    expect(rowOf(storyline, 101)).toMatchObject({
      years: { ah: null, ce: '570 CE' },
      between: false,
    });
    expect(rowOf(storyline, 112)).toMatchObject({
      years: { ah: '2 AH', ce: '624 CE' },
      between: false,
    });
    expect(rowOf(storyline, 102)).toMatchObject({
      years: { ah: null, ce: '588–590 CE' },
      between: true,
    });
    expect(rowOf(storyline, 108).years).toEqual({ ah: null, ce: '612–622 CE' });
    // The words are the same on a phone: only how it writes them differs.
    expect(layout(releaseOne(3), phone).rows.map((row) => row.years)).toEqual(
      storyline.rows.map((row) => row.years),
    );
  });
});

describe('the columns by the number of lives', () => {
  /** `count` lives, each with a thread and an event of its own. */
  const lives = (count: number) =>
    comparison({
      lives: Array.from({ length: count }, (_, at) => ({
        n: at + 1,
        born: years(-10),
        died: years(500),
      })),
      events: Array.from({ length: count }, (_, at) => event({ n: 100 + at, start: years(at) })),
      parts: Array.from({ length: count }, (_, at) => [at + 1, 100 + at] as const),
    });
  const pitchOf = (storyline: Storyline) => storyline.columns[1]?.x;

  it('is roomy for a few lives on a phone and tighter and thinner as more are drawn', () => {
    const table = [
      [1, 28, 3, 4.5],
      [3, 28, 3, 4.5],
      [4, 20, 2.5, 4.5],
      [6, 20, 2.5, 4.5],
      [7, 12, 2, 4.5],
      [10, 12, 2, 4.5],
      [11, 10, 1.5, 3.5],
      [20, 10, 1.5, 3.5],
    ] as const;
    for (const [count, pitch, thread, dot] of table) {
      const storyline = layout(lives(count), phone);
      expect(storyline.columns).toHaveLength(count);
      expect(storyline.columns.at(-1)?.x).toBe((count - 1) * pitch);
      expect(storyline).toMatchObject({ threadWidth: thread, dotRadius: dot });
    }
    // The tiers are in the order of the table, each tighter than the one before.
    expect(PHONE_COLUMNS.map((tier) => tier.pitch)).toEqual([28, 20, 12, 10]);
  });

  it('follows the thresholds for 2, 5 and 10 lives', () => {
    expect([2, 5, 10].map((count) => pitchOf(layout(lives(count), phone)))).toEqual([28, 20, 12]);
    expect([2, 5, 10].map((count) => layout(lives(count), phone).threadWidth)).toEqual([3, 2.5, 2]);
  });

  it('leaves the web as it was: 36px apart and 3px thick, whatever the number of lives', () => {
    for (const count of [2, 5, 10, 20]) {
      const storyline = layout(lives(count));
      expect(pitchOf(storyline)).toBe(36);
      expect(storyline).toMatchObject({ threadWidth: 3, dotRadius: 4.5 });
    }
  });
});

describe('no date from the order', () => {
  it('has only each event’s own words, and none for a gap', () => {
    const storyline = layout(oneLife([0, 1, 27]));
    const own = layout(oneLife([0, 1, 27]), phone).rows.map((row) => row.years);
    expect(storyline.rows.map((row) => row.years)).toEqual(own);
    expect(new Set(storyline.rows.map((row) => row.years?.ce)).size).toBe(3);
    expect(storyline.gaps).toHaveLength(1);
    expect(Object.keys(storyline.gaps[0] ?? {}).sort()).toEqual(['afterRow', 'y', 'years']);
  });

  it('gives an open date its own words, never an edge as a date', () => {
    const open = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [
        event({ n: 100, start: { ...years(30), upper: null, upperInclusive: false } }),
        event({ n: 101, start: years(40) }),
      ],
      parts: [
        [1, 100],
        [1, 101],
      ],
    });
    const storyline = layout(open);
    expect(rowOf(storyline, 100).years?.ce).toMatch(/after/i);
    expect(rowOf(storyline, 100).between).toBe(false);
    // Before it, in time, is nothing: with no lower side the gap adds no years.
    const before = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [
        event({ n: 100, start: { ...years(30), lower: null, lowerInclusive: false } }),
        event({ n: 101, start: years(400) }),
      ],
      parts: [
        [1, 100],
        [1, 101],
      ],
    });
    expect(layout(before).gaps).toEqual([]);
  });
});

describe('undated events', () => {
  it('are not rows', () => {
    const response = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [event({ n: 100, start: years(5) }), event({ n: 101, start: between(null, null) })],
      parts: [
        [1, 100],
        [1, 101],
      ],
    });
    expect(layout(response).rows.map((row) => row.eventId)).toEqual([id(100)]);
  });
});

describe('threads', () => {
  const lifeAt = (n: number, born: NumrangeBounds, died: NumrangeBounds) => ({ n, born, died });
  const threads = (response: ComparisonResponse, options = web) =>
    Object.fromEntries(
      layout(response, options).columns.map((column) => [column.entityId, column.thread]),
    );

  it('runs from the row at its life’s start to the row at its end, with whole ends for dates given to the day', () => {
    const response = comparison({
      lives: [lifeAt(1, years(0), years(40))],
      events: [0, 10, 40].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101, 102].map((n) => [1, n] as const),
    });
    const thread = threads(response)[id(1)];
    expect(thread).toMatchObject({ firstRow: 0, lastRow: 2, frayedStart: false, frayedEnd: false });
    expect(thread?.points[0]).toEqual({ x: 0, y: 40 });
  });

  it('is clamped to the first and last rows, and frays where its life goes on past them', () => {
    const response = comparison({
      lives: [lifeAt(1, years(-30), years(90))],
      events: [0, 10].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101].map((n) => [1, n] as const),
    });
    const [column] = layout(response).columns;
    expect(column?.thread).toMatchObject({
      firstRow: 0,
      lastRow: 1,
      frayedStart: true,
      frayedEnd: true,
    });
    expect(column?.thread?.points.at(-1)?.y).toBe(layout(response).rows[1]?.y);
  });

  it('starts at the first row after the life began, and ends at the last before it ended', () => {
    const response = comparison({
      lives: [lifeAt(1, years(5), years(25))],
      events: [0, 10, 20, 30].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101, 102, 103].map((n) => [1, n] as const),
    });
    expect(threads(response)[id(1)]).toMatchObject({ firstRow: 1, lastRow: 2 });
  });

  it('frays at an uncertain birth or death', () => {
    const response = comparison({
      lives: [lifeAt(1, window(-2, 2), years(40))],
      events: [0, 40].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101].map((n) => [1, n] as const),
    });
    expect(threads(response)[id(1)]).toMatchObject({ frayedStart: true, frayedEnd: false });
    const dying = comparison({
      lives: [lifeAt(1, years(0), window(38, 42))],
      events: [0, 40].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101].map((n) => [1, n] as const),
    });
    expect(threads(dying)[id(1)]).toMatchObject({ frayedStart: false, frayedEnd: true });
  });

  it('runs from the first event to the last, frayed at both ends, for a life with no dated lifespan', () => {
    const response = comparison({
      lives: [lifeAt(1, between(null, null), between(null, null))],
      events: [0, 10, 25].map((at, index) => event({ n: 100 + index, start: window(at, at + 1) })),
      parts: [100, 101, 102].map((n) => [1, n] as const),
    });
    expect(threads(response)[id(1)]).toMatchObject({
      firstRow: 0,
      lastRow: 2,
      frayedStart: true,
      frayedEnd: true,
    });
  });

  it('is no thread at all for a life with no lifespan and events that do not bound it', () => {
    const response = comparison({
      lives: [lifeAt(1, between(null, null), between(null, null))],
      // One side only: nothing says when the life began.
      events: [event({ n: 100, start: { ...years(3), upper: null, upperInclusive: false } })],
      parts: [[1, 100]],
    });
    const [column] = layout(response).columns;
    expect(column?.thread).toBeNull();
    expect(rowOf(layout(response), 100).dots).toHaveLength(1);
  });

  it('does not fray an ongoing life at the end', () => {
    const response = comparison({
      lives: [lifeAt(1, years(0), between(null, null))],
      events: [event({ n: 100, start: years(0) }), event({ n: 101, start: years(10) })],
      parts: [100, 101].map((n) => [1, n] as const),
    });
    const storyline = layoutStoryline(
      { comparison: response, lives: [{ id: id(1), isOngoing: true }] },
      web,
    );
    expect(storyline.columns[0]?.thread).toMatchObject({ frayedStart: false, frayedEnd: false });
  });
});

describe('period bands', () => {
  const periods = [
    event({
      n: 200,
      title: 'Early',
      kind: 'duration',
      displayClass: 'period',
      start: years(-1),
      end: years(10),
    }),
    event({
      n: 201,
      title: 'Late',
      kind: 'duration',
      displayClass: 'period',
      start: years(20),
      end: years(60),
    }),
    event({
      n: 202,
      title: 'Empty',
      kind: 'duration',
      displayClass: 'period',
      start: years(100),
      end: years(200),
    }),
  ];
  const response = comparison({
    lives: [{ n: 1, born: years(-10), died: years(500) }],
    events: [3, 6, 30, 50, 70].map((at, index) => event({ n: 100 + index, start: years(at) })),
    parts: [100, 101, 102, 103, 104].map((n) => [1, n] as const),
    periods,
  });

  it('cover exactly their rows, with their name, years and count', () => {
    const { bands, rows } = layout(response);
    expect(bands.map((band) => [band.name, band.firstRow, band.lastRow, band.eventCount])).toEqual([
      ['Early', 0, 1, 2],
      ['Late', 2, 3, 2],
    ]);
    expect(bands[0]?.years.ce).toBeTruthy();
    // They meet halfway between rows, so no row is in two bands and none is left between.
    expect(bands[0]?.y1).toBeCloseTo(((rows[1]?.y ?? 0) + (rows[2]?.y ?? 0)) / 2, 9);
    expect(bands[1]?.y0).toBe(bands[0]?.y1);
    expect(bands[0]?.y0).toBeLessThan(rows[0]?.y ?? 0);
  });

  it('reaches down to the next band over rows that no period holds for certain', () => {
    const between = comparison({
      lives: [{ n: 1, born: years(-10), died: years(500) }],
      events: [3, 6, 15, 30, 50].map((at, index) => event({ n: 100 + index, start: years(at) })),
      parts: [100, 101, 102, 103, 104].map((n) => [1, n] as const),
      periods,
    });
    const { bands, rows } = layout(between);
    expect(bands.map((band) => [band.name, band.firstRow, band.lastRow, band.eventCount])).toEqual([
      ['Early', 0, 1, 2],
      ['Late', 3, 4, 2],
    ]);
    expect(bands[0]?.y1).toBe(bands[1]?.y0);
    expect(bands[0]?.y1).toBeGreaterThan(rows[2]?.y ?? Infinity);
  });

  it('has no band for a period with no rows', () => {
    expect(layout(response).bands.map((band) => band.name)).not.toContain('Empty');
  });

  it('is the narrow strip on a phone and under 760px, and a label from 760px', () => {
    const narrow = (options: StorylineOptions) =>
      layout(response, options).bands.map((band) => band.narrow);
    expect(narrow(phone)).toEqual([true, true]);
    expect(narrow({ ...web, width: 759 })).toEqual([true, true]);
    expect(narrow({ ...web, width: 760 })).toEqual([false, false]);
    expect(narrow({ ...phone, width: 1000 })).toEqual([true, true]);
  });
});

describe('a period', () => {
  /** The Medinan years 100 to 200: its core is year 101 to 199. */
  const period = event({
    n: 200,
    title: 'Medinan',
    kind: 'duration',
    displayClass: 'period',
    start: window(100, 101),
    end: window(199, 200),
  });
  const response = comparison({
    lives: [
      { n: 1, born: years(50), died: years(300) },
      { n: 2, born: years(120), died: years(300) },
    ],
    events: [
      event({ n: 100, title: 'Before', start: years(90) }),
      event({ n: 101, title: 'Inside', start: years(150) }),
      event({ n: 102, title: 'Window inside', start: window(160, 170) }),
      event({ n: 103, title: 'Straddles the start', start: window(90, 110) }),
      event({ n: 104, title: 'Straddles the end', start: window(195, 210) }),
      event({ n: 105, title: 'After', start: years(250) }),
      event({ n: 106, title: 'Undated', start: between(null, null) }),
      event({ n: 107, title: 'Shared inside', start: years(180) }),
    ],
    parts: [
      [1, 100],
      [1, 101],
      [1, 102],
      [1, 103],
      [2, 104],
      [1, 105],
      [1, 106],
      [1, 107],
      [2, 107],
    ],
    periods: [period],
  });
  const inPeriod = (options: Partial<StorylineOptions> = {}) =>
    layoutStoryline(weaveOf(response), { ...web, period: id(200), ...options });

  it('has the events dated for certain inside as rows, those that overlap as maybe, and the rest left out', () => {
    const storyline = inPeriod();
    expect(storyline.rows.map((row) => row.title)).toEqual([
      'Inside',
      'Window inside',
      'Shared inside',
    ]);
    expect(storyline.maybe.map((row) => row.title)).toEqual([
      'Straddles the start',
      'Straddles the end',
    ]);
    const titles = [...storyline.rows, ...storyline.maybe].map((row) => row.title);
    expect(titles).not.toContain('Before');
    expect(titles).not.toContain('After');
    expect(titles).not.toContain('Undated');
  });

  it('gives a maybe row a dot for each of its lives and no knot, below the rows and a rule', () => {
    const { maybe, rows, maybeRule, height } = inPeriod();
    expect(maybe.every((row) => row.knot === null && row.dots.length === 1 && row.window)).toBe(
      true,
    );
    expect(maybeRule).toBeGreaterThan(rows.at(-1)?.y ?? Infinity);
    expect(maybe[0]?.y).toBeGreaterThan(maybeRule ?? Infinity);
    expect((maybe[1]?.y ?? 0) - (maybe[0]?.y ?? 0)).toBeCloseTo(46, 6);
    expect(height).toBeGreaterThan(maybe[1]?.y ?? Infinity);
    expect(inPeriod().columns).toHaveLength(2);
  });

  it('has a knot for what two lives share, and threads for the rows only', () => {
    const storyline = inPeriod();
    expect(storyline.rows[2]?.knot?.entityIds).toEqual([id(1), id(2)]);
    for (const column of storyline.columns) {
      expect(column.thread?.lastRow).toBeLessThan(storyline.rows.length);
    }
    expect(
      storyline.maybe.every((row) =>
        storyline.columns.every((c) => !c.thread?.points.some((p) => p.y === row.y)),
      ),
    ).toBe(true);
  });

  it('frays the threads that began before the period in at the top', () => {
    const [first, second] = inPeriod().columns;
    // Life 1 began at year 50, before the period. Life 2 began at 120, inside it but before the
    // first row: its start is outside the drawn rows too, so it frays the same way.
    expect(first?.entityId).toBe(id(1));
    expect(first?.thread).toMatchObject({ firstRow: 0, frayedStart: true });
    expect(second?.thread?.frayedStart).toBe(true);
    const early = comparison({
      lives: [{ n: 1, born: years(110), died: years(300) }],
      events: [event({ n: 101, start: years(110) })],
      parts: [[1, 101]],
      periods: [period],
    });
    const column = layoutStoryline(weaveOf(early), { ...web, period: id(200) }).columns[0];
    expect(column?.thread?.frayedStart).toBe(false);
  });

  it('finds an open event among the maybe rows too', () => {
    const storyline = inPeriod({ openEventId: id(103) });
    expect(storyline.selected).toEqual({ index: 0, y: storyline.maybe[0]?.y, maybe: true });
  });

  it('starts below the header band, which is taller on the web than on a phone', () => {
    expect(inPeriod().rows[0]?.y).toBe(104);
    expect(inPeriod(phone).rows[0]?.y).toBe(96);
  });

  it('draws no period bands inside a period, though the weave has several', () => {
    const world = releaseOne(3);
    expect(layout(world).bands.length).toBeGreaterThan(1);
    expect(layoutStoryline(weaveOf(world), { ...web, period: id(203) }).bands).toEqual([]);
    expect(layoutStoryline(weaveOf(world), { ...phone, period: id(203) }).bands).toEqual([]);
  });

  it('has the header’s height only in a period: 72 on the web, 64 on a phone', () => {
    expect(inPeriod().head).toBe(72);
    expect(inPeriod(phone).head).toBe(64);
    expect(layout(response).head).toBeNull();
  });

  it('has no rows for a period the weave does not have', () => {
    const storyline = inPeriod({ period: id(999) });
    expect(storyline.rows).toEqual([]);
    expect(storyline.maybe).toEqual([]);
    expect(storyline.maybeRule).toBeNull();
  });
});

describe('a range of years', () => {
  const response = comparison({
    lives: [
      { n: 1, born: years(50), died: years(300) },
      { n: 2, born: years(120), died: years(300) },
    ],
    events: [
      event({ n: 100, title: 'Before', start: years(90) }),
      event({ n: 101, title: 'Inside', start: years(150) }),
      event({ n: 102, title: 'Window inside', start: window(160, 170) }),
      event({ n: 103, title: 'Straddles the start', start: window(90, 110) }),
      event({ n: 104, title: 'Straddles the end', start: window(195, 210) }),
      event({ n: 105, title: 'After', start: years(250) }),
      event({ n: 106, title: 'Undated', start: between(null, null) }),
      event({ n: 107, title: 'Shared inside', start: years(180) }),
    ],
    parts: [
      [1, 100],
      [1, 101],
      [1, 102],
      [1, 103],
      [2, 104],
      [1, 105],
      [1, 106],
      [1, 107],
      [2, 107],
    ],
  });
  const closed = window(100, 200);
  const inRange = (range: NumrangeBounds, options: Partial<StorylineOptions> = {}) =>
    layoutStoryline(weaveOf(response), { ...web, range, ...options });
  const titles = (rows: readonly StorylineRow[]) => rows.map((row) => row.title);

  it('has what lies wholly inside as rows and what only overlaps as maybe, as extentWithin and extentsOverlap say', () => {
    const storyline = inRange(closed);
    expect(titles(storyline.rows)).toEqual(['Inside', 'Window inside', 'Shared inside']);
    expect(titles(storyline.maybe)).toEqual(['Straddles the start', 'Straddles the end']);
    const all = titles([...storyline.rows, ...storyline.maybe]);
    for (const left of ['Before', 'After', 'Undated']) {
      expect(all).not.toContain(left);
    }
  });

  it('holds everything on the open side: from a year on, and up to a year', () => {
    const from = inRange({ ...closed, upper: null });
    expect(titles(from.rows)).toEqual([
      'Inside',
      'Window inside',
      'Shared inside',
      'Straddles the end',
      'After',
    ]);
    expect(titles(from.maybe)).toEqual(['Straddles the start']);
    const upTo = inRange({ ...closed, lower: null, lowerInclusive: false });
    expect(titles(upTo.rows)).toEqual([
      'Before',
      'Straddles the start',
      'Inside',
      'Window inside',
      'Shared inside',
    ]);
    expect(titles(upTo.maybe)).toEqual(['Straddles the end']);
  });

  it('gives the same rows as a period over the same window, with the same header band, rule and maybe rows', () => {
    const period = event({
      n: 200,
      title: 'Medinan',
      kind: 'duration',
      displayClass: 'period',
      start: window(100, 101),
      end: window(199, 200),
    });
    const withPeriod = comparison({
      lives: [
        { n: 1, born: years(50), died: years(300) },
        { n: 2, born: years(120), died: years(300) },
      ],
      events: [
        event({ n: 101, title: 'Inside', start: years(150) }),
        event({ n: 103, title: 'Straddles the start', start: window(90, 110) }),
      ],
      parts: [
        [1, 101],
        [1, 103],
      ],
      periods: [period],
    });
    const byPeriod = layoutStoryline(weaveOf(withPeriod), { ...web, period: id(200) });
    const byRange = layoutStoryline(weaveOf(withPeriod), { ...web, range: closed });
    expect(byRange.rows.map((row) => [row.title, row.y])).toEqual(
      byPeriod.rows.map((row) => [row.title, row.y]),
    );
    expect(byRange.maybe.map((row) => row.title)).toEqual(byPeriod.maybe.map((row) => row.title));
    expect(byRange.head).toBe(byPeriod.head);
    expect(byRange.maybeRule).toBe(byPeriod.maybeRule);
  });

  it('draws no period bands, though the weave has several, and has the header band', () => {
    const world = releaseOne(3);
    expect(layout(world).bands.length).toBeGreaterThan(1);
    const range = window(0, 1);
    expect(layoutStoryline(weaveOf(world), { ...web, range }).bands).toEqual([]);
    expect(layoutStoryline(weaveOf(world), { ...phone, range }).bands).toEqual([]);
    expect(inRange(closed).head).toBe(72);
    expect(inRange(closed, phone).head).toBe(64);
    expect(inRange(closed).rows[0]?.y).toBe(104);
  });

  it('finds an open event among the maybe rows too', () => {
    const storyline = inRange(closed, { openEventId: id(103) });
    expect(storyline.selected).toEqual({ index: 0, y: storyline.maybe[0]?.y, maybe: true });
  });
});

describe('a crowd of events', () => {
  it('leaves none out: every title has a row', () => {
    const at = [...Array.from({ length: 30 }, (_, index) => index / 100), 80];
    expect(layout(oneLife(at)).rows).toHaveLength(31);
  });

  it('is the list’s too once the list asks for every event, though the current weave’s list drops them', () => {
    const response = oneLife([...Array.from({ length: 30 }, (_, index) => index / 100), 80]);
    const none = { events: [], participations: [] };
    const listed = (everyEvent: boolean) =>
      listOfWeave(response, none, false, everyEvent).sections.flatMap((section) => section.rows);
    expect(listed(false).length).toBeLessThan(31);
    expect(listed(true).map((row) => row.eventId)).toEqual(
      layout(response).rows.map((row) => row.eventId),
    );
  });
});

describe('shared moments only', () => {
  it('keeps only the knots', () => {
    const storyline = layoutStoryline(weaveOf(releaseOne(3)), { ...web, sharedOnly: true });
    expect(storyline.rows.length).toBeGreaterThan(0);
    expect(storyline.rows.every((row) => row.knot !== null)).toBe(true);
    const all = layout(releaseOne(3));
    expect(storyline.rows.map((row) => row.eventId)).toEqual(
      all.rows.filter((row) => row.knot !== null).map((row) => row.eventId),
    );
    expect(all.rows.length).toBeGreaterThan(storyline.rows.length);
  });
});

describe('the open event', () => {
  const response = oneLife([0, 5, 10]);

  it('is the row of the open event, with its index and y', () => {
    const storyline = layoutStoryline(weaveOf(response), { ...web, openEventId: id(101) });
    expect(storyline.selected).toEqual({ index: 1, y: storyline.rows[1]?.y, maybe: false });
  });

  it('is nothing for an event that is not a row', () => {
    expect(
      layoutStoryline(weaveOf(response), { ...web, openEventId: id(999) }).selected,
    ).toBeNull();
    expect(layout(response).selected).toBeNull();
  });
});
