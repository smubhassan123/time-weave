import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { getCalendar, isCalendarId } from './calendars';
import { CalendarError } from './errors';
import { HIJRI_DAY_TOLERANCE, hijriDualLabel, hijriToDay, isHijriLeapYear } from './hijri';
import { labelNormalizedDate, normalizeDate, endedOn } from './normalize';
import type { DateInput } from './normalize';
import { MAX_YEAR } from './types';
import type { Bucket, DayBucket } from './types';

const hijri = getCalendar('hijri');
const gregorian = getCalendar('gregorian');
const julian = getCalendar('julian');

const DAY = 86_400;

const day = (year: number, month: number, d: number): DayBucket => ({
  precision: 'day',
  year,
  month,
  day: d,
});

/** Seconds on the axis of the start of a day number. */
const seconds = (axisDay: number): string => String(axisDay * DAY);

/**
 * Hijri to Gregorian pairs of the tabular civil calendar (epoch Julian 16 July 622), worked out
 * outside this module: the Reingold and Dershowitz formula
 * `RD = d + 29(m-1) + floor(m/2) + 354(y-1) + floor((3+11y)/30) + 227014` (RD 227015 is
 * Gregorian 622-07-19), the Gregorian date from Python's `date.fromordinal(RD)`, and the axis
 * day as `RD - 719163`. The epoch's weekday is a Friday, as the civil epoch should be. The
 * Gregorian columns are checked against the Gregorian plug-in, itself tested by `oracle.test.ts`.
 */
interface OracleRow {
  readonly hijri: readonly [year: number, month: number, day: number];
  readonly gregorian: readonly [year: number, month: number, day: number];
  readonly axisDay: number;
  readonly note: string;
}

const row = (
  hijriDate: OracleRow['hijri'],
  gregorianDate: OracleRow['gregorian'],
  axisDay: number,
  note: string,
): OracleRow => ({ hijri: hijriDate, gregorian: gregorianDate, axisDay, note });

const ORACLE: readonly OracleRow[] = [
  row([1, 1, 1], [622, 7, 19], -492_148, 'the epoch, Julian 16 July 622 (ADR 0003), a Friday'),
  row([1, 1, 30], [622, 8, 17], -492_119, 'last day of a 30-day month'),
  row([1, 2, 1], [622, 8, 18], -492_118, 'first day after a 30-day month'),
  row([1, 12, 29], [623, 7, 7], -491_795, 'last day of year 1 (a common year)'),
  row([2, 1, 1], [623, 7, 8], -491_794, 'year 2 starts the day after 29 Dhū al-Ḥijjah of year 1'),
  row([2, 12, 29], [624, 6, 25], -491_441, 'year 2 is a leap year: 29 Dhū al-Ḥijjah is not last'),
  row([2, 12, 30], [624, 6, 26], -491_440, 'the leap day, 30 Dhū al-Ḥijjah 2 AH'),
  row([3, 1, 1], [624, 6, 27], -491_439, '3 AH starts the day after the leap day'),
  row([3, 3, 12], [624, 9, 5], -491_369, '12 Rabīʿ I 3 AH'),
  row([3, 10, 1], [625, 3, 20], -491_173, 'Shawwāl 3 AH'),
  row([3, 10, 29], [625, 4, 17], -491_145, 'an even month has 29 days'),
  row([3, 12, 29], [625, 6, 15], -491_086, 'last day of 3 AH'),
  row([4, 1, 1], [625, 6, 16], -491_085, '4 AH'),
  row([10, 1, 1], [631, 4, 12], -488_959, 'year 10 (a leap year)'),
  row([30, 12, 29], [651, 8, 26], -481_518, 'last day of the 30-year cycle (year 30 is common)'),
  row([31, 1, 1], [651, 8, 27], -481_517, 'the second cycle starts'),
  row([1000, 1, 1], [1591, 10, 19], -138_136, '1000 AH'),
  row([1400, 1, 1], [1979, 11, 21], 3611, '1400 AH began 21 November 1979 in the tabular calendar'),
  row([1445, 1, 1], [2023, 7, 19], 19_557, '1445 AH (a leap year)'),
  row([1445, 12, 30], [2024, 7, 7], 19_911, 'the leap day of 1445 AH'),
  row([1446, 1, 1], [2024, 7, 8], 19_912, '1446 AH'),
];

describe('Hijri registry', () => {
  it('is registered with a versioned policy', () => {
    expect(isCalendarId('hijri')).toBe(true);
    expect(hijri.id).toBe('hijri');
    expect(hijri.policyVersion).toBe('hijri-v1');
    expect(HIJRI_DAY_TOLERANCE).toBe(2);
  });
});

describe('Hijri oracle', () => {
  it.each(ORACLE)('$hijri is axis day $axisDay ($note)', (entry) => {
    const [year, month, d] = entry.hijri;
    const [gy, gm, gd] = entry.gregorian;
    expect(hijriToDay(year, month, d)).toBe(entry.axisDay);
    expect(hijri.fromDay(entry.axisDay)).toEqual(day(year, month, d));
    expect(gregorian.toAxis(day(gy, gm, gd)).lower).toBe(seconds(entry.axisDay));
    expect(hijri.validate(day(year, month, d))).toEqual({ ok: true });
  });

  it('puts the epoch on Julian 16 July 622, a Friday', () => {
    expect(julian.toAxis(day(622, 7, 16)).lower).toBe(seconds(-492_148));
    expect(((-492_148 % 7) + 7 + 3) % 7).toBe(4);
  });

  it('follows the 30-year leap pattern', () => {
    const leap = Array.from({ length: 30 }, (_, i) => i + 1).filter(isHijriLeapYear);
    expect(leap).toEqual([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29]);
    expect(isHijriLeapYear(1445)).toBe(true);
    expect(isHijriLeapYear(1446)).toBe(false);
    expect(isHijriLeapYear(30)).toBe(false);
  });

  it('has 30 Dhū al-Ḥijjah only in a leap year', () => {
    expect(hijri.validate(day(2, 12, 30))).toEqual({ ok: true });
    expect(hijri.validate(day(1, 12, 30)).ok).toBe(false);
    expect(hijri.validate(day(30, 12, 30)).ok).toBe(false);
  });

  it('gives years 354 days, or 355 in a leap year, and 10631 days in 30 years', () => {
    for (let year = 1; year <= 60; year++) {
      const length = hijriToDay(year + 1, 1, 1) - hijriToDay(year, 1, 1);
      expect(length).toBe(isHijriLeapYear(year) ? 355 : 354);
    }
    expect(hijriToDay(31, 1, 1) - hijriToDay(1, 1, 1)).toBe(10_631);
  });
});

describe('Hijri properties', () => {
  const lastDay = hijriToDay(MAX_YEAR, 12, 29);
  const dayNumber = fc.integer({ min: -492_148, max: lastDay });

  it('round-trips every day through its Hijri date', () => {
    fc.assert(
      fc.property(dayNumber, (n) => {
        const date = hijri.fromDay(n);
        expect(hijri.validate(date)).toEqual({ ok: true });
        expect(hijriToDay(date.year, date.month, date.day)).toBe(n);
      }),
    );
  });

  it('steps one day at a time: the next day or the first of the next month', () => {
    fc.assert(
      fc.property(dayNumber, (n) => {
        const today = hijri.fromDay(n);
        const tomorrow = hijri.fromDay(n + 1);
        const sameMonth = day(today.year, today.month, today.day + 1);
        const nextMonth =
          today.month === 12 ? day(today.year + 1, 1, 1) : day(today.year, today.month + 1, 1);
        expect([sameMonth, nextMonth]).toContainEqual(tomorrow);
        if (tomorrow.day !== 1) {
          expect(tomorrow).toEqual(sameMonth);
        }
      }),
    );
  });

  it('gives each month the length of the rule: odd 30, even 29, the last 30 in a leap year', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_YEAR - 1 }),
        fc.integer({ min: 1, max: 12 }),
        (year, month) => {
          const next = month === 12 ? hijriToDay(year + 1, 1, 1) : hijriToDay(year, month + 1, 1);
          const length = next - hijriToDay(year, month, 1);
          const expected =
            month === 12 ? (isHijriLeapYear(year) ? 30 : 29) : month % 2 === 1 ? 30 : 29;
          expect(length).toBe(expected);
          expect(hijri.validate(day(year, month, expected))).toEqual({ ok: true });
          expect(hijri.validate(day(year, month, expected + 1)).ok).toBe(false);
        },
      ),
    );
  });

  it('widens every day by exactly the tolerance', () => {
    fc.assert(
      fc.property(dayNumber, (n) => {
        const window = hijri.toAxis(hijri.fromDay(n));
        expect(window).toEqual({
          lower: seconds(n - HIJRI_DAY_TOLERANCE),
          lowerInclusive: true,
          upper: seconds(n + 1 + HIJRI_DAY_TOLERANCE),
          upperInclusive: false,
        });
      }),
    );
  });
});

describe('Hijri validation', () => {
  it('has no year before 1 AH', () => {
    for (const year of [0, -1, -622]) {
      for (const bucket of [
        { precision: 'year', year },
        { precision: 'month', year, month: 1 },
        day(year, 1, 1),
      ] satisfies Bucket[]) {
        expect(hijri.validate(bucket)).toEqual({ ok: false, reason: 'A Hijri year is at least 1' });
        expect(() => hijri.toAxis(bucket)).toThrow(CalendarError);
      }
    }
  });

  it('rejects non-integers, month 0 or 13, day 0, and years past 9999', () => {
    const bad: Bucket[] = [
      { precision: 'year', year: 1.5 },
      { precision: 'year', year: MAX_YEAR + 1 },
      { precision: 'month', year: 3, month: 0 },
      { precision: 'month', year: 3, month: 13 },
      { precision: 'month', year: 3, month: 2.5 },
      day(3, 1, 0),
      day(3, 1, 31),
      day(3, 2, 30),
      day(3, 12, 30),
      day(3, 1, 1.5),
    ];
    for (const bucket of bad) {
      expect(hijri.validate(bucket).ok).toBe(false);
      expect(() => hijri.toAxis(bucket)).toThrow(CalendarError);
    }
    expect(hijri.validate({ precision: 'year', year: MAX_YEAR })).toEqual({ ok: true });
  });

  it('names the month in a day error', () => {
    expect(hijri.validate(day(3, 2, 30))).toEqual({
      ok: false,
      reason: 'Day must be a whole number from 1 to 29 for Ṣafar 3 AH',
    });
  });

  it('throws for a day before 1 Muḥarram 1 AH', () => {
    expect(() => hijri.fromDay(-492_149)).toThrow(CalendarError);
    expect(() => hijri.fromDay(-4_000_000)).toThrow(CalendarError);
    expect(hijri.fromDay(-492_148)).toEqual(day(1, 1, 1));
  });
});

describe('Hijri tolerance (plan section 5.3)', () => {
  it('widens a day by exactly two days either side: a window five days wide', () => {
    const window = hijri.toAxis(day(3, 3, 12));
    expect(window).toEqual({
      lower: seconds(-491_369 - 2),
      lowerInclusive: true,
      upper: seconds(-491_369 + 1 + 2),
      upperInclusive: false,
    });
    expect(Number(window.upper) - Number(window.lower)).toBe(5 * DAY);
  });

  it('widens a month at both ends: Shawwāl 3 AH', () => {
    // 20 March to 17 April 625 (Gregorian), 29 days.
    expect(hijri.toAxis({ precision: 'month', year: 3, month: 10 })).toEqual({
      lower: seconds(-491_173 - 2),
      lowerInclusive: true,
      upper: seconds(-491_145 + 1 + 2),
      upperInclusive: false,
    });
  });

  it('widens a year at both ends: 3 AH', () => {
    // 27 June 624 to 15 June 625 (Gregorian), 354 days.
    expect(hijri.toAxis({ precision: 'year', year: 3 })).toEqual({
      lower: seconds(-491_439 - 2),
      lowerInclusive: true,
      upper: seconds(-491_086 + 1 + 2),
      upperInclusive: false,
    });
  });

  it('lets the window of 1 Muḥarram 1 AH reach before the epoch, though no date does', () => {
    expect(hijri.toAxis(day(1, 1, 1)).lower).toBe(seconds(-492_150));
  });
});

describe('Hijri labels', () => {
  it('shows the Hijri date in its own words, with the era', () => {
    expect(hijri.label(day(3, 3, 12))).toBe('12 Rabīʿ I 3 AH');
    expect(hijri.label({ precision: 'month', year: 3, month: 10 })).toBe('Shawwāl 3 AH');
    expect(hijri.label({ precision: 'year', year: 3 })).toBe('3 AH');
  });

  it('spells all twelve months', () => {
    const names = Array.from({ length: 12 }, (_, i) =>
      hijri.label({ precision: 'month', year: 1, month: i + 1 }).replace(' 1 AH', ''),
    );
    expect(names).toEqual([
      'Muḥarram',
      'Ṣafar',
      'Rabīʿ I',
      'Rabīʿ II',
      'Jumādā I',
      'Jumādā II',
      'Rajab',
      'Shaʿbān',
      'Ramaḍān',
      'Shawwāl',
      'Dhū al-Qaʿdah',
      'Dhū al-Ḥijjah',
    ]);
    expect(names[2]).toContain('ʿ');
  });

  it('adds the CE span of the widened window: 3 AH spans 624 and 625 CE', () => {
    expect(hijriDualLabel({ precision: 'year', year: 3 })).toBe('3 AH (624–625 CE)');
  });

  it('adds the CE months and days of the widened window, in the CE convention', () => {
    expect(hijriDualLabel({ precision: 'month', year: 3, month: 10 })).toBe(
      'Shawwāl 3 AH (March 625 CE – April 625 CE)',
    );
    // Gregorian 3 to 7 September 624 is Julian 31 August to 4 September.
    expect(hijriDualLabel(day(3, 3, 12))).toBe(
      '12 Rabīʿ I 3 AH (31 August 624 CE – 4 September 624 CE)',
    );
    expect(julian.toAxis(day(624, 8, 31)).lower).toBe(seconds(-491_369 - 2));
  });

  it('throws for an invalid bucket', () => {
    expect(() => hijriDualLabel({ precision: 'year', year: 0 })).toThrow(CalendarError);
  });
});

function hijriDate(
  year: number,
  month?: number,
  d?: number,
  extra: Partial<Extract<DateInput, { kind: 'date' }>> = {},
): DateInput {
  return {
    kind: 'date',
    date: {
      calendar: 'hijri',
      year,
      ...(month === undefined ? {} : { month }),
      ...(d === undefined ? {} : { day: d }),
    },
    text: 'the original wording',
    ...extra,
  };
}

describe('normalizeDate with Hijri dates', () => {
  it('turns a Hijri day into the widened arithmetic day', () => {
    expect(normalizeDate(hijriDate(3, 3, 12))).toEqual({
      kind: 'window',
      window: hijri.toAxis(day(3, 3, 12)),
      basis: 'known',
      policyVersions: ['hijri-v1'],
    });
  });

  it('turns a Hijri year into a window across two CE years', () => {
    const result = normalizeDate(hijriDate(3));
    expect(result).toEqual({
      kind: 'window',
      window: hijri.toAxis({ precision: 'year', year: 3 }),
      basis: 'known',
      policyVersions: ['hijri-v1'],
    });
    expect(labelNormalizedDate(result, 'year')).toBe('Sometime between 624 CE and 625 CE');
  });

  it('returns invalid, not pending, for an impossible date', () => {
    for (const input of [
      hijriDate(3, 2, 30),
      hijriDate(1, 12, 30),
      hijriDate(0),
      hijriDate(-5, 1, 1),
      hijriDate(3, 13),
      hijriDate(3, undefined, 5),
    ]) {
      expect(normalizeDate(input).kind).toBe('invalid');
    }
  });

  it('keeps approximate Hijri input free of bounds', () => {
    expect(normalizeDate(hijriDate(3, undefined, undefined, { approximate: true }))).toEqual({
      kind: 'approximate',
      label: 'Around 3 AH',
    });
  });

  it('widens a between window and an ended-on day by the tolerance', () => {
    const result = normalizeDate({
      kind: 'between',
      from: { calendar: 'hijri', year: 3, month: 3, day: 12 },
      to: { calendar: 'hijri', year: 3, month: 10 },
      text: 'x',
    });
    expect(result).toMatchObject({
      kind: 'window',
      basis: 'between',
      window: {
        lower: seconds(-491_369 - 2),
        upper: seconds(-491_145 + 1 + 2),
      },
    });
    expect(endedOn('hijri', day(3, 3, 12))).toEqual({
      lower: seconds(-491_369 - 2),
      lowerInclusive: false,
      upper: seconds(-491_369 + 1 + 2),
      upperInclusive: true,
    });
  });

  it('widens a year tolerance at both ends', () => {
    const result = normalizeDate(hijriDate(3, undefined, undefined, { toleranceYears: 1 }));
    expect(result).toMatchObject({
      kind: 'window',
      basis: 'tolerance',
      label: 'Around 3 AH (± 1 year)',
      window: {
        lower: hijri.toAxis({ precision: 'year', year: 2 }).lower,
        upper: hijri.toAxis({ precision: 'year', year: 4 }).upper,
      },
    });
    // There is no year 0 AH, so a tolerance that reaches it is invalid.
    expect(normalizeDate(hijriDate(1, undefined, undefined, { toleranceYears: 1 })).kind).toBe(
      'invalid',
    );
  });
});

describe('intercalation uncertain (plan section 5.3)', () => {
  const uncertain = { intercalationUncertain: true } as const;

  it('stays pending, with the original text and no window, without a tolerance', () => {
    for (const input of [
      hijriDate(3, 3, 12, uncertain),
      hijriDate(3, undefined, undefined, uncertain),
    ]) {
      expect(normalizeDate(input)).toEqual({ kind: 'pending', text: 'the original wording' });
    }
  });

  it('widens by exactly the chosen tolerance when given', () => {
    const result = normalizeDate(
      hijriDate(3, 3, 12, { ...uncertain, intercalationToleranceDays: 15 }),
    );
    expect(result).toEqual({
      kind: 'window',
      basis: 'intercalation',
      toleranceDays: 15,
      policyVersions: ['hijri-v1'],
      window: {
        lower: seconds(-491_369 - 15),
        lowerInclusive: true,
        upper: seconds(-491_369 + 1 + 15),
        upperInclusive: false,
      },
    });
    expect(labelNormalizedDate(result, 'day')).toBe(
      'Sometime between 18 August 624 CE and 17 September 624 CE',
    );
  });

  it('accepts the policy tolerance itself and widens a month or year the same way', () => {
    const month = normalizeDate(
      hijriDate(3, 10, undefined, { ...uncertain, intercalationToleranceDays: 2 }),
    );
    expect(month).toMatchObject({
      kind: 'window',
      window: hijri.toAxis({ precision: 'month', year: 3, month: 10 }),
    });
    const year = normalizeDate(
      hijriDate(3, undefined, undefined, { ...uncertain, intercalationToleranceDays: 30 }),
    );
    expect(year).toMatchObject({
      kind: 'window',
      window: { lower: seconds(-491_439 - 30), upper: seconds(-491_086 + 1 + 30) },
    });
  });

  it('never narrows the default: a tolerance below the policy tolerance is invalid', () => {
    for (const days of [1, 0, -3, 2.5, Number.NaN]) {
      expect(
        normalizeDate(hijriDate(3, 3, 12, { ...uncertain, intercalationToleranceDays: days })).kind,
      ).toBe('invalid');
    }
  });

  it('is pending when combined with a year tolerance, never combining the two', () => {
    expect(
      normalizeDate(
        hijriDate(3, undefined, undefined, {
          ...uncertain,
          toleranceYears: 1,
          intercalationToleranceDays: 10,
        }),
      ),
    ).toEqual({ kind: 'pending', text: 'the original wording' });
  });

  it('stays approximate, with no bounds, when marked approximate', () => {
    expect(
      normalizeDate(
        hijriDate(3, undefined, undefined, {
          ...uncertain,
          approximate: true,
          intercalationToleranceDays: 10,
        }),
      ),
    ).toEqual({ kind: 'approximate', label: 'Around 3 AH' });
  });

  it('is invalid on other calendars, or with a tolerance but no flag', () => {
    const julianInput: DateInput = {
      kind: 'date',
      date: { calendar: 'julian', year: 3 },
      text: 'x',
      ...uncertain,
    };
    expect(normalizeDate(julianInput)).toEqual({
      kind: 'invalid',
      reason: 'Intercalation applies only to Hijri dates',
    });
    expect(normalizeDate(hijriDate(3, 3, 12, { intercalationToleranceDays: 10 })).kind).toBe(
      'invalid',
    );
    expect(normalizeDate(hijriDate(3, 3, 12, { intercalationUncertain: false })).kind).toBe(
      'window',
    );
  });

  it('still rejects an impossible date', () => {
    expect(normalizeDate(hijriDate(3, 2, 30, uncertain)).kind).toBe('invalid');
  });
});
