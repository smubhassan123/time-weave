import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { floorDay } from './axis';
import type { ToDay } from './bucket';
import { getCalendar } from './calendars';
import { gregorianToDay, julianToDay } from './day-number';
import { ageLabel, ageYears, elapsedToYears, yearCountEnvelope } from './elapsed';
import { CalendarError } from './errors';
import { HIJRI_DAY_TOLERANCE, hijriToDay, isHijriLeapYear } from './hijri';
import { aboutYearsLabel } from './labels';
import { CALENDAR_IDS, MAX_YEAR, MIN_YEAR, SECONDS_PER_DAY } from './types';
import type { AxisWindow, CalendarId } from './types';

const TO_DAY: Record<CalendarId, ToDay> = {
  gregorian: gregorianToDay,
  julian: julianToDay,
  hijri: hijriToDay,
};
const SOLAR = ['gregorian', 'julian'] as const;

/**
 * The exact days from a start day to its N-th anniversary, by the calendar's own day conversion.
 * A day with no anniversary (29 February, 30 Dhū al-Ḥijjah) has two readings: the last day of
 * the month and the day after it.
 */
function exactElapsed(id: CalendarId, startDay: number, years: number): number[] {
  const plugin = getCalendar(id);
  const toDay = TO_DAY[id];
  const start = plugin.fromDay(startDay);
  const target = { ...start, year: start.year + years };
  if (plugin.validate(target).ok) {
    return [toDay(target.year, target.month, target.day) - startDay];
  }
  const last = toDay(target.year, target.month, start.day - 1) - startDay;
  return [last, last + 1];
}

/** Starts to check by name: leap days, the 1582 switch, BCE, the Hijri epoch. */
function edgeStartDays(id: CalendarId): number[] {
  const toDay = TO_DAY[id];
  if (id === 'hijri') {
    const leapYears = Array.from({ length: 200 }, (_, i) => i + 1).filter(isHijriLeapYear);
    return [
      toDay(1, 1, 1),
      toDay(1, 12, 29),
      toDay(2, 1, 1),
      ...leapYears.flatMap((year) => [toDay(year, 12, 30), toDay(year, 12, 29), toDay(year, 1, 1)]),
    ];
  }
  const leapDays = [-400, -104, -4, 0, 4, 1580, 1596, 1600, 1896, 1900, 1904, 2000, 2096]
    .filter((year) => getCalendar(id).validate({ precision: 'day', year, month: 2, day: 29 }).ok)
    .flatMap((year) => [toDay(year, 2, 29), toDay(year, 2, 28), toDay(year, 3, 1)]);
  const around1582 = [toDay(1582, 10, 4), toDay(1582, 10, 15), toDay(1582, 12, 31)];
  const bce = [toDay(-9999, 1, 1), toDay(-44, 3, 15), toDay(-1, 12, 31), toDay(0, 1, 1)];
  return [...leapDays, ...around1582, ...bce, toDay(1, 1, 1), toDay(1970, 1, 1)];
}

describe('minElapsed and maxElapsed: never narrower than exact arithmetic', () => {
  for (const id of CALENDAR_IDS) {
    const plugin = getCalendar(id);
    // Hijri years start at 1; the latest start keeps the anniversary inside the supported years.
    const firstDay = id === 'hijri' ? hijriToDay(1, 1, 1) : TO_DAY[id](MIN_YEAR, 1, 1);

    it(`${id}: holds for every named edge case and every N from 0 to 120`, () => {
      for (const startDay of edgeStartDays(id)) {
        for (let years = 0; years <= 120; years += 1) {
          for (const exact of exactElapsed(id, startDay, years)) {
            expect(exact).toBeGreaterThanOrEqual(plugin.minElapsed(years));
            expect(exact).toBeLessThanOrEqual(plugin.maxElapsed(years));
          }
        }
      }
    });

    it(`${id}: holds for any start day and N`, () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 120 }), fc.nat(), (years, offset) => {
          const lastDay = TO_DAY[id](MAX_YEAR - years, 12, 29);
          const startDay = firstDay + (offset % (lastDay - firstDay + 1));
          return exactElapsed(id, startDay, years).every(
            (exact) => exact >= plugin.minElapsed(years) && exact <= plugin.maxElapsed(years),
          );
        }),
        { numRuns: 1000 },
      );
    });

    it(`${id}: is non-decreasing in N, and 0 years is 0 days apart from the tolerance`, () => {
      for (let years = 0; years < 130; years += 1) {
        expect(plugin.minElapsed(years + 1)).toBeGreaterThan(plugin.minElapsed(years));
        expect(plugin.maxElapsed(years + 1)).toBeGreaterThan(plugin.maxElapsed(years));
        expect(plugin.minElapsed(years)).toBeLessThanOrEqual(plugin.maxElapsed(years));
      }
      const slack = id === 'hijri' ? 2 * HIJRI_DAY_TOLERANCE : 0;
      expect(plugin.minElapsed(0)).toBe(0);
      expect(plugin.maxElapsed(0)).toBe(slack);
    });

    it(`${id}: rejects a negative, fractional, non-finite, or too large N`, () => {
      for (const years of [
        -1,
        0.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        plugin.maxElapsedYears + 1,
      ]) {
        expect(() => plugin.minElapsed(years)).toThrow(CalendarError);
        expect(() => plugin.maxElapsed(years)).toThrow(CalendarError);
      }
      expect(plugin.minElapsed(plugin.maxElapsedYears)).toBeGreaterThan(0);
    });
  }
});

describe('the bounds are tight, so they are not trivially wide', () => {
  /** The shortest and longest exact elapsed days over every start day of a stretch of years. */
  function observed(id: CalendarId, firstYear: number, lastYear: number, years: number) {
    const first = TO_DAY[id](firstYear, 1, 1);
    const last = TO_DAY[id](lastYear + 1, 1, 1);
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let startDay = first; startDay < last; startDay += 1) {
      for (const exact of exactElapsed(id, startDay, years)) {
        min = Math.min(min, exact);
        max = Math.max(max, exact);
      }
    }
    return { min, max };
  }

  it.each([
    ['gregorian', 1, 400],
    ['julian', 1, 4],
  ] as const)('%s: some start day reaches both bounds', (id, firstYear, lastYear) => {
    for (const years of [0, 1, 3, 4, 8, 33, 63, 64, 100, 120]) {
      const plugin = getCalendar(id);
      expect(observed(id, firstYear, lastYear, years)).toEqual({
        min: plugin.minElapsed(years),
        max: plugin.maxElapsed(years),
      });
    }
  });

  it('hijri: some start day reaches both bounds before the tolerance is added', () => {
    const plugin = getCalendar('hijri');
    const slack = 2 * HIJRI_DAY_TOLERANCE;
    for (const years of [0, 1, 3, 30, 63, 64, 100, 120]) {
      const { min, max } = observed('hijri', 1, 30, years);
      expect(plugin.minElapsed(years)).toBe(Math.max(0, min - slack));
      expect(plugin.maxElapsed(years)).toBe(max + slack);
    }
  });
});

describe('documented values', () => {
  it('Gregorian and Julian years are 365 or 366 days, from the leap rule', () => {
    expect([1, 2, 3].map((n) => getCalendar('gregorian').minElapsed(n))).toEqual([365, 730, 1095]);
    expect([1, 2, 3].map((n) => getCalendar('gregorian').maxElapsed(n))).toEqual([366, 731, 1096]);
    // Four Julian years always hold one leap day; four Gregorian years may hold none (1900).
    expect([getCalendar('julian').minElapsed(4), getCalendar('julian').maxElapsed(4)]).toEqual([
      1461, 1461,
    ]);
    expect([
      getCalendar('gregorian').minElapsed(4),
      getCalendar('gregorian').maxElapsed(4),
    ]).toEqual([1460, 1461]);
  });

  it('63 solar years in the Gregorian calendar are 23009 to 23011 days', () => {
    // 63 x 365 = 22995 days, plus 14 to 16 leap days: 14 when a skipped century year falls inside.
    expect(getCalendar('gregorian').minElapsed(63)).toBe(23_009);
    expect(getCalendar('gregorian').maxElapsed(63)).toBe(23_011);
    expect(getCalendar('julian').minElapsed(63)).toBe(23_010);
    expect(getCalendar('julian').maxElapsed(63)).toBe(23_011);
  });

  it('63 lunar years are 22321 to 22330 days, tolerance included', () => {
    // 63 x 354 = 22302 days, plus 23 or 24 leap days (22325 to 22326), then 2 x 2 days each way.
    expect(getCalendar('hijri').minElapsed(63)).toBe(22_321);
    expect(getCalendar('hijri').maxElapsed(63)).toBe(22_330);
  });
});

/** A window of whole days, both ends exclusive, as seconds. */
const dayWindow = (afterDay: number, beforeDay: number): AxisWindow => ({
  lower: String(afterDay * SECONDS_PER_DAY),
  lowerInclusive: false,
  upper: String(beforeDay * SECONDS_PER_DAY),
  upperInclusive: false,
});

describe('yearCountEnvelope: age form and era form', () => {
  it('age N: from minElapsed(N) to one day short of maxElapsed(N + 1), a day wider at each end', () => {
    // Gregorian 63: days from 23009 to 23375, so seconds from 23008 to 23376 days.
    expect(yearCountEnvelope('gregorian', 'age', 63)).toEqual(dayWindow(23_008, 23_376));
    // Hijri 63: days from 22321 to 22683 (maxElapsed(64) is 22684), so 22320 to 22684 days.
    expect(yearCountEnvelope('hijri', 'age', 63)).toEqual(dayWindow(22_320, 22_684));
    // An age of 0 can be negative by up to a day: both points are instants inside their days.
    expect(yearCountEnvelope('gregorian', 'age', 0)).toEqual(dayWindow(-1, 366));
  });

  it('era N is the age N - 1 span: the 3rd year is the span of two completed years', () => {
    // Gregorian: minElapsed(2) = 730 to maxElapsed(3) - 1 = 1095 days.
    expect(yearCountEnvelope('gregorian', 'era', 3)).toEqual(dayWindow(729, 1096));
    expect(yearCountEnvelope('gregorian', 'era', 3)).toEqual(
      yearCountEnvelope('gregorian', 'age', 2),
    );
    // Hijri: the same shift, with the tolerance inside minElapsed and maxElapsed.
    expect(yearCountEnvelope('hijri', 'era', 3)).toEqual(
      dayWindow(getCalendar('hijri').minElapsed(2) - 1, getCalendar('hijri').maxElapsed(3)),
    );
  });

  it('gives different envelopes for the same N, and the era form starts at 1', () => {
    for (const id of CALENDAR_IDS) {
      for (const years of [1, 3, 63]) {
        expect(yearCountEnvelope(id, 'age', years)).not.toEqual(
          yearCountEnvelope(id, 'era', years),
        );
      }
      expect(() => yearCountEnvelope(id, 'era', 0)).toThrow(CalendarError);
      expect(() => yearCountEnvelope(id, 'era', 1.5)).toThrow(CalendarError);
      expect(() => yearCountEnvelope(id, 'age', -1)).toThrow(CalendarError);
      expect(yearCountEnvelope(id, 'age', 0).lower).toBe(String(-SECONDS_PER_DAY));
    }
  });

  it('is a valid exclusive window of canonical seconds', () => {
    const envelope = yearCountEnvelope('julian', 'age', 40);
    expect(envelope).toMatchObject({ lowerInclusive: false, upperInclusive: false });
    expect(envelope.lower).toMatch(/^-?\d+$/);
  });
});

describe('the lunar-age row of plan section 14.1', () => {
  const instantsPerDay = BigInt(SECONDS_PER_DAY);

  /** The death window of "died at 63" for a birth window: the birth window shifted by the envelope. */
  function deathWindow(birth: AxisWindow, envelope: AxisWindow) {
    if (
      birth.lower === null ||
      birth.upper === null ||
      envelope.lower === null ||
      envelope.upper === null
    ) {
      throw new Error('bounded windows only');
    }
    return {
      lower: BigInt(birth.lower) + BigInt(envelope.lower),
      upper: BigInt(birth.upper) + BigInt(envelope.upper),
    };
  }

  /** Every exact death instant of someone aged 63 at death, for each birth day of the window. */
  function exactDeaths(id: CalendarId, birth: AxisWindow, years: number) {
    const first = floorDay(birth.lower ?? '0');
    const last = floorDay(birth.upper ?? '0') - 1;
    let earliest = BigInt(Number.MAX_SAFE_INTEGER);
    let latest = BigInt(Number.MIN_SAFE_INTEGER);
    for (let birthDay = first; birthDay <= last; birthDay += 1) {
      const born = BigInt(birthDay);
      const aged = exactElapsed(id, birthDay, years).map(
        (exact) => (born + BigInt(exact)) * instantsPerDay,
      );
      const next = exactElapsed(id, birthDay, years + 1).map(
        (exact) => (born + BigInt(exact)) * instantsPerDay,
      );
      earliest = [earliest, ...aged].reduce((a, b) => (a < b ? a : b));
      latest = [latest, ...next].reduce((a, b) => (a > b ? a : b));
    }
    return { earliest, latest };
  }

  it.each([
    ['hijri', { precision: 'day', year: 100, month: 3, day: 12 }],
    ['hijri', { precision: 'month', year: 100, month: 12 }],
    ['hijri', { precision: 'year', year: 100 }],
    ['gregorian', { precision: 'day', year: 570, month: 4, day: 20 }],
    ['gregorian', { precision: 'year', year: 570 }],
    ['julian', { precision: 'month', year: -44, month: 2 }],
    ['julian', { precision: 'year', year: 1100 }],
  ] as const)('%s, born %j: the death window holds every exact death', (id, birthDate) => {
    const birth = getCalendar(id).toAxis(birthDate);
    const envelope = yearCountEnvelope(id, 'age', 63);
    const death = deathWindow(birth, envelope);
    const exact = exactDeaths(id, birth, 63);

    // Never narrower: every exact death instant is strictly inside.
    expect(death.lower).toBeLessThan(exact.earliest);
    expect(death.upper).toBeGreaterThanOrEqual(exact.latest);

    // Wider by a few days only: the day between minElapsed and maxElapsed, the instant day at
    // each end, and for Hijri the tolerance. Never a week more at either end.
    const days = (seconds: bigint) => Number(seconds / instantsPerDay);
    const slack = id === 'hijri' ? 7 : 4;
    expect(days(exact.earliest - death.lower)).toBeLessThanOrEqual(slack);
    expect(days(death.upper - exact.latest)).toBeLessThanOrEqual(slack);
  });
});

describe('elapsedToYears: rounds outward', () => {
  /** The window of every elapsed time two instants may have when their days are `apart` apart. */
  const betweenDays = (apart: number): AxisWindow => dayWindow(apart - 1, apart + 1);

  it('contains the true completed age of any exact pair of days', () => {
    for (const id of CALENDAR_IDS) {
      const plugin = getCalendar(id);
      const firstDay = id === 'hijri' ? hijriToDay(1, 1, 1) : TO_DAY[id](-5000, 1, 1);
      const lastDay = TO_DAY[id](id === 'hijri' ? 3000 : 5000, 12, 28);
      fc.assert(
        fc.property(fc.nat(), fc.integer({ min: 0, max: 130 * 366 }), (offset, later) => {
          const born = firstDay + (offset % (lastDay - firstDay + 1));
          const range = elapsedToYears(id, betweenDays(later));
          // The true age by each reading of the anniversary: the most whole years that fit.
          for (const reading of [0, 1]) {
            let age = 0;
            while (age < plugin.maxElapsedYears) {
              const readings = exactElapsed(id, born, age + 1);
              if ((readings[reading] ?? readings[0] ?? Number.NaN) > later) {
                break;
              }
              age += 1;
            }
            if (range.minYears > age || (range.maxYears !== null && range.maxYears < age)) {
              return false;
            }
          }
          return true;
        }),
        { numRuns: 500 },
      );
    }
  });

  it('includes N when reading back the envelope of N, in either form', () => {
    for (const id of CALENDAR_IDS) {
      for (let years = 0; years <= 130; years += 1) {
        const age = elapsedToYears(id, yearCountEnvelope(id, 'age', years));
        expect(age.minYears).toBeLessThanOrEqual(years);
        expect(age.maxYears).toBeGreaterThanOrEqual(years);
        if (years >= 1) {
          const era = elapsedToYears(id, yearCountEnvelope(id, 'era', years));
          expect(era.minYears).toBeLessThanOrEqual(years - 1);
          expect(era.maxYears).toBeGreaterThanOrEqual(years - 1);
        }
      }
    }
  });

  it('reads one exact elapsed time as the years it can be', () => {
    expect(elapsedToYears('gregorian', betweenDays(23_010))).toMatchObject({
      minYears: 62,
      maxYears: 63,
    });
    // 366 days on from the start is 1 year in every start that has a leap day, 0 or 1 otherwise.
    expect(elapsedToYears('gregorian', betweenDays(366))).toMatchObject({
      minYears: 0,
      maxYears: 1,
    });
    expect(elapsedToYears('julian', betweenDays(10_000))).toMatchObject({
      minYears: 27,
      maxYears: 27,
    });
  });

  it('turns a side with no limit into 0 or null, and never invents a number', () => {
    const any = { lower: null, lowerInclusive: false, upper: null, upperInclusive: false };
    expect(elapsedToYears('hijri', any)).toEqual({
      minYears: 0,
      maxYears: null,
      label: 'an unknown number of lunar years',
    });
    const open = elapsedToYears('gregorian', { ...dayWindow(8_500, 0), upper: null });
    expect(open).toEqual({ minYears: 23, maxYears: null, label: 'at least 23 solar years' });
    const unboundedBelow = elapsedToYears('gregorian', { ...dayWindow(0, 9_500), lower: null });
    expect(unboundedBelow.minYears).toBe(0);
    expect(unboundedBelow.maxYears).toBe(26);
    const negative = elapsedToYears('gregorian', dayWindow(-9_000, 400));
    expect(negative).toMatchObject({ minYears: 0, maxYears: 1 });
  });

  it('words the range', () => {
    expect(elapsedToYears('gregorian', dayWindow(8_500, 9_500)).label).toBe(
      'between 23 and 26 solar years',
    );
    expect(elapsedToYears('hijri', dayWindow(-1, 1)).label).toBe('0 lunar years');
    const one = elapsedToYears('julian', dayWindow(365, 366));
    expect(one.label).toBe('between 0 and 1 solar years');
    expect(elapsedToYears('hijri', yearCountEnvelope('hijri', 'age', 1)).label).toBe(
      'between 0 and 2 lunar years',
    );
  });

  it('is never narrower than the window it reads: a wider window gives a wider range', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 40_000 }),
        fc.integer({ min: 1, max: 500 }),
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 500 }),
        (from, width, extraBefore, extraAfter) => {
          const narrow = elapsedToYears('hijri', dayWindow(from, from + width));
          const wide = elapsedToYears(
            'hijri',
            dayWindow(from - extraBefore, from + width + extraAfter),
          );
          return (
            wide.minYears <= narrow.minYears &&
            narrow.maxYears !== null &&
            wide.maxYears !== null &&
            wide.maxYears >= narrow.maxYears
          );
        },
      ),
    );
  });

  it('rejects an invalid window, one before 0, and one beyond the supported years', () => {
    expect(() =>
      elapsedToYears('gregorian', {
        lower: '5',
        lowerInclusive: true,
        upper: '1',
        upperInclusive: true,
      }),
    ).toThrow(CalendarError);
    expect(() => elapsedToYears('gregorian', dayWindow(-9, -3))).toThrow(CalendarError);
    expect(() =>
      elapsedToYears('hijri', { ...dayWindow(0, 0), lower: String(9_999 * 366 * SECONDS_PER_DAY) }),
    ).toThrow(CalendarError);
  });
});

describe('ageLabel', () => {
  it('words the years of an age in the kind of year the reader chose', () => {
    expect(ageLabel('lunar', { minYears: 63, maxYears: 63 })).toBe('63 lunar years');
    expect(ageLabel('solar', { minYears: 23, maxYears: 26 })).toBe('between 23 and 26 solar years');
    expect(ageLabel('lunar', { minYears: 23, maxYears: null })).toBe('at least 23 lunar years');
    expect(ageLabel('solar', { minYears: 0, maxYears: null })).toBe(
      'an unknown number of solar years',
    );
  });
});

describe('aboutYearsLabel', () => {
  it('is a label only, in lunar or solar years by calendar', () => {
    expect(aboutYearsLabel('hijri', 63)).toBe('About 63 lunar years');
    expect(aboutYearsLabel('gregorian', 40)).toBe('About 40 solar years');
    expect(aboutYearsLabel('julian', 1)).toBe('About 1 solar year');
    expect(() => aboutYearsLabel('hijri', -1)).toThrow(CalendarError);
    expect(() => aboutYearsLabel('hijri', 2.5)).toThrow(CalendarError);
  });
});

describe('solar plug-ins', () => {
  it('name their years solar and Hijri lunar', () => {
    expect(SOLAR.map((id) => getCalendar(id).yearKind)).toEqual(['solar', 'solar']);
    expect(getCalendar('hijri').yearKind).toBe('lunar');
  });
});

describe('ageYears', () => {
  it('reads one age in the years of the chosen type: lunar years pass faster than solar', () => {
    const age = yearCountEnvelope('hijri', 'age', 53);
    const lunar = ageYears(age, 'lunar');
    const solar = ageYears(age, 'solar');
    expect(lunar).toEqual({ minYears: 52, maxYears: 54 });
    expect(solar).toEqual({ minYears: 51, maxYears: 52 });
  });

  it('has no reading of an age before birth, instead of failing', () => {
    const before = {
      lower: '-900000',
      lowerInclusive: true,
      upper: '-800000',
      upperInclusive: true,
    };
    expect(ageYears(before, 'lunar')).toBeNull();
  });
});
