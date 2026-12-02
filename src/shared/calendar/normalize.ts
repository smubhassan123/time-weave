import { compareAxisValues } from './axis';
import { getCalendar, isCalendarId } from './calendars';
import { CalendarError } from './errors';
import { HIJRI_DAY_TOLERANCE, hijriWindow } from './hijri';
import { labelWindow } from './labels';
import type { AxisWindow, Bucket, CalendarId, CalendarPlugin, Precision } from './types';

/** A calendar date as the author gave it: year, then month, then day (year-only is allowed). */
export interface DateFields {
  /** A calendar id such as `'julian'`. Anything else is kept as pending text. */
  readonly calendar: string;
  /** Astronomical year (year 0 is 1 BCE). */
  readonly year: number;
  readonly month?: number;
  readonly day?: number;
}

export type DateInput =
  | { readonly kind: 'unknown' }
  | {
      readonly kind: 'date';
      readonly date: DateFields;
      /** "circa", "around", or "about". Without a tolerance this gives no bounds. */
      readonly approximate?: boolean;
      /** Whole years either side of a year-precision date: "around 1250 ± 5". */
      readonly toleranceYears?: number;
      /**
       * Hijri only: early dates may be shifted by pre-Islamic intercalation (plan section 5.3).
       * Without `intercalationToleranceDays` the date stays `pending`; it is never adjusted silently.
       */
      readonly intercalationUncertain?: boolean;
      /** Whole days either side of the Hijri span, at least `HIJRI_DAY_TOLERANCE`. Needs the flag. */
      readonly intercalationToleranceDays?: number;
      /** The author's wording, kept verbatim if the input cannot be used. */
      readonly text: string;
    }
  | {
      readonly kind: 'between';
      /** The window runs from the start of `from` to the end of `to`. */
      readonly from: DateFields;
      readonly to: DateFields;
      readonly text: string;
    };

export type NormalizedDate =
  | {
      readonly kind: 'window';
      readonly window: AxisWindow;
      /** Where the bounds came from: the date, an explicit window, or a tolerance. */
      readonly basis: 'known' | 'between' | 'tolerance' | 'intercalation';
      /** The `policyVersion` of each calendar that produced the bounds. */
      readonly policyVersions: readonly string[];
      /** Only for `basis: 'tolerance'`: "Around 1250 CE (± 5 years)". */
      readonly label?: string;
      /** Only for `basis: 'intercalation'`: the days added either side of the Hijri span. */
      readonly toleranceDays?: number;
    }
  | { readonly kind: 'approximate'; readonly label: string }
  | { readonly kind: 'pending'; readonly text: string }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'invalid'; readonly reason: string };

type Resolution =
  | { readonly kind: 'ok'; readonly plugin: CalendarPlugin; readonly bucket: Bucket }
  | { readonly kind: 'unsupported' }
  | { readonly kind: 'invalid'; readonly reason: string };

function resolve(fields: DateFields): Resolution {
  if (!isCalendarId(fields.calendar)) {
    return { kind: 'unsupported' };
  }
  const plugin = getCalendar(fields.calendar);
  const { year, month, day } = fields;
  let bucket: Bucket;
  if (month === undefined && day !== undefined) {
    return { kind: 'invalid', reason: 'A day needs a month' };
  } else if (month === undefined) {
    bucket = { precision: 'year', year };
  } else if (day === undefined) {
    bucket = { precision: 'month', year, month };
  } else {
    bucket = { precision: 'day', year, month, day };
  }
  const check = plugin.validate(bucket);
  return check.ok ? { kind: 'ok', plugin, bucket } : { kind: 'invalid', reason: check.reason };
}

function uniquePolicies(...plugins: readonly CalendarPlugin[]): string[] {
  return [...new Set(plugins.map((plugin) => plugin.policyVersion))];
}

function tolerance(
  plugin: CalendarPlugin,
  bucket: Bucket,
  years: number,
  text: string,
): NormalizedDate {
  if (bucket.precision !== 'year') {
    return { kind: 'pending', text };
  }
  if (!Number.isInteger(years) || years < 0) {
    return { kind: 'invalid', reason: 'Tolerance must be a whole number of years, 0 or more' };
  }
  const first = { precision: 'year', year: bucket.year - years } as const;
  const last = { precision: 'year', year: bucket.year + years } as const;
  for (const edge of [first, last]) {
    const check = plugin.validate(edge);
    if (!check.ok) {
      return { kind: 'invalid', reason: check.reason };
    }
  }
  const unit = years === 1 ? 'year' : 'years';
  return {
    kind: 'window',
    window: {
      ...plugin.toAxis(first),
      upper: plugin.toAxis(last).upper,
    },
    basis: 'tolerance',
    policyVersions: uniquePolicies(plugin),
    label: `Around ${plugin.label(bucket)} (± ${String(years)} ${unit})`,
  };
}

/**
 * A Hijri date marked "intercalation uncertain" (plan section 5.3): widened by the author's own
 * tolerance, or `pending` with the original text when there is none. Never adjusted silently.
 */
function intercalation(
  plugin: CalendarPlugin,
  bucket: Bucket,
  toleranceDays: number | undefined,
  text: string,
): NormalizedDate {
  if (toleranceDays === undefined) {
    return { kind: 'pending', text };
  }
  return {
    kind: 'window',
    window: hijriWindow(bucket, toleranceDays),
    basis: 'intercalation',
    toleranceDays,
    policyVersions: uniquePolicies(plugin),
  };
}

function between(from: DateFields, to: DateFields, text: string): NormalizedDate {
  const start = resolve(from);
  const end = resolve(to);
  if (start.kind === 'invalid') {
    return start;
  }
  if (end.kind === 'invalid') {
    return end;
  }
  if (start.kind === 'unsupported' || end.kind === 'unsupported') {
    return { kind: 'pending', text };
  }
  const lower = start.plugin.toAxis(start.bucket).lower;
  const upper = end.plugin.toAxis(end.bucket).upper;
  if (lower === null || upper === null || compareAxisValues(lower, upper) >= 0) {
    return { kind: 'invalid', reason: 'The window ends before it starts' };
  }
  return {
    kind: 'window',
    window: { lower, lowerInclusive: true, upper, upperInclusive: false },
    basis: 'between',
    policyVersions: uniquePolicies(start.plugin, end.plugin),
  };
}

/**
 * Turns the author's structured date into what the engine may use (plan sections 5.4, 5.6, 5.12):
 *
 * - a known day, month, or year: the whole bucket `[start, nextStart)`, never a finer claim
 * - `between`: from the start of `from` to the end of `to`, both buckets included
 * - approximate with no tolerance: a label only, never bounds
 * - approximate with `toleranceYears` at year precision: `[start of Y-t, start of Y+t+1)`
 * - an unsupported calendar, or a tolerance at month or day precision: `pending`, text kept
 * - a Hijri date marked "intercalation uncertain": widened by the author's day tolerance, or
 *   `pending` with its text when there is none (also when combined with `toleranceYears`)
 * - unknown: no bound
 * - an impossible date (30 February, month 13): `invalid`, to be fixed, not saved as a rule
 */
export function normalizeDate(input: DateInput): NormalizedDate {
  if (input.kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (input.kind === 'between') {
    return between(input.from, input.to, input.text);
  }
  const uncertain = input.intercalationUncertain === true;
  const days = input.intercalationToleranceDays;
  if ((uncertain || days !== undefined) && input.date.calendar !== 'hijri') {
    return { kind: 'invalid', reason: 'Intercalation applies only to Hijri dates' };
  }
  if (days !== undefined && !uncertain) {
    return { kind: 'invalid', reason: 'An intercalation tolerance needs the intercalation flag' };
  }
  if (days !== undefined && (!Number.isSafeInteger(days) || days < HIJRI_DAY_TOLERANCE)) {
    return {
      kind: 'invalid',
      reason: `The intercalation tolerance must be a whole number of days, at least ${String(HIJRI_DAY_TOLERANCE)}`,
    };
  }
  const resolved = resolve(input.date);
  if (resolved.kind === 'unsupported') {
    return { kind: 'pending', text: input.text };
  }
  if (resolved.kind === 'invalid') {
    return resolved;
  }
  const { plugin, bucket } = resolved;
  if (uncertain && input.toleranceYears !== undefined) {
    return { kind: 'pending', text: input.text };
  }
  if (uncertain && input.approximate !== true) {
    return intercalation(plugin, bucket, days, input.text);
  }
  if (input.toleranceYears !== undefined) {
    return tolerance(plugin, bucket, input.toleranceYears, input.text);
  }
  if (input.approximate === true) {
    return { kind: 'approximate', label: `Around ${plugin.label(bucket)}` };
  }
  return {
    kind: 'window',
    window: plugin.toAxis(bucket),
    basis: 'known',
    policyVersions: uniquePolicies(plugin),
  };
}

/**
 * "Ended on D", read inclusively (plan section 5.7): `(start of D, start of D+1]`. The end
 * point lies after the bucket starts and may sit exactly at its exclusive end, at whatever
 * precision the bucket has (a day, a month, or a year). It is never midnight at the start of D.
 */
export function endedOn(calendar: CalendarId, bucket: Bucket): AxisWindow {
  const { lower, upper } = getCalendar(calendar).toAxis(bucket);
  return { lower, lowerInclusive: false, upper, upperInclusive: true };
}

/**
 * The words for a normalized date (plan section 10.3): a window is labeled by `labelWindow`
 * (a tolerance keeps its own "Around 1250 CE (± 5 years)"), approximate input by its label,
 * unknown input "Date unknown", and pending input "Date interpretation pending". An
 * `invalid` result has no label because it is never saved; asking for one throws.
 */
export function labelNormalizedDate(result: NormalizedDate, precision: Precision): string {
  if (result.kind === 'window') {
    return result.label ?? labelWindow(result.window, precision);
  }
  if (result.kind === 'approximate') {
    return result.label;
  }
  if (result.kind === 'pending') {
    return 'Date interpretation pending';
  }
  if (result.kind === 'unknown') {
    return 'Date unknown';
  }
  throw new CalendarError(`Cannot label an invalid date: ${result.reason}`);
}
