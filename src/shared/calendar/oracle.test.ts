import { describe, expect, it } from 'vitest';

import { getCalendar } from './calendars';
import { ceBucketOf } from './ce-display';
import type { CalendarId, DayBucket } from './types';

/**
 * Known day numbers (days since 1970-01-01, proleptic Gregorian) from sources other than this
 * module. Axis day = Rata Die - 719163 (RD 719163 is 1970-01-01, RD 1 is Gregorian 0001-01-01).
 *
 * Sources, each cross-checked against the others while writing this table:
 * - PY: Python `datetime.date(y, m, d).toordinal() - 719163` (Gregorian, years 1 to 9999).
 * - CC: Calendrical Calculations (Reingold and Dershowitz), `fixed-from-gregorian` and
 *   `fixed-from-julian`; the Julian epoch is RD -1 (Julian 1 January 1 CE = Gregorian 30
 *   December 1 BCE).
 * - JD: the Julian Day Number from Meeus, Astronomical Algorithms ch. 7, minus 2440588 (the
 *   JDN of 1970-01-01). JD 0 is 1 January 4713 BCE Julian = 24 November 4714 BCE Gregorian.
 * - ADR: docs/adr/0003-coordinates-and-ranges.md (1 Muharram 1 AH = Julian 16 July 622).
 * - 400/4: the Gregorian calendar repeats every 146097 days (400 years), the Julian every
 *   1461 days (4 years), so year -9999 is year 1 shifted back by 25 or 2500 whole cycles.
 */
interface OracleRow {
  readonly calendar: CalendarId;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly axisDay: number;
  readonly source: string;
}

const g = (
  year: number,
  month: number,
  day: number,
  axisDay: number,
  source: string,
): OracleRow => ({
  calendar: 'gregorian',
  year,
  month,
  day,
  axisDay,
  source,
});
const j = (
  year: number,
  month: number,
  day: number,
  axisDay: number,
  source: string,
): OracleRow => ({
  calendar: 'julian',
  year,
  month,
  day,
  axisDay,
  source,
});

const ORACLE: readonly OracleRow[] = [
  // Gregorian, years 1 to 9999.
  g(1970, 1, 1, 0, 'PY: the epoch'),
  g(1, 1, 1, -719162, 'PY / CC: RD 1'),
  g(1, 12, 31, -718798, 'PY'),
  g(622, 7, 19, -492148, 'PY; ADR 0003: 1 Muharram 1 AH'),
  g(1250, 3, 5, -262911, 'PY'),
  g(1582, 10, 14, -141428, 'PY: proleptic day before the switch'),
  g(1582, 10, 15, -141427, 'PY: first Gregorian day of the CE convention'),
  g(1600, 2, 29, -135081, 'PY: leap (divisible by 400)'),
  g(1700, 2, 28, -98557, 'PY: 1700 is not leap'),
  g(1700, 3, 1, -98556, 'PY: day after 28 February 1700'),
  g(1900, 2, 28, -25509, 'PY: 1900 is not leap'),
  g(1900, 3, 1, -25508, 'PY'),
  g(2000, 2, 29, 11016, 'PY: leap'),
  g(2024, 2, 29, 19782, 'PY: leap'),
  g(2100, 3, 1, 47541, 'PY: 2100 is not leap'),
  g(9999, 12, 31, 2932896, 'PY: last supported day'),
  // Gregorian, before year 1: astronomical years.
  g(0, 12, 31, -719163, 'CC: RD 0, the day before RD 1 (31 December 1 BCE)'),
  g(0, 2, 29, -719469, 'CC: year 0 (1 BCE) is a Gregorian leap year'),
  g(0, 1, 1, -719528, 'CC / JD'),
  g(-1, 12, 31, -719529, 'CC / JD: 31 December 2 BCE'),
  g(-4, 2, 29, -720930, 'CC / JD: 5 BCE is leap'),
  g(-100, 2, 28, -755994, 'CC / JD: year -100 is not leap'),
  g(-100, 3, 1, -755993, 'CC / JD'),
  g(-400, 2, 29, -865566, 'CC / JD: divisible by 400'),
  g(-4713, 11, 24, -2440588, 'JD 0: 24 November 4714 BCE Gregorian'),
  g(-9999, 1, 1, -4371587, '400/4: year 1 less 25 cycles; CC'),
  // Julian.
  j(-4712, 1, 1, -2440588, 'JD 0: 1 January 4713 BCE Julian'),
  j(-44, 1, 1, -735601, 'JD 1704987: 1 January 45 BCE, the first day of the Julian calendar'),
  j(-43, 3, 15, -735162, 'JD 1705426: the Ides of March, 44 BCE'),
  j(0, 2, 29, -719471, 'CC / JD: year 0 (1 BCE) is a Julian leap year'),
  j(0, 12, 31, -719165, 'CC / JD'),
  j(1, 1, 1, -719164, 'CC: RD -1, the Julian epoch (Gregorian 30 December 1 BCE)'),
  j(200, 2, 28, -646422, 'CC / JD'),
  j(200, 3, 1, -646420, 'CC / JD: 29 February 200 sits between (Julian leap, Gregorian not)'),
  j(622, 7, 16, -492148, 'ADR 0003: 1 Muharram 1 AH is Julian 16 July 622'),
  j(1250, 3, 5, -262904, 'CC / JD'),
  j(1500, 2, 29, -171596, 'CC / JD'),
  j(1582, 10, 4, -141428, 'CC / JD: the last Julian day of the CE convention'),
  j(1700, 2, 29, -98546, 'CC / JD: leap in the Julian calendar only'),
  j(1900, 2, 29, -25496, 'CC / JD: leap in the Julian calendar only'),
  j(1900, 3, 1, -25495, 'CC / JD'),
  j(1969, 12, 19, 0, 'the epoch: 13 days behind Gregorian in the 20th century'),
  j(2000, 1, 1, 10970, 'PY: Gregorian 1 January 2000 is day 10957, plus 13 days'),
  j(9999, 12, 31, 2932969, 'CC / JD'),
  j(-9999, 1, 1, -4371664, '400/4: Julian 1 January 1 less 2500 cycles; CC'),
];

describe('calendar oracle', () => {
  it.each(ORACLE)('$calendar $year-$month-$day is axis day $axisDay ($source)', (row) => {
    const calendar = getCalendar(row.calendar);
    const bucket = { precision: 'day', year: row.year, month: row.month, day: row.day } as const;
    expect(calendar.validate(bucket)).toEqual({ ok: true });
    expect(calendar.toAxis(bucket)).toEqual({
      lower: String(row.axisDay * 86_400),
      lowerInclusive: true,
      upper: String((row.axisDay + 1) * 86_400),
      upperInclusive: false,
    });
    const date: DayBucket = { precision: 'day', year: row.year, month: row.month, day: row.day };
    expect(calendar.fromDay(row.axisDay)).toEqual(date);
  });

  it('puts the Julian and Gregorian dates of the 1582 switch on consecutive days', () => {
    const julianLast = getCalendar('julian').toAxis({
      precision: 'day',
      year: 1582,
      month: 10,
      day: 4,
    });
    const gregorianFirst = getCalendar('gregorian').toAxis({
      precision: 'day',
      year: 1582,
      month: 10,
      day: 15,
    });
    expect(julianLast.upper).toBe(gregorianFirst.lower);
  });

  it('matches the ADR 0003 example: 1 Muharram 1 AH is [-42521587200, -42521500800)', () => {
    expect(
      getCalendar('gregorian').toAxis({ precision: 'day', year: 622, month: 7, day: 19 }),
    ).toEqual({
      lower: '-42521587200',
      lowerInclusive: true,
      upper: '-42521500800',
      upperInclusive: false,
    });
    expect(
      getCalendar('julian').toAxis({ precision: 'day', year: 622, month: 7, day: 16 }).lower,
    ).toBe('-42521587200');
  });

  it('shows the CE convention across the switch', () => {
    expect(ceBucketOf(-141428, 'day')).toEqual({ precision: 'day', year: 1582, month: 10, day: 4 });
    expect(ceBucketOf(-141427, 'day')).toEqual({
      precision: 'day',
      year: 1582,
      month: 10,
      day: 15,
    });
  });
});
