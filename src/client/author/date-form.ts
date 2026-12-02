import { AXIS_POLICY_ID, getCalendar, normalizeDate } from '@/shared/calendar';
import type { Bucket, DateFields, NormalizedDate } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import type { DateOriginal, DateRuleFields, SourceCalendar } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.date;

/**
 * A date as the author fills it in (plan 5.4): a calendar, then either one date or a window
 * between two. Every input is a string, as typed. This file turns it into the fields of a date
 * rule through the calendar module, and back from a stored rule. It never works out a bound
 * itself.
 */

export const DATE_PRECISIONS = ['year', 'month', 'day'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

/** The year as the author reads it: CE or BCE in the solar calendars. Hijri years have no era. */
export const ERAS = ['ce', 'bce'] as const;
export type Era = (typeof ERAS)[number];

export const DATE_MODES = ['on', 'between'] as const;

export interface DateParts {
  precision: DatePrecision;
  /** Only for the solar calendars. */
  era: Era;
  year: string;
  month: string;
  day: string;
}

export interface DateForm {
  calendar: SourceCalendar;
  mode: (typeof DATE_MODES)[number];
  /** The date, or the first date of the window. */
  from: DateParts;
  /** The last date of the window; unused when `mode` is `on`. */
  to: DateParts;
}

export const emptyDateParts = (): DateParts => ({
  precision: 'year',
  era: 'ce',
  year: '',
  month: '',
  day: '',
});

export const emptyDateForm = (): DateForm => ({
  calendar: 'hijri',
  mode: 'on',
  from: emptyDateParts(),
  to: emptyDateParts(),
});

export type DateResult =
  | { readonly ok: true; readonly fields: DateRuleFields }
  | { readonly ok: false; readonly message: string };

/** A whole number from `min` to `max`, written in digits only. */
function wholeNumber(value: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const number = Number(trimmed);
  return number >= min && number <= max ? number : null;
}

type PartsResult =
  | { readonly ok: true; readonly fields: DateFields; readonly bucket: Bucket }
  | { readonly ok: false; readonly message: string };

function readParts(calendar: SourceCalendar, parts: DateParts): PartsResult {
  const written = wholeNumber(parts.year, 1, 9999);
  if (written === null) {
    return { ok: false, message: text.errors.year };
  }
  // Astronomical years: 0 is 1 BCE (plan 5.5). Hijri years have no era.
  const year = calendar !== 'hijri' && parts.era === 'bce' ? 1 - written : written;
  const base = { calendar, year };
  if (parts.precision === 'year') {
    return { ok: true, fields: base, bucket: { precision: 'year', year } };
  }
  const month = wholeNumber(parts.month, 1, 12);
  if (month === null) {
    return { ok: false, message: text.errors.month };
  }
  if (parts.precision === 'month') {
    return { ok: true, fields: { ...base, month }, bucket: { precision: 'month', year, month } };
  }
  const day = wholeNumber(parts.day, 1, 31);
  if (day === null) {
    return { ok: false, message: text.errors.day };
  }
  return {
    ok: true,
    fields: { ...base, month, day },
    bucket: { precision: 'day', year, month, day },
  };
}

const partsOf = ({ year, month, day }: DateFields) => ({
  year,
  ...(month === undefined ? {} : { month }),
  ...(day === undefined ? {} : { day }),
});

/**
 * The saved fields of the date the author entered, or what is wrong with it. The window comes
 * from `normalizeDate`: a known day, month, or year is its whole bucket, and "between" runs
 * from the start of the first date to the end of the last. Nothing here guesses a bound.
 */
export function dateRuleFields(form: DateForm): DateResult {
  const { calendar } = form;
  const plugin = getCalendar(calendar);
  const from = readParts(calendar, form.from);
  if (!from.ok) {
    return from;
  }
  let wording: string;
  let original: DateOriginal;
  let normalized: NormalizedDate;
  if (form.mode === 'on') {
    wording = plugin.label(from.bucket);
    original = { form: 'date', calendar, precision: form.from.precision, ...partsOf(from.fields) };
    normalized = normalizeDate({ kind: 'date', date: from.fields, text: wording });
  } else {
    const to = readParts(calendar, form.to);
    if (!to.ok) {
      return to;
    }
    wording = fillTemplate(text.betweenWording, {
      from: plugin.label(from.bucket),
      to: plugin.label(to.bucket),
    });
    original = { form: 'window', calendar, from: partsOf(from.fields), to: partsOf(to.fields) };
    normalized = normalizeDate({
      kind: 'between',
      from: from.fields,
      to: to.fields,
      text: wording,
    });
  }
  if (normalized.kind === 'invalid') {
    return { ok: false, message: normalized.reason };
  }
  if (normalized.kind !== 'window') {
    // Only a window can come from a known date; anything else would be a missing bound.
    return { ok: false, message: text.errors.unsupported };
  }
  return {
    ok: true,
    fields: {
      originalText: wording,
      normalizationState: 'normalized',
      normalizationPolicyVersion: AXIS_POLICY_ID,
      definition: { original, bound: normalized.window, approximate: false },
    },
  };
}

interface StoredParts {
  readonly year: number;
  readonly month?: number | undefined;
  readonly day?: number | undefined;
}

function formPartsOf(parts: StoredParts, calendar: SourceCalendar): DateParts {
  const era: Era = calendar !== 'hijri' && parts.year < 1 ? 'bce' : 'ce';
  return {
    precision: parts.day !== undefined ? 'day' : parts.month !== undefined ? 'month' : 'year',
    era,
    year: String(era === 'bce' ? 1 - parts.year : parts.year),
    month: parts.month === undefined ? '' : String(parts.month),
    day: parts.day === undefined ? '' : String(parts.day),
  };
}

/** The form that shows a stored date, or `null` for one this form cannot show (an instant). */
export function dateFormOfOriginal(original: DateOriginal): DateForm | null {
  if (original.form === 'window') {
    return {
      calendar: original.calendar,
      mode: 'between',
      from: formPartsOf(original.from, original.calendar),
      to: formPartsOf(original.to, original.calendar),
    };
  }
  if (original.precision === 'instant') {
    return null;
  }
  return {
    calendar: original.calendar,
    mode: 'on',
    from: formPartsOf(original, original.calendar),
    to: emptyDateParts(),
  };
}
