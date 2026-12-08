import { describe, expect, it } from 'vitest';

import {
  normalizeProductRule,
  productRuleSchema,
  RULE_KINDS,
  timingRuleSchema,
  UNAVAILABLE_PRODUCT_RULES,
} from './rules';
import type { ProductRule, TimingRule } from './rules';
import { uuid } from './testing/ids';

const X = uuid(1);
const Y = uuid(2);
const start = (eventId: string) => ({ eventId, endpoint: 'start' as const });
const end = (eventId: string) => ({ eventId, endpoint: 'end' as const });

const NOT_REQUIRED = {
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
};

const BOUND = { lower: '-100', lowerInclusive: true, upper: '-50', upperInclusive: false };

const DATE = {
  definitionSchemaVersion: 1,
  originalText: '3 Rabi I 2 AH',
  normalizationState: 'normalized',
  normalizationPolicyVersion: 'civil-axis-v1',
  sourceCalendar: 'hijri',
  sourcePrecision: 'day',
  yearCountForm: null,
  definition: {
    original: { form: 'date', calendar: 'hijri', precision: 'day', year: 2, month: 3, day: 3 },
    bound: BOUND,
    approximate: false,
  },
};

const ELAPSED = { unit: 'days', min: '3', max: '5' };

/** One valid stored rule for each of the nine database kinds. */
const VALID: Record<(typeof RULE_KINDS)[number], Record<string, unknown>> = {
  occurrence_window: { kind: 'occurrence_window', eventA: { eventId: X }, ...DATE },
  endpoint_window: { kind: 'endpoint_window', eventA: start(X), ...DATE },
  endpoint_order: {
    kind: 'endpoint_order',
    eventA: end(X),
    eventB: start(Y),
    definition: { strict: true },
    ...NOT_REQUIRED,
  },
  elapsed_gap: {
    kind: 'elapsed_gap',
    eventA: end(X),
    eventB: start(Y),
    definition: ELAPSED,
    ...NOT_REQUIRED,
  },
  duration: { kind: 'duration', eventA: { eventId: X }, definition: ELAPSED, ...NOT_REQUIRED },
  equality: {
    kind: 'equality',
    eventA: start(X),
    eventB: start(Y),
    definition: {},
    ...NOT_REQUIRED,
  },
  containment: {
    kind: 'containment',
    eventA: { eventId: X },
    eventB: { eventId: Y },
    definition: {},
    ...NOT_REQUIRED,
  },
  age: {
    kind: 'age',
    eventA: start(X),
    eventB: start(Y),
    definition: { years: 63 },
    ...NOT_REQUIRED,
    sourceCalendar: 'hijri',
    yearCountForm: 'age',
  },
  elapsed_calendar_years: {
    kind: 'elapsed_calendar_years',
    eventA: start(X),
    eventB: end(Y),
    definition: { years: 3 },
    ...NOT_REQUIRED,
    sourceCalendar: 'hijri',
    yearCountForm: 'era',
  },
};

function accepts(rule: unknown): boolean {
  return timingRuleSchema.safeParse(rule).success;
}

function without(rule: Record<string, unknown>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(rule).filter(([name]) => name !== key));
}

describe('stored rule kinds', () => {
  it.each(RULE_KINDS)('accepts a valid %s rule', (kind) => {
    expect(accepts(VALID[kind])).toBe(true);
  });

  it('covers the nine kinds of the database check', () => {
    expect([...RULE_KINDS].sort()).toEqual(Object.keys(VALID).sort());
    expect(RULE_KINDS).toHaveLength(9);
  });

  it('rejects an unknown kind', () => {
    expect(accepts({ ...VALID.equality, kind: 'strictly_during' })).toBe(false);
  });

  it.each([
    ['endpoint_window', 'eventA'],
    ['endpoint_order', 'eventA'],
    ['endpoint_order', 'eventB'],
    ['elapsed_gap', 'eventB'],
    ['equality', 'eventB'],
    ['containment', 'eventB'],
    ['age', 'eventB'],
    ['elapsed_calendar_years', 'eventA'],
    ['occurrence_window', 'eventA'],
    ['duration', 'eventA'],
  ] as const)('rejects a %s rule missing %s', (kind, field) => {
    expect(accepts(without(VALID[kind], field))).toBe(false);
  });

  it('rejects a missing endpoint on a rule that needs endpoints', () => {
    expect(accepts({ ...VALID.endpoint_order, eventA: { eventId: X } })).toBe(false);
    expect(accepts({ ...VALID.endpoint_order, eventB: { eventId: Y } })).toBe(false);
    expect(accepts({ ...VALID.endpoint_window, eventA: { eventId: X } })).toBe(false);
    expect(accepts({ ...VALID.equality, eventA: { eventId: X } })).toBe(false);
    expect(accepts({ ...VALID.age, eventB: { eventId: Y } })).toBe(false);
  });

  it('rejects endpoints or a second event where the kind has none', () => {
    expect(accepts({ ...VALID.occurrence_window, eventA: start(X) })).toBe(false);
    expect(accepts({ ...VALID.occurrence_window, eventB: { eventId: Y } })).toBe(false);
    expect(accepts({ ...VALID.duration, eventA: start(X) })).toBe(false);
    expect(accepts({ ...VALID.endpoint_window, eventB: start(Y) })).toBe(false);
  });

  it('keeps containment whole-event: both events, no endpoints', () => {
    expect(accepts({ ...VALID.containment, eventA: start(X) })).toBe(false);
    expect(accepts({ ...VALID.containment, eventB: end(Y) })).toBe(false);
  });

  it('rejects an endpoint other than start or end', () => {
    expect(accepts({ ...VALID.endpoint_order, eventA: { eventId: X, endpoint: 'middle' } })).toBe(
      false,
    );
  });

  it('rejects an event id that is not a uuid', () => {
    expect(accepts({ ...VALID.duration, eventA: { eventId: 'hijra' } })).toBe(false);
  });

  it('rejects an unknown field and a wrong schema version', () => {
    expect(accepts({ ...VALID.equality, displayDate: 'x' })).toBe(false);
    expect(accepts({ ...VALID.equality, definitionSchemaVersion: 2 })).toBe(false);
  });
});

describe('date rules', () => {
  const date = (overrides: Record<string, unknown>) => ({ ...VALID.endpoint_window, ...overrides });
  const original = (fields: Record<string, unknown>) => ({
    ...DATE.definition,
    original: { ...DATE.definition.original, ...fields },
  });

  it('rejects a normalized date with no bound, no original, or no policy version', () => {
    expect(accepts(date({ definition: { ...DATE.definition, bound: null } }))).toBe(false);
    expect(accepts(date({ definition: { ...DATE.definition, original: null } }))).toBe(false);
    expect(accepts(date({ normalizationPolicyVersion: null }))).toBe(false);
  });

  it('rejects a policy version on a date that is not normalized', () => {
    expect(
      accepts(
        date({
          normalizationState: 'pending',
          definition: { ...DATE.definition, bound: null },
        }),
      ),
    ).toBe(false);
  });

  it('rejects non-finite, non-canonical, and numeric bounds', () => {
    for (const lower of ['NaN', 'Infinity', '-Infinity', '1.50', 5]) {
      expect(
        accepts(date({ definition: { ...DATE.definition, bound: { ...BOUND, lower } } })),
      ).toBe(false);
    }
  });

  it('rejects a bound that is empty or inverted', () => {
    expect(
      accepts(
        date({ definition: { ...DATE.definition, bound: { ...BOUND, lower: '5', upper: '5' } } }),
      ),
    ).toBe(false);
    expect(
      accepts(
        date({ definition: { ...DATE.definition, bound: { ...BOUND, lower: '9', upper: '5' } } }),
      ),
    ).toBe(false);
  });

  it('accepts pending (original text only) and approximate wording without a bound', () => {
    const pending = date({
      originalText: 'in the fifth year of the reign of al-Mamun',
      normalizationState: 'pending',
      normalizationPolicyVersion: null,
      sourceCalendar: null,
      sourcePrecision: null,
      definition: { original: null, bound: null, approximate: false },
    });
    expect(accepts(pending)).toBe(true);
    expect(accepts({ ...pending, originalText: null })).toBe(false);
    expect(accepts({ ...pending, originalText: '  ' })).toBe(false);

    const approximateDefinition = {
      original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1250 },
      bound: null,
      approximate: true,
    };
    const approximate = date({
      originalText: 'around 1250',
      normalizationState: 'not_required',
      normalizationPolicyVersion: null,
      sourceCalendar: 'gregorian',
      sourcePrecision: 'year',
      definition: approximateDefinition,
    });
    expect(accepts(approximate)).toBe(true);
    expect(
      accepts({
        ...approximate,
        definition: { ...approximateDefinition, approximate: false },
      }),
    ).toBe(false);
    expect(
      accepts({ ...approximate, definition: { ...approximateDefinition, bound: BOUND } }),
    ).toBe(false);
  });

  describe('a tolerance and the intercalation flag in the original date', () => {
    const yearOf = (calendar: string, extra: Record<string, unknown>) =>
      date({
        sourceCalendar: calendar,
        sourcePrecision: 'year',
        definition: {
          ...DATE.definition,
          original: { form: 'date', calendar, precision: 'year', year: 5, ...extra },
        },
      });

    it('keeps the years either side of a year, and only for a date known to the year', () => {
      expect(accepts(yearOf('gregorian', { toleranceYears: 5 }))).toBe(true);
      expect(accepts(yearOf('gregorian', { toleranceYears: -1 }))).toBe(false);
      expect(accepts(date({ definition: original({ toleranceYears: 5 }) }))).toBe(false);
    });

    it('keeps the intercalation flag and its days for a Hijri date only', () => {
      expect(accepts(yearOf('hijri', { intercalationUncertain: true }))).toBe(true);
      expect(
        accepts(yearOf('hijri', { intercalationUncertain: true, intercalationToleranceDays: 10 })),
      ).toBe(true);
      expect(accepts(yearOf('julian', { intercalationUncertain: true }))).toBe(false);
    });

    it('needs the flag for the days, and at least the sighting tolerance', () => {
      expect(accepts(yearOf('hijri', { intercalationToleranceDays: 10 }))).toBe(false);
      expect(
        accepts(yearOf('hijri', { intercalationUncertain: true, intercalationToleranceDays: 1 })),
      ).toBe(false);
    });
  });

  it('accepts an explicit window between two dates', () => {
    expect(
      accepts(
        date({
          sourcePrecision: 'window',
          definition: {
            ...DATE.definition,
            original: {
              form: 'window',
              calendar: 'hijri',
              from: { year: 1, month: 1 },
              to: { year: 2 },
            },
          },
        }),
      ),
    ).toBe(true);
  });

  it('requires components to match the precision, and a day to have a month', () => {
    expect(accepts(date({ definition: original({ day: undefined }) }))).toBe(false);
    expect(accepts(date({ definition: original({ precision: 'year' }) }))).toBe(false);
    expect(accepts(date({ definition: original({ precision: 'month', day: undefined }) }))).toBe(
      false,
    );
    expect(
      accepts(
        date({
          sourcePrecision: 'year',
          definition: original({ precision: 'year', month: undefined, day: undefined }),
        }),
      ),
    ).toBe(true);
    expect(
      accepts(
        date({
          definition: {
            ...DATE.definition,
            original: {
              form: 'window',
              calendar: 'hijri',
              from: { year: 1, day: 3 },
              to: { year: 2 },
            },
          },
          sourcePrecision: 'window',
        }),
      ),
    ).toBe(false);
  });

  it('allows astronomical years for Gregorian and Julian but not a Hijri year below 1', () => {
    expect(
      accepts(
        date({
          sourceCalendar: 'julian',
          sourcePrecision: 'year',
          definition: {
            ...DATE.definition,
            original: { form: 'date', calendar: 'julian', precision: 'year', year: -1 },
          },
        }),
      ),
    ).toBe(true);
    expect(
      accepts(
        date({
          sourcePrecision: 'year',
          definition: original({ precision: 'year', year: 0, month: undefined, day: undefined }),
        }),
      ),
    ).toBe(false);
  });

  it('requires the calendar and precision columns to mirror the original', () => {
    expect(accepts(date({ sourceCalendar: 'julian' }))).toBe(false);
    expect(accepts(date({ sourcePrecision: 'month' }))).toBe(false);
    expect(accepts(date({ sourceCalendar: null }))).toBe(false);
  });

  describe('an instant', () => {
    const instant = (fields: Record<string, unknown>) =>
      date({
        sourceCalendar: 'gregorian',
        sourcePrecision: 'instant',
        definition: original({
          calendar: 'gregorian',
          precision: 'instant',
          year: 622,
          month: 7,
          day: 19,
          secondOfDay: 43_200,
          ...fields,
        }),
      });

    it('needs a whole second of the day from 0 to 86399', () => {
      expect(accepts(instant({}))).toBe(true);
      expect(accepts(instant({ secondOfDay: 0 }))).toBe(true);
      expect(accepts(instant({ secondOfDay: 86_399 }))).toBe(true);
      expect(accepts(instant({ secondOfDay: undefined }))).toBe(false);
      for (const secondOfDay of [-1, 86_400, 0.5, '43200', null]) {
        expect(accepts(instant({ secondOfDay }))).toBe(false);
      }
    });

    it('is not offered for the Hijri calendar, whose days are widened by a tolerance', () => {
      expect(accepts(instant({ calendar: 'hijri' }))).toBe(false);
      expect(accepts({ ...instant({ calendar: 'hijri' }), sourceCalendar: 'hijri' })).toBe(false);
    });

    it('is the only precision with a second of the day', () => {
      expect(accepts(date({ definition: original({ secondOfDay: 0 }) }))).toBe(false);
      expect(
        accepts(
          date({
            sourcePrecision: 'year',
            definition: original({
              precision: 'year',
              month: undefined,
              day: undefined,
              secondOfDay: 0,
            }),
          }),
        ),
      ).toBe(false);
    });
  });

  it('rejects an out-of-range month or day, and a month name', () => {
    expect(accepts(date({ definition: original({ month: 13 }) }))).toBe(false);
    expect(accepts(date({ definition: original({ day: 0 }) }))).toBe(false);
    expect(accepts(date({ definition: original({ month: 'Rabi' }) }))).toBe(false);
  });
});

describe('elapsed gaps and durations', () => {
  const gap = (definition: unknown) => ({ ...VALID.elapsed_gap, definition });
  const duration = (definition: unknown) => ({ ...VALID.duration, definition });

  it.each(['seconds', 'minutes', 'hours', 'days'])('accepts the unit %s', (unit) => {
    expect(accepts(gap({ unit, min: '1', max: null }))).toBe(true);
    expect(accepts(duration({ unit, min: null, max: '1.5' }))).toBe(true);
  });

  it.each(['weeks', 'months', 'years', 'calendar_months', 'calendar_years'])(
    'rejects the unit %s: months and years go through the age rules',
    (unit) => {
      expect(accepts(gap({ unit, min: '1', max: '2' }))).toBe(false);
      expect(accepts(duration({ unit, min: '1', max: '2' }))).toBe(false);
    },
  );

  it.each(['NaN', 'Infinity', '-Infinity', '1e3', '2.50', '+1', ''])(
    'rejects the non-finite or non-canonical constant %j',
    (amount) => {
      expect(accepts(gap({ unit: 'days', min: amount, max: null }))).toBe(false);
      expect(accepts(duration({ unit: 'days', min: null, max: amount }))).toBe(false);
    },
  );

  it('rejects a JSON number and a negative amount', () => {
    expect(accepts(gap({ unit: 'days', min: 3, max: null }))).toBe(false);
    expect(accepts(gap({ unit: 'days', min: '-1', max: null }))).toBe(false);
  });

  it('needs a minimum or a maximum, and the minimum cannot exceed the maximum', () => {
    expect(accepts(gap({ unit: 'days', min: null, max: null }))).toBe(false);
    expect(accepts(gap({ unit: 'days', min: '5', max: '3' }))).toBe(false);
    expect(accepts(gap({ unit: 'days', min: '10', max: '9' }))).toBe(false);
    expect(accepts(gap({ unit: 'days', min: '3', max: '3' }))).toBe(true);
    expect(accepts(gap({ unit: 'days', min: '0', max: null }))).toBe(true);
  });
});

describe('age and elapsed calendar years', () => {
  it('rejects an age rule without a calendar (plan 5.9)', () => {
    expect(accepts({ ...VALID.age, sourceCalendar: null })).toBe(false);
    expect(accepts(without(VALID.age, 'sourceCalendar'))).toBe(false);
    expect(accepts({ ...VALID.age, sourceCalendar: 'lunar' })).toBe(false);
  });

  it('rejects calendar years without a calendar or without a year-count form', () => {
    expect(accepts({ ...VALID.elapsed_calendar_years, sourceCalendar: null })).toBe(false);
    expect(accepts({ ...VALID.elapsed_calendar_years, yearCountForm: null })).toBe(false);
    expect(accepts({ ...VALID.elapsed_calendar_years, yearCountForm: 'about' })).toBe(false);
  });

  it('gives an age rule the age form only', () => {
    expect(accepts({ ...VALID.age, yearCountForm: 'era' })).toBe(false);
    expect(accepts({ ...VALID.age, yearCountForm: null })).toBe(false);
  });

  it('accepts both year-count forms for calendar years, and every source calendar', () => {
    for (const yearCountForm of ['age', 'era']) {
      expect(accepts({ ...VALID.elapsed_calendar_years, yearCountForm })).toBe(true);
    }
    for (const sourceCalendar of ['gregorian', 'julian', 'hijri']) {
      expect(accepts({ ...VALID.age, sourceCalendar })).toBe(true);
    }
  });

  it('needs a whole number of years, and the era form counts from 1', () => {
    for (const years of [-1, 1.5, '3', Number.NaN, Number.POSITIVE_INFINITY, null]) {
      expect(accepts({ ...VALID.age, definition: { years } })).toBe(false);
    }
    expect(accepts({ ...VALID.age, definition: { years: 0 } })).toBe(true);
    expect(
      accepts({
        ...VALID.elapsed_calendar_years,
        yearCountForm: 'era',
        definition: { years: 0 },
      }),
    ).toBe(false);
    expect(
      accepts({
        ...VALID.elapsed_calendar_years,
        yearCountForm: 'age',
        definition: { years: 0 },
      }),
    ).toBe(true);
  });

  it('rejects a calendar or year-count form on a kind that has none', () => {
    expect(accepts({ ...VALID.equality, sourceCalendar: 'hijri' })).toBe(false);
    expect(accepts({ ...VALID.equality, yearCountForm: 'age' })).toBe(false);
  });

  it('rejects a normalization state or policy version on relation rules', () => {
    expect(accepts({ ...VALID.equality, normalizationState: 'pending' })).toBe(false);
    expect(accepts({ ...VALID.equality, normalizationPolicyVersion: 'civil-axis-v1' })).toBe(false);
  });
});

describe('product rules (plan 5.8)', () => {
  const store = (rule: unknown): TimingRule => {
    const parsed = productRuleSchema.parse(rule);
    const stored = normalizeProductRule(parsed);
    expect(timingRuleSchema.safeParse(stored).success).toBe(true);
    return stored;
  };

  it('X before Y is a strict order from the end of X to the start of Y', () => {
    expect(store({ kind: 'before', x: X, y: Y })).toMatchObject({
      kind: 'endpoint_order',
      eventA: end(X),
      eventB: start(Y),
      definition: { strict: true },
    });
  });

  it('X after Y normalizes to Y.end < X.start', () => {
    expect(store({ kind: 'after', x: X, y: Y })).toMatchObject({
      kind: 'endpoint_order',
      eventA: end(Y),
      eventB: start(X),
      definition: { strict: true },
    });
  });

  it('X starts before Y is a strict start-to-start order', () => {
    expect(store({ kind: 'starts_before', x: X, y: Y })).toMatchObject({
      kind: 'endpoint_order',
      eventA: start(X),
      eventB: start(Y),
      definition: { strict: true },
    });
  });

  it('X at or before Y is a non-strict order between the endpoints the author chose', () => {
    expect(store({ kind: 'at_or_before', x: end(X), y: end(Y) })).toMatchObject({
      kind: 'endpoint_order',
      eventA: end(X),
      eventB: end(Y),
      definition: { strict: false },
    });
    expect(productRuleSchema.safeParse({ kind: 'at_or_before', x: X, y: Y }).success).toBe(false);
  });

  it('strictly before and same instant compare the endpoints the author chose', () => {
    expect(store({ kind: 'strictly_before', x: start(X), y: end(Y) })).toMatchObject({
      kind: 'endpoint_order',
      eventA: start(X),
      eventB: end(Y),
      definition: { strict: true },
    });
    expect(store({ kind: 'same_instant', x: end(X), y: end(Y) })).toMatchObject({
      kind: 'equality',
      eventA: end(X),
      eventB: end(Y),
    });
    expect(productRuleSchema.safeParse({ kind: 'strictly_before', x: X, y: Y }).success).toBe(
      false,
    );
    expect(productRuleSchema.safeParse({ kind: 'same_instant', x: X, y: Y }).success).toBe(false);
  });

  it('same time is start = start, and meets is end = start', () => {
    expect(store({ kind: 'same_time', x: X, y: Y })).toMatchObject({
      kind: 'equality',
      eventA: start(X),
      eventB: start(Y),
    });
    expect(store({ kind: 'meets', x: X, y: Y })).toMatchObject({
      kind: 'equality',
      eventA: end(X),
      eventB: start(Y),
    });
  });

  it('X contained in Y is whole-event containment with X inside Y', () => {
    expect(store({ kind: 'contained_in', x: X, y: Y })).toMatchObject({
      kind: 'containment',
      eventA: { eventId: X },
      eventB: { eventId: Y },
    });
  });

  it('a gap runs from the end of X to the start of Y, and a duration belongs to one event', () => {
    expect(store({ kind: 'gap', x: X, y: Y, elapsed: ELAPSED })).toMatchObject({
      kind: 'elapsed_gap',
      eventA: end(X),
      eventB: start(Y),
      definition: ELAPSED,
    });
    expect(store({ kind: 'duration', x: X, elapsed: ELAPSED })).toMatchObject({
      kind: 'duration',
      eventA: { eventId: X },
      definition: ELAPSED,
    });
  });

  it('a gap can run between the endpoints the author chose, and names the usual ones by default', () => {
    expect(
      store({ kind: 'gap', x: X, xEndpoint: 'start', y: Y, yEndpoint: 'end', elapsed: ELAPSED }),
    ).toMatchObject({ kind: 'elapsed_gap', eventA: start(X), eventB: end(Y) });
    expect(store({ kind: 'gap', x: X, y: Y, yEndpoint: 'end', elapsed: ELAPSED })).toMatchObject({
      eventA: end(X),
      eventB: end(Y),
    });
  });

  it('rejects a gap in months or years', () => {
    for (const unit of ['months', 'years']) {
      expect(
        productRuleSchema.safeParse({
          kind: 'gap',
          x: X,
          y: Y,
          elapsed: { unit, min: '1', max: '2' },
        }).success,
      ).toBe(false);
    }
  });

  it('an endpoint date is an endpoint window, or an occurrence window with no endpoint', () => {
    const dateFields = {
      originalText: DATE.originalText,
      normalizationState: DATE.normalizationState,
      normalizationPolicyVersion: DATE.normalizationPolicyVersion,
      definition: DATE.definition,
    };
    expect(store({ kind: 'endpoint_date', x: start(X), date: dateFields })).toMatchObject({
      kind: 'endpoint_window',
      eventA: start(X),
      sourceCalendar: 'hijri',
      sourcePrecision: 'day',
    });
    expect(store({ kind: 'endpoint_date', x: { eventId: X }, date: dateFields })).toMatchObject({
      kind: 'occurrence_window',
      eventA: { eventId: X },
    });
    expect(
      productRuleSchema.safeParse({
        kind: 'endpoint_date',
        x: start(X),
        date: { ...dateFields, definition: { ...DATE.definition, bound: null } },
      }).success,
    ).toBe(false);
  });

  it('age at event measures from the start of the lifespan to the start of the event', () => {
    expect(
      store({ kind: 'age_at_event', lifespanEventId: X, eventId: Y, years: 63, calendar: 'hijri' }),
    ).toMatchObject({
      kind: 'age',
      eventA: start(X),
      eventB: start(Y),
      definition: { years: 63 },
      sourceCalendar: 'hijri',
      yearCountForm: 'age',
    });
  });

  it('age at event can run between the endpoints the author chose', () => {
    expect(
      store({
        kind: 'age_at_event',
        lifespanEventId: X,
        lifespanEndpoint: 'end',
        eventId: Y,
        eventEndpoint: 'end',
        years: 63,
        calendar: 'hijri',
      }),
    ).toMatchObject({ kind: 'age', eventA: end(X), eventB: end(Y), yearCountForm: 'age' });
  });

  it('age at event needs a calendar', () => {
    expect(
      productRuleSchema.safeParse({
        kind: 'age_at_event',
        lifespanEventId: X,
        eventId: Y,
        years: 63,
      }).success,
    ).toBe(false);
  });

  it('N calendar years after records the calendar and the year-count form the author chose', () => {
    expect(
      store({
        kind: 'calendar_years_after',
        from: start(X),
        to: start(Y),
        years: 3,
        calendar: 'julian',
        form: 'era',
      }),
    ).toMatchObject({
      kind: 'elapsed_calendar_years',
      eventA: start(X),
      eventB: start(Y),
      definition: { years: 3 },
      sourceCalendar: 'julian',
      yearCountForm: 'era',
    });
    const incomplete = { kind: 'calendar_years_after', from: start(X), to: start(Y), years: 3 };
    expect(productRuleSchema.safeParse({ ...incomplete, form: 'age' }).success).toBe(false);
    expect(productRuleSchema.safeParse({ ...incomplete, calendar: 'hijri' }).success).toBe(false);
    expect(
      productRuleSchema.safeParse({ ...incomplete, calendar: 'hijri', form: 'era', years: 0 })
        .success,
    ).toBe(false);
  });

  it.each(Object.entries(UNAVAILABLE_PRODUCT_RULES))(
    'rejects %s with the reason',
    (kind, reason) => {
      const result = productRuleSchema.safeParse({ kind, x: X, y: Y });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.message)).toContain(reason);
    },
  );

  it('never turns strictly during into containment', () => {
    expect(productRuleSchema.safeParse({ kind: 'strictly_during', x: X, y: Y }).success).toBe(
      false,
    );
    expect(UNAVAILABLE_PRODUCT_RULES.strictly_during).toMatch(/never treated as inclusive/);
  });
});

describe('every section 5.8 row', () => {
  /** What the editor offers beyond the rows: the same rules between any endpoints. */
  const EXTRA_KINDS = ['strictly_before', 'same_instant'];

  /** The rows of plan 5.8 and what the model does with each. */
  const ROWS: [row: string, kind: string, outcome: 'rule' | 'rejected'][] = [
    ['X before Y', 'before', 'rule'],
    ['X after Y', 'after', 'rule'],
    ['X starts before Y', 'starts_before', 'rule'],
    ['X at or before Y', 'at_or_before', 'rule'],
    ['Same time', 'same_time', 'rule'],
    ['X meets Y', 'meets', 'rule'],
    ['X contained in Y', 'contained_in', 'rule'],
    ['X strictly during Y', 'strictly_during', 'rejected'],
    ['Gap between X and Y', 'gap', 'rule'],
    ['Duration of X', 'duration', 'rule'],
    ['Endpoint date', 'endpoint_date', 'rule'],
    ['Age at event', 'age_at_event', 'rule'],
    ['N calendar years after', 'calendar_years_after', 'rule'],
    ['Participation', 'participation', 'rejected'],
    ['Lifespan', 'lifespan', 'rejected'],
  ];

  const AUTHOR_KINDS = productRuleSchema.options.map((option) => option.shape.kind.value);

  it('lists all fifteen rows', () => {
    expect(ROWS).toHaveLength(15);
  });

  it.each(ROWS)('%s has a schema or an explicit rejection', (_row, kind, outcome) => {
    if (outcome === 'rule') {
      expect(AUTHOR_KINDS).toContain(kind);
      expect(kind in UNAVAILABLE_PRODUCT_RULES).toBe(false);
    } else {
      expect(AUTHOR_KINDS).not.toContain(kind);
      expect(kind in UNAVAILABLE_PRODUCT_RULES).toBe(true);
    }
  });

  it('has no author rule outside the table', () => {
    const tabled = ROWS.filter(([, , outcome]) => outcome === 'rule').map(([, kind]) => kind);
    expect([...AUTHOR_KINDS].sort()).toEqual([...tabled, ...EXTRA_KINDS].sort());
  });

  it('maps every author rule to a valid stored rule of a database kind', () => {
    const samples: ProductRule[] = [
      { kind: 'before', x: X, y: Y },
      { kind: 'after', x: X, y: Y },
      { kind: 'starts_before', x: X, y: Y },
      { kind: 'at_or_before', x: start(X), y: end(Y) },
      { kind: 'strictly_before', x: start(X), y: end(Y) },
      { kind: 'same_instant', x: end(X), y: end(Y) },
      { kind: 'same_time', x: X, y: Y },
      { kind: 'meets', x: X, y: Y },
      { kind: 'contained_in', x: X, y: Y },
      { kind: 'gap', x: X, y: Y, elapsed: { unit: 'hours', min: '1', max: null } },
      { kind: 'duration', x: X, elapsed: { unit: 'hours', min: '1', max: null } },
      {
        kind: 'age_at_event',
        lifespanEventId: X,
        eventId: Y,
        years: 40,
        calendar: 'gregorian',
      },
      {
        kind: 'calendar_years_after',
        from: start(X),
        to: start(Y),
        years: 1,
        calendar: 'hijri',
        form: 'age',
      },
    ];
    for (const sample of samples) {
      const stored = normalizeProductRule(sample);
      expect(RULE_KINDS).toContain(stored.kind);
      expect(timingRuleSchema.safeParse(stored).success).toBe(true);
    }
  });
});
