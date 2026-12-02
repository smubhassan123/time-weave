/** Calendars with a plug-in. Adding one means its id here and one registry entry. */
export const CALENDAR_IDS = ['gregorian', 'julian', 'hijri'] as const;
export type CalendarId = (typeof CALENDAR_IDS)[number];

/** Supported astronomical years in the solar calendars: -9999 (10000 BCE) to 9999 CE. */
export const MIN_YEAR = -9999;
/** The last supported year in every calendar (Hijri years run 1 to `MAX_YEAR`). */
export const MAX_YEAR = 9999;

export type Precision = 'day' | 'month' | 'year';

/**
 * A known calendar bucket. Years are astronomical (year 0 is 1 BCE, year -1 is 2 BCE),
 * months run 1 to 12, and the precision says which fields are present.
 */
export interface YearBucket {
  readonly precision: 'year';
  readonly year: number;
}
export interface MonthBucket {
  readonly precision: 'month';
  readonly year: number;
  readonly month: number;
}
export interface DayBucket {
  readonly precision: 'day';
  readonly year: number;
  readonly month: number;
  readonly day: number;
}
export type Bucket = YearBucket | MonthBucket | DayBucket;

export type ValidationResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

/**
 * A possible-time window on the axis, structurally identical to the bound object in
 * ADR 0003: canonical decimal strings, `null` only for an unbounded side.
 */
export interface AxisWindow {
  readonly lower: string | null;
  readonly lowerInclusive: boolean;
  readonly upper: string | null;
  readonly upperInclusive: boolean;
}

/**
 * What every calendar implements (plan section 5.2). M11 adds the elapsed-year envelope
 * (`minElapsed` and `maxElapsed`) here; it is deliberately absent until then.
 */
export interface CalendarPlugin {
  readonly id: CalendarId;
  /** Versions this calendar's conversion rules; every normalized value records it. */
  readonly policyVersion: string;
  /** Rejects impossible years, months, and days at any precision. */
  validate(bucket: Bucket): ValidationResult;
  /**
   * The bucket as `[start, nextStart)` on the axis. Throws `CalendarError` if invalid. Hijri
   * widens it by its day tolerance at both ends: `[start - tolerance, nextStart + tolerance)`.
   */
  toAxis(bucket: Bucket): AxisWindow;
  /** The calendar date of an axis day number (days since 1970-01-01, proleptic Gregorian). */
  fromDay(day: number): DayBucket;
  /** The bucket in this calendar's own words, for example "5 March 1250 CE". */
  label(bucket: Bucket): string;
}
