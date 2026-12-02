/** Calendars with a plug-in. Adding one means its id here and one registry entry. */
export const CALENDAR_IDS = ['gregorian', 'julian', 'hijri'] as const;
export type CalendarId = (typeof CALENDAR_IDS)[number];

/** Supported astronomical years in the solar calendars: -9999 (10000 BCE) to 9999 CE. */
export const MIN_YEAR = -9999;
/** The last supported year in every calendar (Hijri years run 1 to `MAX_YEAR`). */
export const MAX_YEAR = 9999;

/** Every axis day is exactly this many seconds (ADR 0003). */
export const SECONDS_PER_DAY = 86_400;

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

/** Whether a calendar counts years of the sun (Gregorian, Julian) or of the moon (Hijri). */
export type YearKind = 'solar' | 'lunar';

/** What every calendar implements (plan sections 5.2 and 5.9). */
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
  /** Whether its years are solar or lunar, for words such as "63 lunar years". */
  readonly yearKind: YearKind;
  /** The largest number of years the elapsed envelope accepts. */
  readonly maxElapsedYears: number;
  /**
   * The fewest whole days that can pass from any day to the day on which `years` years have
   * elapsed (its anniversary). A day with no anniversary, such as 29 February, counts either
   * way. Hijri allows the sighting tolerance at both dates. Throws `CalendarError` unless
   * `years` is a whole number from 0 to `maxElapsedYears`.
   */
  minElapsed(years: number): number;
  /** The most whole days for `years` years: the matching upper bound of `minElapsed`. */
  maxElapsed(years: number): number;
}
