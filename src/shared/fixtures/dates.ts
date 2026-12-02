import type { DateOriginal, NumrangeBounds } from '@/shared/model';

import { dateRule, normalizedDate, range } from './build';
import type { FixtureRule, PointRef } from './types';

/**
 * Dates and the windows they normalize to, worked out by hand (plan 5.4). Every date is
 * ILLUSTRATIVE (plan 3): the author's dataset is authoritative. Each window was derived without
 * the calendar module, from Julian day numbers and the Hijri tabular rules of plan 5.3, and a
 * test checks every one against `normalizeDate` so the data cannot drift from the calendar.
 *
 * Axis values are seconds from 1970-01-01 (ADR 0003), a day is 86,400 s. A day, month, or year
 * is `[start, next start)`. A Hijri date is its arithmetic span widened by 2 days at each end.
 */

export interface DateSpec {
  /** The author's wording, kept with the rule. */
  text: string;
  original: DateOriginal;
  window: NumrangeBounds;
}

/**
 * A date rule on an event's occurrence (a momentary event, `{ eventId }`) or on one endpoint.
 * The window is the one written out by hand in `spec`.
 */
export function datedRule(
  id: string,
  target: PointRef | { eventId: string },
  spec: DateSpec,
): FixtureRule {
  return dateRule(id, target, normalizedDate(spec.text, spec.original, spec.window));
}

const SECONDS_PER_DAY = 86_400n;

/** Seconds as a canonical decimal string, for the abstract 1970 fixtures. */
export const seconds = (n: number): string => String(n);
/** Days as seconds: `days(2)` is "172800". Fine arithmetic for the small abstract numbers. */
export const days = (n: number): string => String(BigInt(n) * SECONDS_PER_DAY);

const gregorian = (year: number, month: number, day: number) =>
  ({ form: 'date', calendar: 'gregorian', precision: 'day', year, month, day }) as const;

/** An exact instant: `secondOfDay` seconds after midnight of 1 January 1970, so the value is `n`. */
export function instantAt(n: number): DateSpec {
  return {
    text: `1 January 1970, ${String(n)} seconds after midnight`,
    original: {
      form: 'date',
      calendar: 'gregorian',
      precision: 'instant',
      year: 1970,
      month: 1,
      day: 1,
      secondOfDay: n,
    },
    window: range(seconds(n), seconds(n), '[]'),
  };
}

/** Day `n` of January 1970, counting 1 January as day 0: the window `[n days, (n + 1) days)`. */
export function dayOf1970(n: number): DateSpec {
  return {
    text: `${String(n + 1)} January 1970`,
    original: gregorian(1970, 1, n + 1),
    window: range(days(n), days(n + 1)),
  };
}

/** The January or February 1970 date of day `n`, counting 1 January as day 0 (n below 59). */
function civil1970(n: number): { year: number; month: number; day: number } {
  return n < 31 ? { year: 1970, month: 1, day: n + 1 } : { year: 1970, month: 2, day: n - 30 };
}

/** "Between day `first` and day `last`" (inclusive) of early 1970: the window `[first, last + 1)` in days. */
export function betweenDays1970(first: number, last: number): DateSpec {
  return {
    text: `between day ${String(first)} and day ${String(last)} of 1970`,
    original: {
      form: 'window',
      calendar: 'gregorian',
      from: civil1970(first),
      to: civil1970(last),
    },
    window: range(days(first), days(last + 1)),
  };
}

// Gregorian and Julian ------------------------------------------------------------------------

export const GREGORIAN_YEAR_1250: DateSpec = {
  text: '1250 CE',
  original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1250 },
  window: range('-22720953600', '-22689417600'),
};

/** The windows of 4 October 1582 (Julian) and 15 October 1582 (Gregorian) meet exactly. */
export const JULIAN_1582_10_04: DateSpec = {
  text: '4 October 1582 (Julian)',
  original: { form: 'date', calendar: 'julian', precision: 'day', year: 1582, month: 10, day: 4 },
  window: range('-12219379200', '-12219292800'),
};
export const GREGORIAN_1582_10_15: DateSpec = {
  text: '15 October 1582 (Gregorian)',
  original: gregorian(1582, 10, 15),
  window: range('-12219292800', '-12219206400'),
};

/** Astronomical year 0 is 1 BCE (plan 5.5). */
export const GREGORIAN_1_BCE_JAN_1: DateSpec = {
  text: '1 January 1 BCE',
  original: gregorian(0, 1, 1),
  window: range('-62167219200', '-62167132800'),
};
export const JULIAN_44_BCE_MAR_15: DateSpec = {
  text: '15 March 44 BCE (Julian)',
  original: { form: 'date', calendar: 'julian', precision: 'day', year: -43, month: 3, day: 15 },
  window: range('-63517996800', '-63517910400'),
};

/** 2000 is a Gregorian leap year, and 1900 is a Julian one but not a Gregorian one. */
export const GREGORIAN_2000_02_29: DateSpec = {
  text: '29 February 2000',
  original: gregorian(2000, 2, 29),
  window: range('951782400', '951868800'),
};
export const JULIAN_1900_02_29: DateSpec = {
  text: '29 February 1900 (Julian)',
  original: { form: 'date', calendar: 'julian', precision: 'day', year: 1900, month: 2, day: 29 },
  window: range('-2202854400', '-2202768000'),
};

/** "Between these dates": from the start of 1 March to the end of 5 March 1250. */
export const GREGORIAN_BETWEEN_1250: DateSpec = {
  text: 'between 1 and 5 March 1250 CE',
  original: {
    form: 'window',
    calendar: 'gregorian',
    from: { year: 1250, month: 3, day: 1 },
    to: { year: 1250, month: 3, day: 5 },
  },
  window: range('-22715856000', '-22715424000'),
};

/** "Around 1250, give or take 5 years": the window exists only because the author gave 5. */
export const GREGORIAN_AROUND_1250: DateSpec = {
  text: 'around 1250 CE (± 5 years)',
  original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1250 },
  window: range('-22878720000', '-22531651200'),
};

const julianYear = (year: number) =>
  ({ form: 'date', calendar: 'julian', precision: 'year', year }) as const;

export const JULIAN_YEAR_450: DateSpec = {
  text: '450 CE',
  original: julianYear(450),
  window: range('-47966428800', '-47934892800'),
};
export const JULIAN_YEAR_568: DateSpec = {
  text: '568 CE',
  original: julianYear(568),
  window: range('-44242675200', '-44211052800'),
};
export const JULIAN_YEAR_570: DateSpec = {
  text: '570 CE',
  original: julianYear(570),
  window: range('-44179516800', '-44147980800'),
};
export const JULIAN_YEAR_610: DateSpec = {
  text: '610 CE',
  original: julianYear(610),
  window: range('-42917212800', '-42885676800'),
};
export const JULIAN_YEAR_615: DateSpec = {
  text: '615 CE',
  original: julianYear(615),
  window: range('-42759446400', '-42727910400'),
};
export const JULIAN_YEAR_622: DateSpec = {
  text: '622 CE',
  original: julianYear(622),
  window: range('-42538521600', '-42506985600'),
};

/** "Within 572 to 574 CE": from the start of 572 to the end of 574. */
export const JULIAN_BETWEEN_572_574: DateSpec = {
  text: 'within 572–574 CE',
  original: {
    form: 'window',
    calendar: 'julian',
    from: { year: 572 },
    to: { year: 574 },
  },
  window: range('-44116444800', '-44021750400'),
};
/** "Within 599 to 601 CE". */
export const JULIAN_BETWEEN_599_601: DateSpec = {
  text: 'within 599–601 CE',
  original: {
    form: 'window',
    calendar: 'julian',
    from: { year: 599 },
    to: { year: 601 },
  },
  window: range('-43264368000', '-43169673600'),
};

export const GREGORIAN_YEAR_625: DateSpec = {
  text: '625 CE',
  original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 625 },
  window: range('-42444086400', '-42412550400'),
};
export const GREGORIAN_MARCH_625: DateSpec = {
  text: 'March 625 CE',
  original: { form: 'date', calendar: 'gregorian', precision: 'month', year: 625, month: 3 },
  window: range('-42438988800', '-42436310400'),
};
export const GREGORIAN_YEAR_1000: DateSpec = {
  text: '1000 CE',
  original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1000 },
  window: range('-30610224000', '-30578688000'),
};

// Hijri ----------------------------------------------------------------------------------------

/** 1 Muḥarram 1 AH is Julian 16 July 622: the Gregorian day `[-42521587200, -42521500800)`, widened. */
export const HIJRI_EPOCH_DAY: DateSpec = {
  text: '1 Muḥarram 1 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'day', year: 1, month: 1, day: 1 },
  window: range('-42521760000', '-42521328000'),
};
export const HIJRI_12_RABI_I_1: DateSpec = {
  text: '12 Rabīʿ I 1 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'day', year: 1, month: 3, day: 12 },
  window: range('-42515712000', '-42515280000'),
};
/** 3 AH spans parts of 624 and 625 CE: "3 AH (624–625 CE)" (plan 5.3). */
export const HIJRI_YEAR_3: DateSpec = {
  text: '3 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'year', year: 3 },
  window: range('-42460502400', '-42429571200'),
};
export const HIJRI_RABI_I_1: DateSpec = {
  text: 'Rabīʿ I 1 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'month', year: 1, month: 3 },
  window: range('-42516662400', '-42513724800'),
};
export const HIJRI_RABI_II_1: DateSpec = {
  text: 'Rabīʿ II 1 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'month', year: 1, month: 4 },
  window: range('-42514070400', '-42511219200'),
};
export const HIJRI_SHAWWAL_3: DateSpec = {
  text: 'Shawwāl 3 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'month', year: 3, month: 10 },
  window: range('-42437520000', '-42434668800'),
};
export const HIJRI_17_RAMADAN_2: DateSpec = {
  text: '17 Ramaḍān 2 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'day', year: 2, month: 9, day: 17 },
  window: range('-42469401600', '-42468969600'),
};
export const HIJRI_12_RABI_I_11: DateSpec = {
  text: '12 Rabīʿ I 11 AH',
  original: { form: 'date', calendar: 'hijri', precision: 'day', year: 11, month: 3, day: 12 },
  window: range('-42209510400', '-42209078400'),
};
