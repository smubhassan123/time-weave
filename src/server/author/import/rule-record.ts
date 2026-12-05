import 'server-only';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import type { DateForm, DateParts } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { normalizeProductRule, productRuleSchema } from '@/shared/model';
import type { TimingRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import { importDateSchema } from './records';
import type { ImportDate } from './records';

const text = strings.author.workspace.import.errors;

type Year = Pick<ImportDate, 'year' | 'month' | 'day' | 'era'>;

const partsOf = (date: Year): DateParts => ({
  ...emptyDateParts(),
  precision: date.day !== undefined ? 'day' : date.month !== undefined ? 'month' : 'year',
  era: date.era ?? 'ce',
  year: String(date.year),
  month: date.month === undefined ? '' : String(date.month),
  day: date.day === undefined ? '' : String(date.day),
});

/** The form of the editor for a date of the file, so it is read, bounded, and refused the same way. */
export function dateFormOf(date: ImportDate): DateForm {
  return {
    ...emptyDateForm(),
    calendar: date.calendar,
    mode: date.to === undefined ? 'on' : 'between',
    from: partsOf(date),
    to: date.to === undefined ? emptyDateParts() : partsOf(date.to),
    approximate: date.approximate ?? false,
    toleranceYears: date.toleranceYears === undefined ? '' : String(date.toleranceYears),
    intercalationUncertain: date.intercalationUncertain ?? false,
    intercalationDays: date.intercalationDays === undefined ? '' : String(date.intercalationDays),
    note: date.note ?? '',
  };
}

/** The keys of a product rule that hold an event: an id, or here a slug as well. */
const EVENT_KEYS = new Set(['x', 'y', 'eventId', 'lifespanEventId']);

/** The value with every event reference replaced by an id; `missing` collects the ones that name nothing. */
function withEventIds(
  value: unknown,
  eventId: (reference: string) => string | null,
  missing: string[],
): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => withEventIds(item, eventId, missing));
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => {
      if (EVENT_KEYS.has(key) && typeof inner === 'string') {
        const id = eventId(inner);
        if (id === null) {
          missing.push(inner);
        }
        return [key, id ?? inner];
      }
      return [key, withEventIds(inner, eventId, missing)];
    }),
  );
}

export type RuleOfRecord =
  | { readonly ok: true; readonly rule: TimingRule }
  | { readonly ok: false; readonly message: string };

/**
 * The stored rule a rule record stands for (plan 5.8). The record is a product rule of the
 * editor: an event is an id or a slug, and an `endpoint_date` rule's `date` is written as a
 * calendar and the parts known (`importDateSchema`) and is bounded by the calendar module.
 * `eventId` answers the id of an event named by an id or a slug, or `null`.
 */
export function ruleOfRecord(
  record: Readonly<Record<string, unknown>>,
  eventId: (reference: string) => string | null,
): RuleOfRecord {
  let rule: unknown = record;
  if (record.kind === 'endpoint_date') {
    const date = importDateSchema.safeParse(record.date);
    if (!date.success) {
      return {
        ok: false,
        message: fillTemplate(text.ruleDate, {
          message: date.error.issues.map((issue) => issue.message).join('; '),
        }),
      };
    }
    const fields = dateRuleFields(dateFormOf(date.data));
    if (!fields.ok) {
      return { ok: false, message: fillTemplate(text.ruleDate, { message: fields.message }) };
    }
    rule = { ...record, date: fields.fields };
  }
  const missing: string[] = [];
  const resolved = withEventIds(rule, eventId, missing);
  if (missing.length > 0) {
    return {
      ok: false,
      message: fillTemplate(text.unknownRecord, {
        ref: missing[0] ?? '',
        kind: text.kindOf.event,
      }),
    };
  }
  const product = productRuleSchema.safeParse(resolved);
  return product.success
    ? { ok: true, rule: normalizeProductRule(product.data) }
    : { ok: false, message: product.error.issues.map((issue) => issue.message).join('; ') };
}
