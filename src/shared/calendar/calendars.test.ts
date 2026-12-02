import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compareAxisValues, validateWindow } from './axis';
import { getCalendar, isCalendarId } from './calendars';
import { daysInMonth } from './day-number';
import { CalendarError } from './errors';
import { CALENDAR_IDS, MAX_YEAR, MIN_YEAR } from './types';
import type { Bucket, CalendarId } from './types';

/** The solar calendars; Hijri has its own rules and tests (`hijri.test.ts`). */
const calendarId = fc.constantFrom<CalendarId>('gregorian', 'julian');
const year = fc.integer({ min: MIN_YEAR, max: MAX_YEAR });
const month = fc.integer({ min: 1, max: 12 });

/** Any valid bucket: days 1 to 28 exist in every month of every year. */
const bucket: fc.Arbitrary<Bucket> = fc.oneof(
  year.map((y): Bucket => ({ precision: 'year', year: y })),
  fc
    .record({ y: year, m: month })
    .map(({ y, m }): Bucket => ({ precision: 'month', year: y, month: m })),
  fc
    .record({ y: year, m: month, d: fc.integer({ min: 1, max: 28 }) })
    .map(({ y, m, d }): Bucket => ({ precision: 'day', year: y, month: m, day: d })),
);

const day = (y: number, m: number, d: number): Bucket => ({
  precision: 'day',
  year: y,
  month: m,
  day: d,
});

describe('registry', () => {
  it('has a plug-in for every id, with versioned policies', () => {
    for (const id of CALENDAR_IDS) {
      expect(getCalendar(id).id).toBe(id);
    }
    expect(getCalendar('gregorian').policyVersion).toBe('gregorian-v1');
    expect(getCalendar('julian').policyVersion).toBe('julian-v1');
  });

  it('recognizes only registered ids', () => {
    expect(isCalendarId('julian')).toBe(true);
    expect(isCalendarId('hijri')).toBe(true);
    expect(isCalendarId('toString')).toBe(false);
    expect(isCalendarId('')).toBe(false);
  });
});

describe('validate', () => {
  const invalidBuckets: [string, CalendarId, Bucket][] = [
    ['month 13', 'gregorian', { precision: 'month', year: 1250, month: 13 }],
    ['month 0', 'julian', { precision: 'month', year: 1250, month: 0 }],
    ['day 0', 'gregorian', day(1250, 3, 0)],
    ['day 32', 'gregorian', day(1250, 1, 32)],
    ['31 April', 'julian', day(1250, 4, 31)],
    ['29 February 1900 Gregorian', 'gregorian', day(1900, 2, 29)],
    ['29 February 2023', 'gregorian', day(2023, 2, 29)],
    ['29 February 1 CE Julian', 'julian', day(1, 2, 29)],
    ['29 February -100 Gregorian', 'gregorian', day(-100, 2, 29)],
    ['fractional day', 'gregorian', day(1250, 3, 1.5)],
    ['fractional month', 'gregorian', { precision: 'month', year: 1250, month: 2.5 }],
    ['fractional year', 'julian', { precision: 'year', year: 1250.5 }],
    ['NaN year', 'julian', { precision: 'year', year: Number.NaN }],
    ['year 10000', 'gregorian', { precision: 'year', year: 10_000 }],
    ['year -10000', 'julian', { precision: 'year', year: -10_000 }],
  ];

  it.each(invalidBuckets)('rejects %s', (_name, id, input) => {
    const calendar = getCalendar(id);
    const result = calendar.validate(input);
    expect(result.ok).toBe(false);
    expect(() => calendar.toAxis(input)).toThrow(CalendarError);
  });

  const validBuckets: [string, CalendarId, Bucket][] = [
    ['29 February 1900 Julian', 'julian', day(1900, 2, 29)],
    ['29 February 2000 Gregorian', 'gregorian', day(2000, 2, 29)],
    ['29 February in year 0, Gregorian', 'gregorian', day(0, 2, 29)],
    ['29 February in year 0, Julian', 'julian', day(0, 2, 29)],
    ['31 December 9999', 'gregorian', day(9999, 12, 31)],
    ['1 January -9999', 'julian', day(-9999, 1, 1)],
    ['year -9999', 'gregorian', { precision: 'year', year: -9999 }],
    ['month 12', 'gregorian', { precision: 'month', year: 1250, month: 12 }],
  ];

  it.each(validBuckets)('accepts %s', (_name, id, input) => {
    expect(getCalendar(id).validate(input)).toEqual({ ok: true });
  });

  it('says why a date is impossible', () => {
    expect(getCalendar('gregorian').validate(day(1900, 2, 29))).toEqual({
      ok: false,
      reason: 'Day must be a whole number from 1 to 28 for February 1900 CE',
    });
  });
});

describe('toAxis', () => {
  it('gives a year-only date the whole-year window, with no 1 January claim', () => {
    expect(getCalendar('gregorian').toAxis({ precision: 'year', year: 1970 })).toEqual({
      lower: '0',
      lowerInclusive: true,
      upper: String(365 * 86_400),
      upperInclusive: false,
    });
    expect(getCalendar('gregorian').toAxis({ precision: 'year', year: 1972 })).toEqual({
      lower: String(730 * 86_400),
      lowerInclusive: true,
      upper: String((730 + 366) * 86_400),
      upperInclusive: false,
    });
  });

  it('gives a month the month span, including a leap February', () => {
    const february = getCalendar('gregorian').toAxis({ precision: 'month', year: 2000, month: 2 });
    expect(february).toEqual({
      lower: String(10_988 * 86_400),
      lowerInclusive: true,
      upper: String(11_017 * 86_400),
      upperInclusive: false,
    });
    // Julian 1900 has a 29-day February; Gregorian 1900 has 28.
    const julianLength = (id: CalendarId): number => {
      const w = getCalendar(id).toAxis({ precision: 'month', year: 1900, month: 2 });
      return (Number(w.upper) - Number(w.lower)) / 86_400;
    };
    expect(julianLength('julian')).toBe(29);
    expect(julianLength('gregorian')).toBe(28);
  });

  it('keeps every axis value a canonical integer string', () => {
    fc.assert(
      fc.property(calendarId, bucket, (id, input) => {
        const { lower, upper } = getCalendar(id).toAxis(input);
        expect(lower).toMatch(/^(0|-?[1-9][0-9]*)$/);
        expect(upper).toMatch(/^(0|-?[1-9][0-9]*)$/);
      }),
    );
  });
});

describe('properties', () => {
  // From 1 January -9999 Gregorian (the later start) to the day before 31 December 9999 Gregorian.
  const dayNumber = fc.integer({ min: -4_371_587, max: 2_932_895 });

  it('round-trips a calendar date through its day number', () => {
    fc.assert(
      fc.property(calendarId, dayNumber, (id, n) => {
        const calendar = getCalendar(id);
        const date = calendar.fromDay(n);
        expect(calendar.toAxis(date).lower).toBe(String(n * 86_400));
      }),
    );
  });

  it('round-trips a valid date through fromDay', () => {
    fc.assert(
      fc.property(calendarId, year, month, fc.integer({ min: 1, max: 28 }), (id, y, m, d) => {
        const calendar = getCalendar(id);
        const input = day(y, m, d);
        const lower = calendar.toAxis(input).lower;
        expect(lower).not.toBeNull();
        expect(calendar.fromDay(Number(lower) / 86_400)).toEqual(input);
      }),
    );
  });

  it('maps consecutive days to consecutive day numbers, all valid dates', () => {
    fc.assert(
      fc.property(calendarId, dayNumber, (id, n) => {
        const calendar = getCalendar(id);
        const today = calendar.fromDay(n);
        const tomorrow = calendar.fromDay(n + 1);
        expect(calendar.validate(today)).toEqual({ ok: true });
        expect(calendar.toAxis(tomorrow).lower).toBe(calendar.toAxis(today).upper);
      }),
    );
  });

  it('makes buckets tile: a day ends where the next day starts', () => {
    fc.assert(
      fc.property(calendarId, dayNumber, (id, n) => {
        const calendar = getCalendar(id);
        const first = calendar.toAxis(calendar.fromDay(n));
        const second = calendar.toAxis(calendar.fromDay(n + 1));
        expect(first.upper).toBe(second.lower);
      }),
    );
  });

  it('makes buckets tile at month and year precision', () => {
    fc.assert(
      fc.property(
        calendarId,
        fc.integer({ min: MIN_YEAR, max: MAX_YEAR - 1 }),
        month,
        (id, y, m) => {
          const calendar = getCalendar(id);
          const thisYear = calendar.toAxis({ precision: 'year', year: y });
          const nextYear = calendar.toAxis({ precision: 'year', year: y + 1 });
          expect(thisYear.upper).toBe(nextYear.lower);

          const thisMonth = calendar.toAxis({ precision: 'month', year: y, month: m });
          const nextMonth =
            m === 12
              ? calendar.toAxis({ precision: 'month', year: y + 1, month: 1 })
              : calendar.toAxis({ precision: 'month', year: y, month: m + 1 });
          expect(thisMonth.upper).toBe(nextMonth.lower);
        },
      ),
    );
  });

  it('gives every bucket a nonempty half-open window', () => {
    fc.assert(
      fc.property(calendarId, bucket, (id, input) => {
        const window = getCalendar(id).toAxis(input);
        expect(validateWindow(window)).toEqual({ ok: true });
        expect(window.lowerInclusive).toBe(true);
        expect(window.upperInclusive).toBe(false);
        expect(window.lower).not.toBeNull();
        expect(window.upper).not.toBeNull();
        expect(compareAxisValues(window.lower ?? '0', window.upper ?? '0')).toBeLessThan(0);
      }),
    );
  });

  it('nests a month inside its year and a day inside its month', () => {
    fc.assert(
      fc.property(calendarId, year, month, fc.integer({ min: 1, max: 28 }), (id, y, m, d) => {
        const calendar = getCalendar(id);
        const inYear = calendar.toAxis({ precision: 'year', year: y });
        const inMonth = calendar.toAxis({ precision: 'month', year: y, month: m });
        const inDay = calendar.toAxis(day(y, m, d));
        expect(compareAxisValues(inYear.lower ?? '0', inMonth.lower ?? '0')).toBeLessThanOrEqual(0);
        expect(compareAxisValues(inMonth.upper ?? '0', inYear.upper ?? '0')).toBeLessThanOrEqual(0);
        expect(compareAxisValues(inMonth.lower ?? '0', inDay.lower ?? '0')).toBeLessThanOrEqual(0);
        expect(compareAxisValues(inDay.upper ?? '0', inMonth.upper ?? '0')).toBeLessThanOrEqual(0);
      }),
    );
  });
});

describe('daysInMonth', () => {
  it('gives February 29 days only in a leap year', () => {
    expect(daysInMonth(2, true)).toBe(29);
    expect(daysInMonth(2, false)).toBe(28);
    expect(daysInMonth(4, true)).toBe(30);
  });

  it('throws CalendarError for a month outside 1 to 12', () => {
    expect(() => daysInMonth(0, false)).toThrow(CalendarError);
    expect(() => daysInMonth(13, false)).toThrow(CalendarError);
  });
});
