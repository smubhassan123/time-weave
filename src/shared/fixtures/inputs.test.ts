import { describe, expect, it } from 'vitest';

import {
  exactInstantOnDay,
  getCalendar,
  hijriDualLabel,
  normalizeDate,
  validateWindow,
} from '@/shared/calendar';
import type { Bucket, DateFields, DayBucket, DateInput, NormalizedDate } from '@/shared/calendar';
import {
  dateFieldsSchema,
  normalizationStateSchema,
  numrangeBoundsSchema,
  productRuleSchema,
  RULE_KINDS,
  sourceCalendarSchema,
  sourcePrecisionSchema,
  UNAVAILABLE_PRODUCT_RULES,
} from '@/shared/model';
import type { DateOriginal, NumrangeBounds } from '@/shared/model';

import { fixtures } from './all-fixtures';
import { dateCases } from './date-cases';
import {
  calendarMeanings,
  normalizationStateMeanings,
  precisionMeanings,
  ruleKindMeanings,
} from './meanings';
import { rulesOf } from './testing/scenario';
import type { FixtureRule } from './types';
import { unsupportedInputs } from './unsupported';

const fields = (calendar: string, year: number, month?: number, day?: number): DateFields => ({
  calendar,
  year,
  ...(month === undefined ? {} : { month }),
  ...(day === undefined ? {} : { day }),
});

/** What the calendar module makes of a stored original date: the window it must equal. */
function calendarWindow(
  original: DateOriginal,
  text: string,
  toleranceYears?: number,
): NumrangeBounds {
  if (original.form === 'window') {
    return windowOf(
      normalizeDate({
        kind: 'between',
        from: fields(original.calendar, original.from.year, original.from.month, original.from.day),
        to: fields(original.calendar, original.to.year, original.to.month, original.to.day),
        text,
      }),
    );
  }
  if (original.precision === 'instant') {
    const day: DayBucket = {
      precision: 'day',
      year: original.year,
      month: original.month ?? 1,
      day: original.day ?? 1,
    };
    return exactInstantOnDay(original.calendar, day, original.secondOfDay ?? 0);
  }
  const input: DateInput = {
    kind: 'date',
    date: fields(original.calendar, original.year, original.month, original.day),
    text,
    ...(toleranceYears === undefined ? {} : { approximate: true, toleranceYears }),
  };
  return windowOf(normalizeDate(input));
}

function windowOf(result: NormalizedDate): NumrangeBounds {
  if (result.kind !== 'window') {
    throw new Error(`Expected a window, got ${result.kind}`);
  }
  return result.window;
}

/** The date rules among stored rules: the two kinds that carry a date. */
function dateRules(rules: FixtureRule[]) {
  return rules.flatMap(({ rule }) =>
    rule.kind === 'occurrence_window' || rule.kind === 'endpoint_window' ? [rule] : [],
  );
}

describe('every normalized date in a fixture', () => {
  it('equals what the calendar module normalizes its original to', () => {
    let checked = 0;
    for (const fixture of fixtures) {
      for (const rule of dateRules(rulesOf(fixture))) {
        const { original, bound } = rule.definition;
        if (original === null || bound === null || rule.originalText === null) {
          continue;
        }
        expect(calendarWindow(original, rule.originalText)).toEqual(bound);
        validateWindow(bound);
        expect(numrangeBoundsSchema.safeParse(bound).success).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });
});

describe('date cases', () => {
  it('have unique ids', () => {
    const ids = dateCases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const c of dateCases) {
    it(`${c.id}: window and stored fields match the calendar module`, () => {
      expect(calendarWindow(c.original, c.originalText, c.toleranceYears)).toEqual(c.window);
      const stored = {
        originalText: c.originalText,
        normalizationState: 'normalized',
        normalizationPolicyVersion: 'civil-axis-v1',
        definition: {
          original: c.original,
          bound: c.window,
          approximate: c.toleranceYears !== undefined,
        },
      };
      expect(dateFieldsSchema.safeParse(stored).success).toBe(true);
    });

    if (c.label !== undefined) {
      const label = c.label;
      it(`${c.id}: labels`, () => {
        if (c.original.form !== 'date' || c.original.precision === 'instant') {
          throw new Error('A labeled case is a Hijri date');
        }
        const { precision, year, month, day } = c.original;
        const bucket: Bucket =
          precision === 'year'
            ? { precision, year }
            : precision === 'month'
              ? { precision, year, month: month ?? 1 }
              : { precision, year, month: month ?? 1, day: day ?? 1 };
        expect(getCalendar('hijri').label(bucket)).toBe(label.source);
        expect(label.dual).toBe(hijriDualLabel(bucket));
      });
    }
  }

  it('calendar oracle windows of 1582 meet exactly (the day after 4 October Julian)', () => {
    const julian = dateCases.find((c) => c.id === 'date-oracle-1582-julian-last-day');
    const gregorian = dateCases.find((c) => c.id === 'date-oracle-1582-gregorian-first-day');
    expect(julian?.window.upper).toBe(gregorian?.window.lower);
  });

  it('keeps a year-only date from claiming 1 January', () => {
    const year = dateCases.find((c) => c.id === 'date-year-only');
    expect(year?.window.lowerInclusive).toBe(true);
    expect(year?.window.upperInclusive).toBe(false);
  });
});

describe('unsupported input (the Phase 0 exit gate)', () => {
  it('has unique ids', () => {
    const ids = unsupportedInputs.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers every rule the model refuses', () => {
    for (const kind of Object.keys(UNAVAILABLE_PRODUCT_RULES)) {
      expect(
        unsupportedInputs.some(
          (c) =>
            c.input.form === 'product_rule' && JSON.stringify(c.input.value).includes(`"${kind}"`),
        ),
      ).toBe(true);
    }
  });

  for (const c of unsupportedInputs) {
    it(`${c.id}: ${c.expected.kind}`, () => {
      if (c.input.form === 'product_rule') {
        const result = productRuleSchema.safeParse(c.input.value);
        expect(result.success).toBe(false);
        expect(c.expected.kind).toBe('rejected');
        if (c.expected.kind === 'rejected' && !result.success) {
          expect(c.expected.reason.trim()).not.toBe('');
          const kind = (c.input.value as { kind: string }).kind;
          if (Object.hasOwn(UNAVAILABLE_PRODUCT_RULES, kind)) {
            expect(result.error.issues.map((issue) => issue.message)).toContain(c.expected.reason);
          }
        }
        return;
      }
      const result = normalizeDate(c.input.value);
      expect(result.kind).toBe(c.expected.kind);
      // No bound is ever fabricated.
      expect('window' in result).toBe(false);
      if (c.expected.kind === 'pending' || c.expected.kind === 'approximate') {
        const { stored } = c.expected;
        expect(dateFieldsSchema.safeParse(stored).success).toBe(true);
        expect(stored.definition.bound).toBeNull();
        expect(stored.normalizationPolicyVersion).toBeNull();
        // The author's wording is kept.
        if (c.input.value.kind === 'date') {
          expect(stored.originalText).toBe(c.input.value.text);
        }
        if (result.kind === 'pending') {
          expect(result.text).toBe(stored.originalText);
        }
      }
    });
  }
});

describe('every accepted input has an explicit meaning', () => {
  const allRules = fixtures.flatMap(rulesOf);
  const storedDates = dateRules(allRules);

  it('has a meaning for each rule kind, precision, calendar, and normalization state', () => {
    expect(Object.keys(ruleKindMeanings).sort()).toEqual([...RULE_KINDS].sort());
    expect(Object.keys(precisionMeanings).sort()).toEqual(
      [...sourcePrecisionSchema.options].sort(),
    );
    expect(Object.keys(calendarMeanings).sort()).toEqual([...sourceCalendarSchema.options].sort());
    expect(Object.keys(normalizationStateMeanings).sort()).toEqual(
      [...normalizationStateSchema.options].sort(),
    );
    for (const text of [
      ...Object.values(ruleKindMeanings),
      ...Object.values(precisionMeanings),
      ...Object.values(calendarMeanings),
      ...Object.values(normalizationStateMeanings),
    ]) {
      expect(text.trim()).not.toBe('');
    }
  });

  it('uses every rule kind in a fixture', () => {
    const used = new Set(allRules.map(({ rule }) => rule.kind));
    expect([...RULE_KINDS].filter((kind) => !used.has(kind))).toEqual([]);
  });

  it('uses every source precision and calendar in a fixture', () => {
    const precisions = new Set<string>();
    const calendars = new Set<string>();
    for (const { sourcePrecision, sourceCalendar } of storedDates) {
      if (sourcePrecision !== null) {
        precisions.add(sourcePrecision);
      }
      if (sourceCalendar !== null) {
        calendars.add(sourceCalendar);
      }
    }
    for (const c of dateCases) {
      calendars.add(c.original.calendar);
      precisions.add(c.original.form === 'window' ? 'window' : c.original.precision);
    }
    expect(sourcePrecisionSchema.options.filter((p) => !precisions.has(p))).toEqual([]);
    expect(sourceCalendarSchema.options.filter((c) => !calendars.has(c))).toEqual([]);
  });

  it('uses every normalization state in a fixture', () => {
    const states = new Set<string>(storedDates.map((rule) => rule.normalizationState));
    for (const c of unsupportedInputs) {
      if (c.expected.kind === 'pending' || c.expected.kind === 'approximate') {
        states.add(c.expected.stored.normalizationState);
      }
    }
    expect(normalizationStateSchema.options.filter((s) => !states.has(s))).toEqual([]);
  });
});
