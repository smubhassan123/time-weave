import { dayRangeWindow } from './axis';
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

/** "5 AH", "625 CE", "44 BCE", with or without dots and spaces, and the era before or after. */
const YEAR_TEXT = /^(?:(\d{1,5})\s*([a-z.]{2,6})?|([a-z.]{2,6})\s*(\d{1,5}))$/;

const ERAS = { ah: 'hijri', ce: 'ce', ad: 'ce', bce: 'bce', bc: 'bce' } as const;

/**
 * The year a reader typed, as its span on the axis (plan 9.3, the "during 3 AH" cursor): "5 AH",
 * "625 CE" (or AD), "44 BCE" (or BC). The era may come first ("AH 5") and its dots and spaces are
 * ignored. A bare number is a year AH, the first calendar of the app, and the label says so.
 * Hijri years run 1 to 9999; there is no year 0 in CE or BCE. CE years follow the display
 * convention (Julian before 15 October 1582). Anything that is not a year of a calendar the
 * module supports, or is outside its range, is `null`: it is not read as a different year.
 */
export function readYear(text: string): NamedYear | null {
  const parts = YEAR_TEXT.exec(text.trim().toLowerCase());
  if (parts === null) {
    return null;
  }
  const number = Number(parts[1] ?? parts[4]);
  const eraText = (parts[2] ?? parts[3] ?? 'ah').replaceAll('.', '');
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
