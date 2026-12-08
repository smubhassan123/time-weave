import {
  AXIS_POLICY_ID,
  CalendarError,
  HIJRI_DAY_TOLERANCE,
  exactInstantOnDay,
  getCalendar,
  normalizeDate,
} from '@/shared/calendar';
import type { Bucket, DateFields, DateInput, NormalizedDate } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import { DATE_NOTE_MAX } from '@/shared/model';
import type { DateOriginal, DateRuleFields, NumrangeBounds, SourceCalendar } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.date;

/**
 * A date as the author fills it in (plan 5.4): a calendar, then either one date or a window
 * between two. Every input is a string, as typed. This file turns it into the fields of a date
 * rule through the calendar module, and back from a stored rule. It never works out a bound
 * itself.
 */

export const DATE_PRECISIONS = ['year', 'month', 'day', 'instant'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

/** The year as the author reads it: CE or BCE in the solar calendars. Hijri years have no era. */
export const ERAS = ['ce', 'bce'] as const;
export type Era = (typeof ERAS)[number];

/**
 * One date, a window between two, or only the author's words: `pending` saves them as written
 * to be placed later, and `around` as approximate wording that needs no placing. Neither gives
 * a bound (plan 1.5: a missing date stays missing).
 */
export const DATE_MODES = ['on', 'between', 'pending', 'around'] as const;

export interface DateParts {
  precision: DatePrecision;
  /** Only for the solar calendars. */
  era: Era;
  year: string;
  month: string;
  day: string;
  /** The time of day of an instant, `hh:mm` or `hh:mm:ss`; unused at any other precision. */
  time: string;
}

export interface DateForm {
  calendar: SourceCalendar;
  mode: (typeof DATE_MODES)[number];
  /** The date, or the first date of the window. */
  from: DateParts;
  /** The last date of the window; unused when `mode` is `on`. */
  to: DateParts;
  /** "Around": approximate wording, which bounds nothing unless it has a tolerance (plan 5.12). */
  approximate: boolean;
  /** Whole years either side of an approximate year; empty for none. */
  toleranceYears: string;
  /** Hijri only: an early date that pre-Islamic intercalation may have shifted (plan 5.3). */
  intercalationUncertain: boolean;
  /** Whole days either side of that date; empty leaves it pending, never adjusted silently. */
  intercalationDays: string;
  /** The author's own wording of the date, shown to readers beside it; empty for none. */
  note: string;
  /** For `pending` and `around`: the date as the sources word it, with no calendar parts. */
  wording: string;
}

export const emptyDateParts = (): DateParts => ({
  precision: 'year',
  era: 'ce',
  year: '',
  month: '',
  day: '',
  time: '',
});

export const emptyDateForm = (): DateForm => ({
  calendar: 'hijri',
  mode: 'on',
  from: emptyDateParts(),
  to: emptyDateParts(),
  approximate: false,
  toleranceYears: '',
  intercalationUncertain: false,
  intercalationDays: '',
  note: '',
  wording: '',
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

/** What the author asked of a single date beyond its parts, once the hidden choices are dropped. */
interface Extras {
  readonly approximate: boolean;
  readonly toleranceYears: number | null;
  readonly intercalationUncertain: boolean;
  readonly intercalationDays: number | null;
}

type ExtrasResult =
  { readonly ok: true; readonly extras: Extras } | { readonly ok: false; readonly message: string };

/**
 * The tolerance applies only to an approximate date, and the intercalation flag only to a
 * Hijri one; a choice made for another calendar and then hidden is ignored.
 */
function readExtras(form: DateForm): ExtrasResult {
  const uncertain = form.calendar === 'hijri' && form.intercalationUncertain;
  if (form.approximate && uncertain) {
    return { ok: false, message: text.errors.approximateAndIntercalation };
  }
  let toleranceYears: number | null = null;
  if (form.approximate && form.toleranceYears.trim() !== '') {
    toleranceYears = wholeNumber(form.toleranceYears, 0, 999);
    if (toleranceYears === null) {
      return { ok: false, message: text.errors.tolerance };
    }
    if (form.from.precision !== 'year') {
      return { ok: false, message: text.errors.toleranceNeedsYear };
    }
  }
  let intercalationDays: number | null = null;
  if (uncertain && form.intercalationDays.trim() !== '') {
    intercalationDays = wholeNumber(form.intercalationDays, HIJRI_DAY_TOLERANCE, 9999);
    if (intercalationDays === null) {
      return {
        ok: false,
        message: fillTemplate(text.errors.intercalationDays, { min: HIJRI_DAY_TOLERANCE }),
      };
    }
  }
  return {
    ok: true,
    extras: {
      approximate: form.approximate,
      toleranceYears,
      intercalationUncertain: uncertain,
      intercalationDays,
    },
  };
}

function singleDateOriginal(form: DateForm, fields: DateFields, extras: Extras): DateOriginal {
  return {
    form: 'date',
    calendar: form.calendar,
    precision: form.from.precision,
    ...partsOf(fields),
    ...(extras.toleranceYears === null ? {} : { toleranceYears: extras.toleranceYears }),
    ...(extras.intercalationUncertain
      ? {
          intercalationUncertain: true as const,
          ...(extras.intercalationDays === null
            ? {}
            : { intercalationToleranceDays: extras.intercalationDays }),
        }
      : {}),
  };
}

function dateInputOf(fields: DateFields, wording: string, extras: Extras): DateInput {
  return {
    kind: 'date',
    date: fields,
    text: wording,
    ...(extras.approximate ? { approximate: true } : {}),
    ...(extras.toleranceYears === null ? {} : { toleranceYears: extras.toleranceYears }),
    ...(extras.intercalationUncertain
      ? {
          intercalationUncertain: true,
          ...(extras.intercalationDays === null
            ? {}
            : { intercalationToleranceDays: extras.intercalationDays }),
        }
      : {}),
  };
}

type NoteResult =
  | { readonly ok: true; readonly note: { readonly note?: string } }
  | { readonly ok: false; readonly message: string };

function readNote(form: DateForm): NoteResult {
  const written = form.note.trim();
  if (written.length > DATE_NOTE_MAX) {
    return { ok: false, message: fillTemplate(text.errors.note, { max: DATE_NOTE_MAX }) };
  }
  return { ok: true, note: written === '' ? {} : { note: written } };
}

/** The author's words with no date parts: saved as written, never given a bound. */
function wordingFields(form: DateForm): DateResult {
  const wording = form.wording.trim();
  if (wording === '') {
    return { ok: false, message: text.errors.wording };
  }
  const noted = readNote(form);
  if (!noted.ok) {
    return noted;
  }
  const around = form.mode === 'around';
  return {
    ok: true,
    fields: {
      originalText: wording,
      normalizationState: around ? 'not_required' : 'pending',
      normalizationPolicyVersion: null,
      definition: {
        original: null,
        bound: null,
        approximate: around || form.approximate,
        ...noted.note,
      },
    },
  };
}

const HOURS_PER_DAY = 24;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;

/** Whole seconds after midnight of `hh:mm` or `hh:mm:ss`, or `null`. */
function secondOfDayOf(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (match === null) {
    return null;
  }
  const [hours, minutes, seconds] = [match[1], match[2], match[3]].map((part) => Number(part ?? 0));
  if (
    hours === undefined ||
    minutes === undefined ||
    seconds === undefined ||
    hours >= HOURS_PER_DAY ||
    minutes >= SECONDS_PER_MINUTE ||
    seconds >= SECONDS_PER_MINUTE
  ) {
    return null;
  }
  return hours * SECONDS_PER_HOUR + minutes * SECONDS_PER_MINUTE + seconds;
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** `hh:mm:ss` of a second of the day. */
function timeOfSecond(second: number): string {
  const hours = Math.floor(second / SECONDS_PER_HOUR);
  const minutes = Math.floor((second % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  return `${twoDigits(hours)}:${twoDigits(minutes)}:${twoDigits(second % SECONDS_PER_MINUTE)}`;
}

/** A day and a time of day: an exact instant `[t, t]`, which only a solar day has (plan 5.4). */
function instantFields(
  form: DateForm,
  fields: DateFields,
  note: { readonly note?: string },
): DateResult {
  if (form.calendar === 'hijri') {
    return { ok: false, message: text.errors.instantHijri };
  }
  const second = secondOfDayOf(form.from.time);
  if (second === null) {
    return { ok: false, message: text.errors.time };
  }
  const { year, month, day } = fields;
  if (month === undefined || day === undefined) {
    return { ok: false, message: text.errors.day };
  }
  const bucket = { precision: 'day', year, month, day } as const;
  try {
    return {
      ok: true,
      fields: {
        originalText: fillTemplate(text.instantWording, {
          day: getCalendar(form.calendar).label(bucket),
          time: timeOfSecond(second),
        }),
        normalizationState: 'normalized',
        normalizationPolicyVersion: AXIS_POLICY_ID,
        definition: {
          original: {
            form: 'date',
            calendar: form.calendar,
            precision: 'instant',
            ...partsOf(fields),
            secondOfDay: second,
          },
          bound: exactInstantOnDay(form.calendar, bucket, second),
          approximate: false,
          ...note,
        },
      },
    };
  } catch (error) {
    if (error instanceof CalendarError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

/**
 * The saved fields of the date the author entered, or what is wrong with it. The window comes
 * from `normalizeDate`: a known day, month, or year is its whole bucket, and "between" runs
 * from the start of the first date to the end of the last. An approximate date with no
 * tolerance saves its label only, and an intercalation-uncertain Hijri date with no days stays
 * pending with its words (plan 5.3, 5.12). Nothing here guesses a bound.
 */
export function dateRuleFields(form: DateForm): DateResult {
  const { calendar } = form;
  const plugin = getCalendar(calendar);
  if (form.mode === 'pending' || form.mode === 'around') {
    return wordingFields(form);
  }
  const from = readParts(calendar, form.from);
  if (!from.ok) {
    return from;
  }
  const noted = readNote(form);
  if (!noted.ok) {
    return noted;
  }
  const { note } = noted;
  if (form.mode === 'on' && form.from.precision === 'instant') {
    return instantFields(form, from.fields, note);
  }
  let wording: string;
  let original: DateOriginal;
  let normalized: NormalizedDate;
  if (form.mode === 'on') {
    const read = readExtras(form);
    if (!read.ok) {
      return read;
    }
    wording = plugin.label(from.bucket);
    original = singleDateOriginal(form, from.fields, read.extras);
    normalized = normalizeDate(dateInputOf(from.fields, wording, read.extras));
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
  switch (normalized.kind) {
    case 'window':
      return {
        ok: true,
        fields: {
          originalText: normalized.label ?? wording,
          normalizationState: 'normalized',
          normalizationPolicyVersion: AXIS_POLICY_ID,
          definition: {
            original,
            bound: normalized.window,
            approximate: normalized.basis === 'tolerance',
            ...note,
          },
        },
      };
    case 'approximate':
      return {
        ok: true,
        fields: {
          originalText: normalized.label,
          normalizationState: 'not_required',
          normalizationPolicyVersion: null,
          definition: { original, bound: null, approximate: true, ...note },
        },
      };
    case 'pending':
      return {
        ok: true,
        fields: {
          originalText: wording,
          normalizationState: 'pending',
          normalizationPolicyVersion: null,
          definition: { original, bound: null, approximate: false, ...note },
        },
      };
    case 'invalid':
      return { ok: false, message: normalized.reason };
    case 'unknown':
      return { ok: false, message: text.errors.unsupported };
    default:
      return assertNever(normalized);
  }
}

export type WindowResult =
  | { readonly ok: true; readonly window: NumrangeBounds }
  | { readonly ok: false; readonly message: string };

/**
 * The window a date bounds, for a place that needs one (the window a featured comparison opens
 * on), or what is wrong with the date. An approximate or pending date has no bound and is
 * refused; nothing here guesses one.
 */
export function dateWindow(form: DateForm): WindowResult {
  const read = dateRuleFields(form);
  if (!read.ok) {
    return read;
  }
  const { bound } = read.fields.definition;
  return bound === null
    ? { ok: false, message: text.errors.noWindow }
    : { ok: true, window: bound };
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
    time: '',
  };
}

/**
 * The form that shows a stored date rule: every date the app can store has one. A date with no
 * original (only its wording, saved as written or as approximate wording) is `pending` or
 * `around`. `approximate` and `note` are the stored rule's: they live beside the original.
 */
export function dateFormOfRule({
  originalText,
  normalizationState,
  definition: { original, approximate, note },
}: DateRuleFields): DateForm {
  const base = { ...emptyDateForm(), note: note ?? '', approximate };
  if (original === null) {
    return {
      ...base,
      mode: normalizationState === 'not_required' ? 'around' : 'pending',
      wording: originalText ?? '',
    };
  }
  if (original.form === 'window') {
    return {
      ...base,
      calendar: original.calendar,
      mode: 'between',
      from: formPartsOf(original.from, original.calendar),
      to: formPartsOf(original.to, original.calendar),
    };
  }
  const from = formPartsOf(original, original.calendar);
  return {
    ...base,
    calendar: original.calendar,
    from:
      original.precision === 'instant'
        ? { ...from, precision: 'instant', time: timeOfSecond(original.secondOfDay ?? 0) }
        : from,
    toleranceYears: original.toleranceYears === undefined ? '' : String(original.toleranceYears),
    intercalationUncertain: original.intercalationUncertain === true,
    intercalationDays:
      original.intercalationToleranceDays === undefined
        ? ''
        : String(original.intercalationToleranceDays),
  };
}
