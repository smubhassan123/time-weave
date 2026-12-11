import { describe, expect, it } from 'vitest';

import { dayToAxisValue } from './axis';
import { getCalendar } from './calendars';
import { CE_LEGEND, ceLabelOfDay } from './ce-display';
import { CalendarError } from './errors';
import {
  afterVerb,
  isOneDay,
  labelDateYears,
  labelEventYears,
  labelDates,
  labelHijriWindow,
  labelWindow,
  labelYearEdges,
  labelYears,
} from './labels';
import type { AxisWindow, Bucket, CalendarId, Precision } from './types';
import { readYear } from './year-window';

const julian = getCalendar('julian');
const gregorian = getCalendar('gregorian');

const julianDay = (year: number, month: number, day: number): Bucket => ({
  precision: 'day',
  year,
  month,
  day,
});

/** Midnight at the start of a Julian day. */
function julianStart(year: number, month: number, day: number): string {
  return julian.toAxis(julianDay(year, month, day)).lower ?? '0';
}

function window(
  lower: string | null,
  lowerInclusive: boolean,
  upper: string | null,
  upperInclusive: boolean,
): AxisWindow {
  return { lower, lowerInclusive, upper, upperInclusive };
}

function label(id: CalendarId, bucket: Bucket, precision: Precision): string {
  return labelWindow(getCalendar(id).toAxis(bucket), precision);
}

describe('CE convention', () => {
  it('has a legend that says where the calendars change', () => {
    expect(CE_LEGEND).toBe(
      'CE dates are Julian before 15 October 1582 and Gregorian from then on.',
    );
  });

  it('labels an axis day in Julian before the switch and Gregorian from then on', () => {
    const lastJulian = gregorian.toAxis({ precision: 'day', year: 1582, month: 10, day: 15 }).lower;
    expect(Number(lastJulian) / 86_400).toBe(-141_427);
    expect(ceLabelOfDay(-141_428)).toBe('4 October 1582 CE');
    expect(ceLabelOfDay(-141_427)).toBe('15 October 1582 CE');
    expect(ceLabelOfDay(-141_427, 'month')).toBe('October 1582 CE');
    expect(ceLabelOfDay(-141_427, 'year')).toBe('1582 CE');
  });

  it('shows a proleptic Gregorian date before the switch as the Julian date it falls on', () => {
    // Gregorian 5 March 1250 is Julian 26 February 1250: the gap is 7 days from 1 March 1100 to 1300.
    expect(
      ceLabelOfDay(
        Number(gregorian.toAxis({ precision: 'day', year: 1250, month: 3, day: 5 }).lower) / 86_400,
      ),
    ).toBe('26 February 1250 CE');
    // And the Gregorian date is itself after the switch.
    expect(ceLabelOfDay(0)).toBe('1 January 1970 CE');
  });

  it('counts BCE years from 1 BCE with the era always shown', () => {
    expect(ceLabelOfDay(-719_530)).toBe('1 January 1 BCE');
    expect(ceLabelOfDay(-719_530, 'year')).toBe('1 BCE');
    expect(label('julian', { precision: 'year', year: -1 }, 'year')).toBe('In 2 BCE');
    expect(label('julian', { precision: 'year', year: 1 }, 'year')).toBe('In 1 CE');
  });
});

describe('labelWindow: one bucket and exact instants', () => {
  it('says "In ..." for a window equal to one bucket, at its own precision', () => {
    expect(label('julian', julianDay(1250, 3, 5), 'day')).toBe('In 5 March 1250 CE');
    expect(label('julian', { precision: 'month', year: 1250, month: 3 }, 'month')).toBe(
      'In March 1250 CE',
    );
    expect(label('julian', { precision: 'year', year: 1250 }, 'year')).toBe('In 1250 CE');
  });

  it('keeps a coarser display precision coarse and never invents a finer one', () => {
    expect(label('julian', julianDay(1250, 3, 5), 'month')).toBe('In March 1250 CE');
    expect(label('julian', julianDay(1250, 3, 5), 'year')).toBe('In 1250 CE');
    expect(label('julian', { precision: 'year', year: 1250 }, 'month')).toBe(
      'Sometime between January 1250 CE and December 1250 CE',
    );
    expect(label('julian', { precision: 'year', year: 1250 }, 'day')).toBe(
      'Sometime between 1 January 1250 CE and 31 December 1250 CE',
    );
  });

  it('shows an exact instant as the date at the display precision', () => {
    const t = julianStart(1250, 3, 5);
    const instant = window(t, true, t, true);
    expect(labelWindow(instant, 'day')).toBe('5 March 1250 CE');
    expect(labelWindow(instant, 'month')).toBe('March 1250 CE');
    expect(labelWindow(instant, 'year')).toBe('1250 CE');
  });
});

describe('labelWindow: bounded windows', () => {
  const march1 = julianStart(1250, 3, 1);
  const march6 = julianStart(1250, 3, 6);

  it('shows an exclusive upper bound on a boundary as the last included bucket', () => {
    expect(labelWindow(window(march1, true, march6, false), 'day')).toBe(
      'Sometime between 1 March 1250 CE and 5 March 1250 CE',
    );
  });

  it('shows an inclusive upper bound on a boundary as that bucket', () => {
    expect(labelWindow(window(march1, true, march6, true), 'day')).toBe(
      'Sometime between 1 March 1250 CE and 6 March 1250 CE',
    );
  });

  it('shows an exclusive lower bound on a boundary as the bucket it starts', () => {
    expect(labelWindow(window(march1, false, march6, false), 'day')).toBe(
      'Sometime between 1 March 1250 CE and 5 March 1250 CE',
    );
  });

  it('rounds outward to the display precision', () => {
    const march20 = julianStart(1250, 3, 20);
    const april5 = julianStart(1250, 4, 5);
    expect(labelWindow(window(march20, true, april5, false), 'month')).toBe(
      'Sometime between March 1250 CE and April 1250 CE',
    );
    expect(labelWindow(window(march20, true, april5, false), 'year')).toBe('In 1250 CE');
    expect(labelWindow(window(march1, true, march6, false), 'month')).toBe('In March 1250 CE');
  });

  it('rounds a mid-day bound outward, never claiming a narrower window', () => {
    const noon = (day: string): string => String(Number(day) + 43_200);
    expect(labelWindow(window(noon(march1), true, noon(march6), true), 'day')).toBe(
      'Sometime between 1 March 1250 CE and 6 March 1250 CE',
    );
    expect(labelWindow(window(noon(march1), false, noon(march6), false), 'day')).toBe(
      'Sometime between 1 March 1250 CE and 6 March 1250 CE',
    );
  });

  it('reads fractional bounds exactly', () => {
    expect(labelWindow(window('0.5', true, '172800.5', false), 'day')).toBe(
      'Sometime between 1 January 1970 CE and 3 January 1970 CE',
    );
    expect(labelWindow(window('-0.5', true, '0', true), 'day')).toBe(
      'Sometime between 31 December 1969 CE and 1 January 1970 CE',
    );
  });

  it('keeps 1582 one year and October 1582 one month across the switch', () => {
    const julianOctober = julian.toAxis({ precision: 'month', year: 1582, month: 10 });
    const lowerOctober = julianOctober.lower;
    const nov1 = gregorian.toAxis({ precision: 'month', year: 1582, month: 11 }).lower;
    expect(labelWindow(window(lowerOctober, true, nov1, false), 'month')).toBe(
      'In October 1582 CE',
    );
    expect(labelWindow(window(lowerOctober, true, nov1, false), 'day')).toBe(
      'Sometime between 1 October 1582 CE and 31 October 1582 CE',
    );
    const jan1583 = gregorian.toAxis({ precision: 'year', year: 1583 }).lower;
    const jan1582 = julian.toAxis({ precision: 'year', year: 1582 }).lower;
    expect(labelWindow(window(jan1582, true, jan1583, false), 'year')).toBe('In 1582 CE');
  });
});

describe('labelWindow: open windows', () => {
  const march6 = julianStart(1250, 3, 6);

  it('says "After" for an exclusive lower bound on a boundary, the end of the bucket before', () => {
    expect(labelWindow(window(march6, false, null, false), 'day')).toBe('After 5 March 1250 CE');
    expect(labelWindow(window(march6, false, null, false), 'month')).toBe(
      'On or after March 1250 CE',
    );
  });

  it('says "On or after" for an inclusive lower bound', () => {
    expect(labelWindow(window(march6, true, null, false), 'day')).toBe(
      'On or after 6 March 1250 CE',
    );
  });

  it('says "Before" for an exclusive upper bound on a boundary', () => {
    expect(labelWindow(window(null, false, march6, false), 'day')).toBe('Before 6 March 1250 CE');
  });

  it('says "On or before" for an inclusive upper bound, or a bound inside a bucket', () => {
    expect(labelWindow(window(null, false, march6, true), 'day')).toBe(
      'On or before 6 March 1250 CE',
    );
    expect(labelWindow(window(null, false, String(Number(march6) + 3600), false), 'day')).toBe(
      'On or before 6 March 1250 CE',
    );
  });

  it('says a year-precision "After" and "Before" in years', () => {
    const jan1251 = julian.toAxis({ precision: 'year', year: 1251 }).lower;
    expect(labelWindow(window(jan1251, false, null, false), 'year')).toBe('After 1250 CE');
    expect(labelWindow(window(null, false, jan1251, false), 'year')).toBe('Before 1251 CE');
  });

  it('says "Date unknown" for no bounds at all', () => {
    expect(labelWindow(window(null, false, null, false), 'day')).toBe('Date unknown');
  });
});

describe('labelWindow: guards', () => {
  it('refuses an invalid window instead of guessing', () => {
    expect(() => labelWindow(window(null, true, '5', true), 'day')).toThrow(CalendarError);
    expect(() => labelWindow(window('6', true, '5', true), 'day')).toThrow(CalendarError);
  });

  it('never shows a midpoint: a wide window names only its two ends', () => {
    const text = labelWindow(
      window(dayToAxisValue(-300_000), true, dayToAxisValue(-200_000), false),
      'year',
    );
    expect(text).toMatch(/^Sometime between \d+ (CE|BCE) and \d+ (CE|BCE)$/);
  });
});

describe('isOneDay', () => {
  it('is true for an instant and for the window of one day', () => {
    expect(isOneDay(window('0', true, '0', true))).toBe(true);
    expect(isOneDay(julian.toAxis(julianDay(570, 4, 20)))).toBe(true);
  });

  it('is false for a window over two days or more, and for one with an open side', () => {
    const [first, second] = [julianStart(570, 4, 20), julianStart(570, 4, 22)];
    expect(isOneDay(window(first, true, second, false))).toBe(false);
    expect(isOneDay(window(first, true, second, true))).toBe(false);
    expect(isOneDay(window(first, true, null, false))).toBe(false);
    expect(isOneDay(window(null, false, second, false))).toBe(false);
  });

  it('puts an exclusive upper bound at midnight in the day before', () => {
    const [first, next] = [julianStart(570, 4, 20), julianStart(570, 4, 21)];
    expect(isOneDay(window(first, true, next, false))).toBe(true);
    expect(isOneDay(window(first, true, next, true))).toBe(false);
  });

  it('refuses an invalid window', () => {
    expect(() => isOneDay(window('2', true, '1', true))).toThrow(CalendarError);
  });
});

describe('labelYears', () => {
  const year = (calendar: CalendarId, y: number) =>
    getCalendar(calendar).toAxis({ precision: 'year', year: y });
  const span = (from: AxisWindow, to: AxisWindow) =>
    window(from.lower, from.lowerInclusive, to.upper, to.upperInclusive);

  it('names the year of a window inside one year', () => {
    expect(labelYears(year('julian', 570), 'ce')).toBe('570 CE');
    const midYear = getCalendar('hijri').toAxis({ precision: 'month', year: 11, month: 6 });
    expect(labelYears(midYear, 'hijri')).toBe('11 AH');
    // The sighting tolerance reaches into the neighbouring years at the ends of a year.
    expect(labelYears(year('hijri', 11), 'hijri')).toBe('10–12 AH');
    expect(labelYears(window('0', true, '0', true), 'ce')).toBe('1970 CE');
  });

  it('names every year a wider window touches, never fewer', () => {
    expect(labelYears(span(year('julian', 605), year('julian', 615)), 'ce')).toBe('605–615 CE');
    // An exclusive end at midnight is the day before, so it adds no year.
    const julianFirst = julianStart(616, 1, 1);
    expect(labelYears(window(julianStart(605, 1, 1), true, julianFirst, false), 'ce')).toBe(
      '605–615 CE',
    );
    expect(labelYears(window(julianStart(605, 1, 1), true, julianFirst, true), 'ce')).toBe(
      '605–616 CE',
    );
  });

  it('keeps both eras when the window crosses the start of the era', () => {
    expect(labelYears(span(year('julian', -4), year('julian', 3)), 'ce')).toBe('5 BCE–3 CE');
  });

  it('has no label for a window with an open side, and never invents the other side', () => {
    expect(labelYears(window(julianStart(570, 1, 1), true, null, false), 'ce')).toBeNull();
    expect(labelYears(window(null, false, julianStart(633, 1, 1), false), 'ce')).toBeNull();
    expect(labelYears(window(null, false, null, false), 'ce')).toBeNull();
  });

  it('has no Hijri label before 1 AH', () => {
    expect(labelYears(year('julian', 570), 'hijri')).toBeNull();
    expect(
      labelYears(window(julianStart(500, 1, 1), true, julianStart(501, 1, 1), false), 'hijri'),
    ).toBeNull();
  });

  it('rejects an invalid window', () => {
    expect(() => labelYears(window('5', true, '1', true), 'ce')).toThrow(CalendarError);
  });
});

describe('labelDates and labelDateYears', () => {
  const julianSpan = (from: Bucket, to: Bucket) =>
    window(julian.toAxis(from).lower, true, julian.toAxis(to).upper, false);
  const yearOf = (year: number): Bucket => ({ precision: 'year', year });

  it('word a Hijri day at its day, in both calendars, with the Hijri days it can fall on', () => {
    const day = getCalendar('hijri').toAxis({ precision: 'day', year: 1, month: 3, day: 1 });
    expect(labelDates(day)).toEqual({
      ce: labelWindow(day, 'day'),
      ah: 'Sometime between 28 Ṣafar 1 AH and 3 Rabīʿ I 1 AH',
    });
    expect(labelDates(day)?.ce).toMatch(/^Sometime between \d+ \w+ 622 CE and \d+ \w+ 622 CE$/);
  });

  it('word a wide window at its years, and a one-sided window at its year', () => {
    const wide = julianSpan(yearOf(605), yearOf(615));
    expect(labelDates(wide)?.ce).toBe('Sometime between 605 CE and 615 CE');
    expect(labelDateYears(wide)).toEqual({ ce: '605–615 CE', ah: null });
    const after = window(julianStart(570, 1, 1), true, null, false);
    expect(labelDates(after)).toEqual({ ce: 'On or after 570 CE', ah: null });
  });

  it('labelEventYears gives the years of a window, and the words of a one-sided one', () => {
    const wide = julianSpan(yearOf(605), yearOf(615));
    expect(labelEventYears(wide)).toEqual(labelDateYears(wide));
    const after = window(julianStart(570, 1, 1), true, null, false);
    expect(labelEventYears(after)).toEqual({ ce: 'On or after 570 CE', ah: null });
    expect(labelEventYears(window(null, false, null, false))).toBeNull();
  });

  it('give no Hijri words before 1 AH, so the CE words stand alone', () => {
    const birth = julianSpan(yearOf(570), yearOf(570));
    expect(labelDates(birth)).toEqual({ ce: 'In 570 CE', ah: null });
    expect(labelDateYears(birth)).toEqual({ ce: '570 CE', ah: null });
  });

  it('give no Hijri words for a window that crosses 1 AH, not a mixed label', () => {
    const across = julianSpan(yearOf(608), yearOf(623));
    expect(labelDates(across)).toEqual({ ce: 'Sometime between 608 CE and 623 CE', ah: null });
    expect(labelDateYears(across)).toEqual({ ce: '608–623 CE', ah: null });
    expect(labelHijriWindow(across, 'year')).toBeNull();
    expect(labelYears(across, 'hijri')).toBeNull();
  });

  it('never invent a date: no bound at all is null, and an open side has no short form', () => {
    expect(labelDates(window(null, false, null, false))).toBeNull();
    expect(labelDateYears(window(julianStart(570, 1, 1), true, null, false))).toBeNull();
  });

  it('give the Hijri slot the Hijri years once there are any', () => {
    expect(labelDateYears(julianSpan(yearOf(640), yearOf(642)))).toEqual({
      ce: '640–642 CE',
      ah: '18–22 AH',
    });
  });
});

describe('labelHijriWindow', () => {
  const hijri = getCalendar('hijri');
  const month = (year: number, m: number) => hijri.toAxis({ precision: 'month', year, month: m });

  it('words a Hijri month the way it was entered, the tolerance carried into its neighbours', () => {
    // [1 Rabīʿ I - 2 days, 1 Rabīʿ II + 2 days) touches Ṣafar, Rabīʿ I and Rabīʿ II.
    expect(labelHijriWindow(month(1, 3), 'month')).toBe(
      'Sometime between Ṣafar 1 AH and Rabīʿ II 1 AH',
    );
    expect(labelHijriWindow(month(1, 3), 'year')).toBe('In 1 AH');
  });

  it('is exact for one instant, and "In" a bucket for a window inside it', () => {
    const instant = '-42521587200';
    expect(labelHijriWindow(window(instant, true, instant, true), 'day')).toBe('1 Muḥarram 1 AH');
    const inside = window(instant, true, String(Number(instant) + 3 * 86_400), false);
    expect(labelHijriWindow(inside, 'month')).toBe('In Muḥarram 1 AH');
  });

  it('rounds an open side outward and never names a midpoint', () => {
    const start = '-42521587200';
    expect(labelHijriWindow(window(start, true, null, false), 'month')).toBe(
      'On or after Muḥarram 1 AH',
    );
    expect(labelHijriWindow(window(null, false, start, false), 'month')).toBe(
      'Before Muḥarram 1 AH',
    );
  });

  it('has no words for a window that reaches back before 1 AH', () => {
    expect(labelHijriWindow(window('-42521672000', true, '-42521500800', false), 'day')).toBeNull();
    expect(() => labelHijriWindow(window('5', true, '1', true), 'day')).toThrow(CalendarError);
  });
});

describe('afterVerb', () => {
  it('lowers the lead-in of a window so it reads after a verb: "Born in 570 CE"', () => {
    expect(afterVerb({ ce: 'In 570 CE', ah: null })).toEqual({ ce: 'in 570 CE', ah: null });
    expect(afterVerb({ ce: 'Sometime between 1 CE and 3 CE', ah: 'In Ṣafar 2 AH' })).toEqual({
      ce: 'sometime between 1 CE and 3 CE',
      ah: 'in Ṣafar 2 AH',
    });
    expect(afterVerb({ ce: 'On or after 570 CE', ah: null }).ce).toBe('on or after 570 CE');
  });

  it('leaves a date, a month name and an unrelated word as they are', () => {
    expect(afterVerb({ ce: '12 March 570 CE', ah: 'Ramaḍān 2 AH' })).toEqual({
      ce: '12 March 570 CE',
      ah: 'Ramaḍān 2 AH',
    });
    expect(afterVerb({ ce: 'Inkwell', ah: null }).ce).toBe('Inkwell');
  });
});

describe('labelYearEdges', () => {
  const years = (from: string, to: string | null): AxisWindow => {
    const first = readYear(from, 'ah');
    const last = to === null ? null : readYear(to, 'ah');
    return {
      lower: first?.window.lower ?? null,
      lowerInclusive: first !== null,
      upper: last?.window.upper ?? null,
      upperInclusive: false,
    };
  };

  it('words the year the window starts in and the year it ends in, in both calendars', () => {
    expect(labelYearEdges(years('1 AH', '10 AH'))).toEqual({
      first: { ah: '1 AH', ce: '622 CE' },
      last: { ah: '10 AH', ce: '632 CE' },
    });
  });

  it('has no words for an open side', () => {
    expect(labelYearEdges(years('11 AH', null))).toEqual({
      first: { ah: '11 AH', ce: '632 CE' },
      last: null,
    });
    const upTo = { ...years('1 AH', '610 CE'), lower: null, lowerInclusive: false };
    expect(labelYearEdges(upTo).first).toBeNull();
  });

  it('has no Hijri words before 1 AH, so the CE words stand alone', () => {
    const before = readYear('610 CE', 'ah');
    expect(before === null ? null : labelYearEdges(before.window)).toEqual({
      first: { ah: null, ce: '610 CE' },
      last: { ah: null, ce: '610 CE' },
    });
  });
});
