import { compareAxisValues, dayRangeWindow } from './axis';
import { getCalendar } from './calendars';
import { ceEndDay, ceStartDay } from './ce-display';
import { formatBucket } from './format-bucket';
import { hijriLabel, hijriToDay } from './hijri';
import type { AxisWindow, YearBucket } from './types';

/** A year of a display calendar, named by a reader: its whole span on the axis, and its words. */
export interface NamedYear {
  /** `[first day, first day of the next year)`, never widened for sighting. */
  readonly window: AxisWindow;
  /** "5 AH", "625 CE", "44 BCE". */
  readonly label: string;
}

/** The era a bare number is read in: the first calendar the reader shows dates in. */
export type BareEra = 'ah' | 'ce';

/** "5 AH", "625 CE", "44 BCE", with or without dots and spaces, and the era before or after. */
const YEAR_TEXT = /^(?:(\d{1,5})\s*([a-z.]{2,6})?|([a-z.]{2,6})\s*(\d{1,5}))$/;

const ERAS = { ah: 'hijri', ce: 'ce', ad: 'ce', bce: 'bce', bc: 'bce' } as const;

/**
 * The year a reader typed, as its span on the axis (plan 9.3, the "during 3 AH" cursor): "5 AH",
 * "625 CE" (or AD), "44 BCE" (or BC). The era may come first ("AH 5") and its dots and spaces are
 * ignored. A bare number is a year of `bareEra`, which the caller takes from the reader's dates
 * setting, and the label says which.
 * Hijri years run 1 to 9999; there is no year 0 in CE or BCE. CE years follow the display
 * convention (Julian before 15 October 1582). Anything that is not a year of a calendar the
 * module supports, or is outside its range, is `null`: it is not read as a different year.
 */
export function readYear(text: string, bareEra: BareEra): NamedYear | null {
  const parts = YEAR_TEXT.exec(text.trim().toLowerCase());
  if (parts === null) {
    return null;
  }
  const number = Number(parts[1] ?? parts[4]);
  const eraText = (parts[2] ?? parts[3] ?? bareEra).replaceAll('.', '');
  const era = Object.hasOwn(ERAS, eraText) ? ERAS[eraText as keyof typeof ERAS] : null;
  if (era === null || number < 1) {
    return null;
  }
  if (era === 'hijri') {
    const bucket: YearBucket = { precision: 'year', year: number };
    return getCalendar('hijri').validate(bucket).ok
      ? {
          window: dayRangeWindow(hijriToDay(number, 1, 1), hijriToDay(number + 1, 1, 1)),
          label: hijriLabel(bucket),
        }
      : null;
  }
  // 1 BCE is astronomical year 0.
  const bucket: YearBucket = { precision: 'year', year: era === 'bce' ? 1 - number : number };
  return getCalendar('julian').validate(bucket).ok
    ? {
        window: dayRangeWindow(ceStartDay(bucket), ceEndDay(bucket)),
        label: formatBucket(bucket),
      }
    : null;
}

/** What is wrong with the years a reader typed for a range: a side that is not a year, or the order. */
export interface YearRangeProblems {
  readonly since: boolean;
  readonly until: boolean;
  /** Both are years, and the first is after the last. */
  readonly order: boolean;
}

/**
 * The years of a range, as `?since=` and `?until=` and the Years dialog write them. Each side
 * may be left out (`undefined`) and then holds everything on that side. Both years count in full:
 * the range starts at the first moment of `since` and ends with the last moment of `until`
 * (`extent`, an exclusive upper bound as every year's span is). A side that does not read as a
 * year (`readYear`), or a `since` after the `until`, is a problem, and the range is not read.
 */
export function readYearRange(
  since: string | undefined,
  until: string | undefined,
  bareEra: BareEra,
):
  | {
      readonly ok: true;
      readonly since: NamedYear | null;
      readonly until: NamedYear | null;
      readonly extent: AxisWindow;
    }
  | { readonly ok: false; readonly problems: YearRangeProblems } {
  const first = since === undefined ? null : readYear(since, bareEra);
  const last = until === undefined ? null : readYear(until, bareEra);
  const unreadable = {
    since: since !== undefined && first === null,
    until: until !== undefined && last === null,
  };
  const start = first?.window.lower;
  const end = last?.window.lower;
  const order =
    typeof start === 'string' && typeof end === 'string' && compareAxisValues(start, end) > 0;
  if (unreadable.since || unreadable.until || order) {
    return { ok: false, problems: { ...unreadable, order } };
  }
  return {
    ok: true,
    since: first,
    until: last,
    extent: {
      lower: first?.window.lower ?? null,
      lowerInclusive: first !== null,
      upper: last?.window.upper ?? null,
      upperInclusive: false,
    },
  };
}
