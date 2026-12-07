import { describe, expect, it } from 'vitest';

import { HIJRI_DAY_TOLERANCE, normalizeDate } from '@/shared/calendar';
import type { NumrangeBounds } from '@/shared/model';

import { eventsExtent, knownToDay, markOf, occupancyOf } from './marks';
import { between, day, event, exact, note } from './testing/builders';

/** What the calendar module makes of a Hijri day, as the engine would store it for an event. */
function hijriDay(day: number): NumrangeBounds {
  const result = normalizeDate({
    kind: 'date',
    date: { calendar: 'hijri', year: 2, month: 9, day },
    text: `${String(day)} Ramaḍān 2 AH`,
  });
  if (result.kind !== 'window') {
    throw new Error('a Hijri day did not normalize');
  }
  return result.window;
}

const shapeOf = (spec: Parameters<typeof event>[0], dateNote = note({}), ongoing = false) =>
  markOf(event(spec), dateNote, ongoing).shape;

describe('the mark of a momentary event', () => {
  it('is a known day for an exact instant and for a window within one day', () => {
    expect(shapeOf({ n: 1, start: exact(5) })).toBe('known-day');
    expect(shapeOf({ n: 1, start: between(5, 6) }, note({ precision: 'day' }))).toBe('known-day');
    expect(shapeOf({ n: 1, start: between(5, 6) }, note({ precision: 'instant' }))).toBe(
      'known-day',
    );
  });

  it('is a known day for a Hijri day, which the calendar widens for the sighting of the moon', () => {
    const window = hijriDay(17);
    expect(Number(window.upper) - Number(window.lower)).toBe(
      (1 + 2 * HIJRI_DAY_TOLERANCE) * 86_400,
    );
    const timing = { n: 1, start: window };
    expect(shapeOf(timing, note({ precision: 'day' }))).toBe('known-day');
  });

  it('is a known month or year only while the bound is the author’s own date', () => {
    expect(shapeOf({ n: 1, start: between(30, 60) }, note({ precision: 'month' }))).toBe(
      'known-period',
    );
    expect(shapeOf({ n: 1, start: between(0, 354) }, note({ precision: 'year' }))).toBe(
      'known-period',
    );
    // Other rules narrowed it: the engine found a window, the author did not give a month.
    const inferred = { n: 1, start: between(30, 60), basis: 'inferred' } as const;
    expect(shapeOf(inferred, note({ precision: 'month' }))).toBe('between');
  });

  it('is sometime-between for any other bounded window, never a day it is wider than', () => {
    expect(shapeOf({ n: 1, start: between(5, 20) })).toBe('between');
    expect(shapeOf({ n: 1, start: between(5, 20) }, note({ precision: 'window' }))).toBe('between');
    // A day that is not the author's own date is only a window the engine found.
    expect(
      shapeOf({ n: 1, start: between(3, 8), basis: 'inferred' }, note({ precision: 'day' })),
    ).toBe('between');
  });

  it('is open on one side for a lower bound only or an upper bound only', () => {
    expect(shapeOf({ n: 1, start: between(5, null) })).toBe('after');
    expect(shapeOf({ n: 1, start: between(null, 5) })).toBe('before');
  });

  it('is undated when nothing bounds it', () => {
    expect(shapeOf({ n: 1, start: between(null, null) })).toBe('undated');
  });

  it('has a word badge for approximate wording and for a date being worked out, never a place', () => {
    const wording = { endpoint: null, text: 'around 595' };
    const approximate = markOf(
      event({ n: 1, start: between(5, null) }),
      note({ approximate: [wording] }),
    );
    expect(approximate.shape).toBe('after');
    expect(approximate.approximate).toEqual([wording]);
    const pending = markOf(event({ n: 1, start: between(5, 9) }), note({ pending: [wording] }));
    expect(pending.shape).toBe('between');
    expect(pending.pending).toEqual([wording]);
  });
});

describe('the mark of a duration', () => {
  const duration = (start: ReturnType<typeof between>, end: ReturnType<typeof between>) =>
    ({
      n: 1,
      kind: 'duration',
      displayClass: 'tenure',
      start,
      end,
    }) as const;

  it('is a span when both ends are known to a day, and hatched at an end that is not', () => {
    expect(shapeOf(duration(between(10, 11), between(50, 51)))).toBe('span');
    expect(shapeOf(duration(between(10, 20), between(50, 51)))).toBe('uncertain-span');
    expect(shapeOf(duration(between(10, 11), between(50, null)))).toBe('uncertain-span');
  });

  it('has a definite core only from the latest start to the earliest end, and never one it made up', () => {
    const core = (
      start: ReturnType<typeof between>,
      end: ReturnType<typeof between>,
      ongoing = false,
    ) => occupancyOf(event(duration(start, end)).timing, ongoing);
    expect(core(between(10, 20), between(50, 60))).toEqual({
      from: day(10),
      to: day(60),
      core: { from: day(20), to: day(50) },
    });
    // The start may be after the earliest end: nothing is certain.
    expect(core(between(10, 55), between(50, 60)).core).toBeNull();
    // A single instant is not a stretch.
    expect(core(between(10, 50), between(50, 60)).core).toBeNull();
    // No upper bound on the start, no lower bound on the end: no core, and the extent stays open.
    expect(core(between(10, null), between(50, 60))).toMatchObject({ from: day(10), core: null });
    expect(core(between(10, 20), between(null, 60)).core).toBeNull();
    // A thing that goes on has a core that runs on from its start.
    expect(core(between(10, 20), between(null, null), true)).toEqual({
      from: day(10),
      to: null,
      core: { from: day(20), to: null },
    });
  });

  it('is a span, not hatched, for a tenure whose ends are Hijri days', () => {
    const tenure = { ...duration(hijriDay(3), hijriDay(17)), displayClass: 'tenure' } as const;
    expect(shapeOf(tenure)).toBe('span');
  });

  it('is a period for a period and a phase-like span for the other display classes', () => {
    const periodShape = (displayClass: 'period' | 'phase' | 'residence' | 'event') =>
      shapeOf({ ...duration(between(10, 11), between(50, 51)), displayClass });
    expect(periodShape('period')).toBe('period');
    expect(periodShape('phase')).toBe('span');
    expect(periodShape('residence')).toBe('span');
    expect(periodShape('event')).toBe('span');
  });
});

describe('the mark of a life', () => {
  const life = (start: ReturnType<typeof between>, end: ReturnType<typeof between>) =>
    ({
      n: 1,
      kind: 'duration',
      displayClass: 'lifespan',
      start,
      end,
    }) as const;

  it('frays at a birth or a death known only to a window wider than a day', () => {
    expect(markOf(event(life(between(10, 11), between(50, 51))))).toMatchObject({
      shape: 'life',
      frayedStart: false,
      frayedEnd: false,
    });
    expect(markOf(event(life(between(10, 40), between(50, 80))))).toMatchObject({
      frayedStart: true,
      frayedEnd: true,
    });
    // An unknown death is open, so the end is frayed too.
    expect(markOf(event(life(between(10, 11), between(50, null)))).frayedEnd).toBe(true);
  });

  it('does not fray at a birth and a death the sources give to a Hijri day', () => {
    const exactLife = life(hijriDay(3), hijriDay(17));
    expect(markOf(event(exactLife))).toMatchObject({
      shape: 'life',
      frayedStart: false,
      frayedEnd: false,
    });
  });

  it('continues for something that still exists, and then has no end to fray', () => {
    const mark = markOf(event(life(between(10, 40), between(null, null))), note({}), true);
    expect(mark).toMatchObject({ shape: 'continues', frayedStart: true, frayedEnd: false });
  });
});

describe('a day', () => {
  it('is known to the day when both sides are known and no wider than a Hijri day', () => {
    expect(knownToDay(exact(1))).toBe(true);
    expect(knownToDay(between(1, 2))).toBe(true);
    expect(knownToDay(between(1, 1 + 1 + 2 * HIJRI_DAY_TOLERANCE))).toBe(true);
    expect(knownToDay(between(1, 3 + 2 * HIJRI_DAY_TOLERANCE))).toBe(false);
    expect(knownToDay(between(1, null))).toBe(false);
    expect(knownToDay(hijriDay(17))).toBe(true);
  });
});

describe('the extent of a life from its events', () => {
  const extent = (...specs: Parameters<typeof event>[0][]) => eventsExtent(specs.map(event));

  it('runs from the earliest any event could be to the latest any could be', () => {
    expect(
      extent(
        { n: 1, start: between(300, 310) },
        { n: 2, start: exact(100) },
        {
          n: 3,
          kind: 'duration',
          displayClass: 'tenure',
          start: between(120, 130),
          end: between(500, 520),
        },
      ),
    ).toEqual({
      lower: day(100),
      lowerInclusive: true,
      upper: day(520),
      upperInclusive: false,
    });
  });

  it('takes only the sides that are there, and never makes up one that is not', () => {
    expect(
      extent({ n: 1, start: between(100, null) }, { n: 2, start: between(null, 400) }),
    ).toMatchObject({ lower: day(100), upper: day(400) });
    expect(extent({ n: 1, start: between(100, null) })).toBeNull();
    expect(extent({ n: 1, start: between(null, 100) })).toBeNull();
    expect(extent({ n: 1, start: between(null, null) })).toBeNull();
    expect(extent()).toBeNull();
  });

  it('is nothing when the sides contradict each other', () => {
    expect(
      extent({ n: 1, start: between(500, null) }, { n: 2, start: between(null, 100) }),
    ).toBeNull();
  });
});
