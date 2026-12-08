import { z } from 'zod';

import { HIJRI_DAY_TOLERANCE, SECONDS_PER_DAY } from '@/shared/calendar';
import { assertNever } from '@/shared/helpers';

import { compareDecimalStrings, decimalStringSchema, numrangeBoundsSchema } from './bounds';
import { endpointSchema, idSchema, nonBlankSchema } from './primitives';

/**
 * Timing rules (plan 5.8, 5.9, 6.4). Two layers:
 *
 * - The stored rule, `timingRuleSchema`, mirrors `timing_rule_versions`: a union on `kind` over
 *   the nine database kinds, each with its own definition payload, and the checks the database
 *   makes (endpoints per kind, calendar and year-count form for age rules, a policy version
 *   exactly when normalized).
 * - The author-facing product rule, `productRuleSchema`, is what the editor offers (the 5.8
 *   rows). `normalizeProductRule` maps each to a stored rule.
 *
 * This file checks structure only. Whether a month or day exists in a calendar, and the
 * normalized bounds themselves, belong to the calendar module (M9 to M11).
 */

export const DEFINITION_SCHEMA_VERSION = 1;

export const RULE_KINDS = [
  'occurrence_window',
  'endpoint_window',
  'endpoint_order',
  'elapsed_gap',
  'duration',
  'equality',
  'containment',
  'age',
  'elapsed_calendar_years',
] as const;

export const sourceCalendarSchema = z.enum(['gregorian', 'julian', 'hijri']);
export type SourceCalendar = z.infer<typeof sourceCalendarSchema>;

export const sourcePrecisionSchema = z.enum(['instant', 'day', 'month', 'year', 'window']);
export type SourcePrecision = z.infer<typeof sourcePrecisionSchema>;

/** `age`: "N full years after". `era`: "in the Nth year after" (plan 5.9). */
export const yearCountFormSchema = z.enum(['age', 'era']);
export type YearCountForm = z.infer<typeof yearCountFormSchema>;

export const normalizationStateSchema = z.enum(['normalized', 'pending', 'not_required']);
export type NormalizationState = z.infer<typeof normalizationStateSchema>;

const eventRefSchema = z.strictObject({ eventId: idSchema });
const endpointRefSchema = z.strictObject({ eventId: idSchema, endpoint: endpointSchema });

// Dates ---------------------------------------------------------------------------------------

type CalendarName = z.infer<typeof sourceCalendarSchema>;

/** The Hijri calendar starts at year 1 (plan 5.3). Gregorian and Julian use astronomical years. */
function yearIssue(calendar: CalendarName, year: number): string | null {
  return calendar === 'hijri' && year < 1 ? 'A Hijri year is at least 1' : null;
}

const dateParts = {
  year: z.int(),
  month: z.int().min(1).max(12).optional(),
  day: z.int().min(1).max(31).optional(),
};

const dayPartsSchema = z
  .strictObject(dateParts)
  .refine((parts) => parts.day === undefined || parts.month !== undefined, {
    error: 'A day needs a month',
    path: ['day'],
  });

/** Month and day required by each precision. Real month and day validity is the calendar's job. */
const PRECISION_PARTS = {
  instant: { month: true, day: true },
  day: { month: true, day: true },
  month: { month: true, day: false },
  year: { month: false, day: false },
} as const;

const calendarDateSchema = z
  .strictObject({
    form: z.literal('date'),
    calendar: sourceCalendarSchema,
    precision: z.enum(['instant', 'day', 'month', 'year']),
    ...dateParts,
    // The time of day of an instant: whole seconds after midnight of its day.
    secondOfDay: z
      .int()
      .min(0)
      .max(SECONDS_PER_DAY - 1)
      .optional(),
    // "Around 1250, give or take 5 years": whole years either side of a year (plan 5.12).
    toleranceYears: z.int().min(0).optional(),
    // A Hijri date marked "intercalation uncertain", and the days either side it is widened by
    // (at least the sighting tolerance). Without the days it stays pending (plan 5.3).
    intercalationUncertain: z.literal(true).optional(),
    intercalationToleranceDays: z.int().min(HIJRI_DAY_TOLERANCE).optional(),
  })
  .superRefine((date, ctx) => {
    const needs = PRECISION_PARTS[date.precision];
    if ((date.month !== undefined) !== needs.month) {
      ctx.addIssue({
        code: 'custom',
        path: ['month'],
        message: `A date at ${date.precision} precision ${needs.month ? 'needs' : 'has no'} month`,
      });
    }
    if ((date.day !== undefined) !== needs.day) {
      ctx.addIssue({
        code: 'custom',
        path: ['day'],
        message: `A date at ${date.precision} precision ${needs.day ? 'needs' : 'has no'} day`,
      });
    }
    if ((date.secondOfDay !== undefined) !== (date.precision === 'instant')) {
      ctx.addIssue({
        code: 'custom',
        path: ['secondOfDay'],
        message:
          date.precision === 'instant'
            ? 'An instant needs a second of the day'
            : `A date at ${date.precision} precision has no second of the day`,
      });
    }
    if (date.precision === 'instant' && date.calendar === 'hijri') {
      ctx.addIssue({
        code: 'custom',
        path: ['precision'],
        message: 'A Hijri day is widened by the sighting tolerance, so it has no exact instant',
      });
    }
    const issue = yearIssue(date.calendar, date.year);
    if (issue !== null) {
      ctx.addIssue({ code: 'custom', path: ['year'], message: issue });
    }
    if (date.toleranceYears !== undefined && date.precision !== 'year') {
      ctx.addIssue({
        code: 'custom',
        path: ['toleranceYears'],
        message: 'A tolerance in years needs a date known to the year',
      });
    }
    const intercalation = date.intercalationUncertain === true;
    if (
      (intercalation || date.intercalationToleranceDays !== undefined) &&
      date.calendar !== 'hijri'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['intercalationUncertain'],
        message: 'Intercalation applies only to Hijri dates',
      });
    }
    if (date.intercalationToleranceDays !== undefined && !intercalation) {
      ctx.addIssue({
        code: 'custom',
        path: ['intercalationToleranceDays'],
        message: 'An intercalation tolerance needs the intercalation flag',
      });
    }
  });

/** "Between these dates" (plan 5.4): two dates in one calendar. */
const calendarWindowSchema = z
  .strictObject({
    form: z.literal('window'),
    calendar: sourceCalendarSchema,
    from: dayPartsSchema,
    to: dayPartsSchema,
  })
  .superRefine((window, ctx) => {
    for (const side of ['from', 'to'] as const) {
      const issue = yearIssue(window.calendar, window[side].year);
      if (issue !== null) {
        ctx.addIssue({ code: 'custom', path: [side, 'year'], message: issue });
      }
    }
  });

/** The author's date as written: components in a calendar, or an explicit window. */
export const dateOriginalSchema = z.discriminatedUnion('form', [
  calendarDateSchema,
  calendarWindowSchema,
]);
export type DateOriginal = z.infer<typeof dateOriginalSchema>;

/** The longest wording an author can give a date. */
export const DATE_NOTE_MAX = 300;

/**
 * The payload of a date rule. `bound` is the normalized window and is present exactly when the
 * rule is normalized. `approximate` marks "around" wording: a label that adds no bound unless
 * the author supplied a tolerance (plan 5.12), in which case the bound is the tolerance window.
 * `note` is the author's own wording of the date ("Rabīʿ al-Awwal, in the Year of the
 * Elephant"), shown to readers beside the date. It never decides a bound.
 */
export const dateDefinitionSchema = z.strictObject({
  original: dateOriginalSchema.nullable(),
  bound: numrangeBoundsSchema.nullable(),
  approximate: z.boolean(),
  note: nonBlankSchema.max(DATE_NOTE_MAX).optional(),
});
export type DateDefinition = z.infer<typeof dateDefinitionSchema>;

/** The calendar and precision columns that mirror a date's original components. */
export function sourceOfOriginal(original: DateOriginal | null): {
  sourceCalendar: SourceCalendar | null;
  sourcePrecision: SourcePrecision | null;
} {
  if (original === null) {
    return { sourceCalendar: null, sourcePrecision: null };
  }
  return {
    sourceCalendar: original.calendar,
    sourcePrecision: original.form === 'window' ? 'window' : original.precision,
  };
}

const dateFieldsShape = {
  originalText: z.string().nullable(),
  normalizationState: normalizationStateSchema,
  normalizationPolicyVersion: nonBlankSchema.nullable(),
  definition: dateDefinitionSchema,
};

type DateFields = z.infer<z.ZodObject<typeof dateFieldsShape>>;

/**
 * Normalized: a bound, the original date, and the policy version that produced it (a database
 * check). Pending (unsupported input, plan 5.6): no bound, original text kept. Not required:
 * approximate wording only, no bound, original text kept.
 */
function checkDateFields(fields: DateFields, ctx: z.RefinementCtx): void {
  const { originalText, normalizationState, normalizationPolicyVersion, definition } = fields;
  const fail = (path: string[], message: string): void => {
    ctx.addIssue({ code: 'custom', path, message });
  };
  if ((normalizationState === 'normalized') !== (normalizationPolicyVersion !== null)) {
    fail(
      ['normalizationPolicyVersion'],
      'A policy version is recorded exactly when the date is normalized',
    );
  }
  if (normalizationState === 'normalized') {
    if (definition.bound === null) {
      fail(['definition', 'bound'], 'A normalized date has a bound');
    }
    if (definition.original === null) {
      fail(['definition', 'original'], 'A normalized date has its original date');
    }
    return;
  }
  if (definition.bound !== null) {
    fail(['definition', 'bound'], 'Only a normalized date has a bound');
  }
  if (originalText === null || originalText.trim() === '') {
    fail(['originalText'], 'A date that is not normalized keeps its original text');
  }
  if (normalizationState === 'not_required' && !definition.approximate) {
    fail(['definition', 'approximate'], 'Only approximate wording needs no normalization');
  }
}

/** The date part of an `endpoint_date` product rule. */
export const dateFieldsSchema = z.strictObject(dateFieldsShape).superRefine(checkDateFields);
export type DateRuleFields = z.infer<typeof dateFieldsSchema>;

// Elapsed quantities --------------------------------------------------------------------------

/**
 * Gaps and durations are exact elapsed quantities in seconds, minutes, hours, or days. Months
 * and years are not units: they go through the age and calendar-year rules (plan 5.8). An
 * amount is not negative, and at least one of `min` and `max` is given.
 */
const elapsedAmountSchema = decimalStringSchema
  .refine((amount) => !amount.startsWith('-'), { error: 'An elapsed amount is not negative' })
  .nullable();

export const elapsedDefinitionSchema = z
  .strictObject({
    unit: z.enum(['seconds', 'minutes', 'hours', 'days']),
    min: elapsedAmountSchema,
    max: elapsedAmountSchema,
  })
  .superRefine((elapsed, ctx) => {
    if (elapsed.min === null && elapsed.max === null) {
      ctx.addIssue({ code: 'custom', message: 'Give a minimum, a maximum, or both' });
    } else if (
      elapsed.min !== null &&
      elapsed.max !== null &&
      (compareDecimalStrings(elapsed.min, elapsed.max) ?? 0) > 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['max'],
        message: 'The minimum is greater than the maximum',
      });
    }
  });
export type ElapsedDefinition = z.infer<typeof elapsedDefinitionSchema>;

// Stored rules --------------------------------------------------------------------------------

const withoutDate = {
  definitionSchemaVersion: z.literal(DEFINITION_SCHEMA_VERSION),
  originalText: z.string().nullable(),
  normalizationState: z.literal('not_required'),
  normalizationPolicyVersion: z.null(),
  sourcePrecision: z.null(),
};
/** Kinds with no calendar: order, elapsed, equality, containment. */
const relation = { ...withoutDate, sourceCalendar: z.null(), yearCountForm: z.null() };

/**
 * The stored column values of a rule with no date and no calendar. The shapes above and below
 * (`withoutDate`, `relation`) say the same thing as schemas, and `normalizeProductRule` builds
 * its rules from these values, so a mismatch fails the schema check in the tests.
 */
const RELATION_COLUMNS = {
  definitionSchemaVersion: DEFINITION_SCHEMA_VERSION,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
} as const;

/** Age and calendar-year rules add a calendar and a year-count form to the relation columns. */
function yearCountColumns<Form extends YearCountForm>(
  sourceCalendar: SourceCalendar,
  yearCountForm: Form,
) {
  return { ...RELATION_COLUMNS, sourceCalendar, yearCountForm };
}

const yearsSchema = z.strictObject({ years: z.int().min(0) });

const ERA_COUNTS_FROM_ONE = 'The Nth year of an era counts from 1';

/** The one check that the era form counts from 1 (plan 5.9: `minElapsed(N - 1)`). */
function countsYears(form: YearCountForm, years: number): boolean {
  return form === 'age' || years >= 1;
}

const dateRule = {
  definitionSchemaVersion: z.literal(DEFINITION_SCHEMA_VERSION),
  ...dateFieldsShape,
  sourceCalendar: sourceCalendarSchema.nullable(),
  sourcePrecision: sourcePrecisionSchema.nullable(),
  yearCountForm: z.null(),
};

function checkDateRule(
  rule: DateFields & ReturnType<typeof sourceOfOriginal>,
  ctx: z.RefinementCtx,
): void {
  checkDateFields(rule, ctx);
  const expected = sourceOfOriginal(rule.definition.original);
  for (const column of ['sourceCalendar', 'sourcePrecision'] as const) {
    if (rule[column] !== expected[column]) {
      ctx.addIssue({
        code: 'custom',
        path: [column],
        message: `${column} must match the original date (${String(expected[column])})`,
      });
    }
  }
}
export const timingRuleSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({ kind: z.literal('occurrence_window'), eventA: eventRefSchema, ...dateRule })
    .superRefine(checkDateRule),
  z
    .strictObject({ kind: z.literal('endpoint_window'), eventA: endpointRefSchema, ...dateRule })
    .superRefine(checkDateRule),
  z.strictObject({
    kind: z.literal('endpoint_order'),
    eventA: endpointRefSchema,
    eventB: endpointRefSchema,
    definition: z.strictObject({ strict: z.boolean() }),
    ...relation,
  }),
  z.strictObject({
    kind: z.literal('elapsed_gap'),
    eventA: endpointRefSchema,
    eventB: endpointRefSchema,
    definition: elapsedDefinitionSchema,
    ...relation,
  }),
  z.strictObject({
    kind: z.literal('duration'),
    eventA: eventRefSchema,
    definition: elapsedDefinitionSchema,
    ...relation,
  }),
  z.strictObject({
    kind: z.literal('equality'),
    eventA: endpointRefSchema,
    eventB: endpointRefSchema,
    definition: z.strictObject({}),
    ...relation,
  }),
  // Whole event in whole event (Y.start <= X.start and X.end <= Y.end), so no endpoints.
  z.strictObject({
    kind: z.literal('containment'),
    eventA: eventRefSchema,
    eventB: eventRefSchema,
    definition: z.strictObject({}),
    ...relation,
  }),
  // A is the birth, B the event: minElapsed(N) <= B - A < maxElapsed(N + 1).
  z.strictObject({
    kind: z.literal('age'),
    eventA: endpointRefSchema,
    eventB: endpointRefSchema,
    definition: yearsSchema,
    ...withoutDate,
    sourceCalendar: sourceCalendarSchema,
    yearCountForm: z.literal('age'),
  }),
  z
    .strictObject({
      kind: z.literal('elapsed_calendar_years'),
      eventA: endpointRefSchema,
      eventB: endpointRefSchema,
      definition: yearsSchema,
      ...withoutDate,
      sourceCalendar: sourceCalendarSchema,
      yearCountForm: yearCountFormSchema,
    })
    .refine((rule) => countsYears(rule.yearCountForm, rule.definition.years), {
      error: ERA_COUNTS_FROM_ONE,
      path: ['definition', 'years'],
    }),
]);
export type TimingRule = z.infer<typeof timingRuleSchema>;
export type RuleKind = TimingRule['kind'];

// Product rules -------------------------------------------------------------------------------

/**
 * The section 5.8 rows with no author-facing rule. Strictly during is deferred and must never
 * be aliased to inclusive containment. Participation rules come from the roles and lifespan
 * positivity is built in; the compiler generates both (M15).
 */
export const UNAVAILABLE_PRODUCT_RULES: Readonly<Record<string, string>> = {
  strictly_during:
    'Strictly during is deferred; it is never treated as inclusive containment (plan 5.8)',
  participation: 'Participation rules come from the role and are generated by the compiler',
  lifespan: 'Lifespan positivity (birth < death) is built in and generated by the compiler',
};

const events = { x: idSchema, y: idSchema };

function unavailableReason(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null || !('kind' in input)) {
    return undefined;
  }
  const { kind } = input;
  return typeof kind === 'string' && Object.hasOwn(UNAVAILABLE_PRODUCT_RULES, kind)
    ? UNAVAILABLE_PRODUCT_RULES[kind]
    : undefined;
}

/** The author-facing rules. A deferred or built-in row is rejected with the reason why. */
export const productRuleSchema = z.discriminatedUnion(
  'kind',
  [
    z.strictObject({ kind: z.literal('before'), ...events }),
    z.strictObject({ kind: z.literal('after'), ...events }),
    z.strictObject({ kind: z.literal('starts_before'), ...events }),
    z.strictObject({
      kind: z.literal('at_or_before'),
      x: endpointRefSchema,
      y: endpointRefSchema,
    }),
    // The same strict order between any two endpoints the author chose, which `before`, `after`,
    // and `starts_before` fix; and the same moment for any two, which `same_time` and `meets` fix.
    z.strictObject({
      kind: z.literal('strictly_before'),
      x: endpointRefSchema,
      y: endpointRefSchema,
    }),
    z.strictObject({ kind: z.literal('same_time'), ...events }),
    z.strictObject({ kind: z.literal('meets'), ...events }),
    z.strictObject({
      kind: z.literal('same_instant'),
      x: endpointRefSchema,
      y: endpointRefSchema,
    }),
    z.strictObject({ kind: z.literal('contained_in'), ...events }),
    // The time from the end of X to the start of Y, unless the author names other endpoints.
    z.strictObject({
      kind: z.literal('gap'),
      ...events,
      xEndpoint: endpointSchema.optional(),
      yEndpoint: endpointSchema.optional(),
      elapsed: elapsedDefinitionSchema,
    }),
    z.strictObject({ kind: z.literal('duration'), x: idSchema, elapsed: elapsedDefinitionSchema }),
    // Without an endpoint the date is the occurrence window of a momentary event.
    z.strictObject({
      kind: z.literal('endpoint_date'),
      x: z.union([endpointRefSchema, eventRefSchema]),
      date: dateFieldsSchema,
    }),
    // The age from the start of the lifespan to the start of the event, unless the author names
    // other endpoints.
    z.strictObject({
      kind: z.literal('age_at_event'),
      lifespanEventId: idSchema,
      lifespanEndpoint: endpointSchema.optional(),
      eventId: idSchema,
      eventEndpoint: endpointSchema.optional(),
      years: z.int().min(0),
      calendar: sourceCalendarSchema,
    }),
    z
      .strictObject({
        kind: z.literal('calendar_years_after'),
        from: endpointRefSchema,
        to: endpointRefSchema,
        years: z.int().min(0),
        calendar: sourceCalendarSchema,
        form: yearCountFormSchema,
      })
      .refine((rule) => rule.form === 'age' || rule.years >= 1, {
        error: 'The Nth year of an era counts from 1',
        path: ['years'],
      }),
  ],
  { error: (issue) => unavailableReason(issue.input) },
);
export type ProductRule = z.infer<typeof productRuleSchema>;

const start = (eventId: string) => ({ eventId, endpoint: 'start' as const });
const end = (eventId: string) => ({ eventId, endpoint: 'end' as const });

/** Maps an author-facing rule to the rule that is stored (plan 5.8, "Compiled constraint"). */
export function normalizeProductRule(rule: ProductRule): TimingRule {
  switch (rule.kind) {
    case 'before':
      return {
        kind: 'endpoint_order',
        eventA: end(rule.x),
        eventB: start(rule.y),
        definition: { strict: true },
        ...RELATION_COLUMNS,
      };
    case 'after':
      return {
        kind: 'endpoint_order',
        eventA: end(rule.y),
        eventB: start(rule.x),
        definition: { strict: true },
        ...RELATION_COLUMNS,
      };
    case 'starts_before':
      return {
        kind: 'endpoint_order',
        eventA: start(rule.x),
        eventB: start(rule.y),
        definition: { strict: true },
        ...RELATION_COLUMNS,
      };
    case 'at_or_before':
      return {
        kind: 'endpoint_order',
        eventA: rule.x,
        eventB: rule.y,
        definition: { strict: false },
        ...RELATION_COLUMNS,
      };
    case 'strictly_before':
      return {
        kind: 'endpoint_order',
        eventA: rule.x,
        eventB: rule.y,
        definition: { strict: true },
        ...RELATION_COLUMNS,
      };
    case 'same_instant':
      return {
        kind: 'equality',
        eventA: rule.x,
        eventB: rule.y,
        definition: {},
        ...RELATION_COLUMNS,
      };
    case 'same_time':
      return {
        kind: 'equality',
        eventA: start(rule.x),
        eventB: start(rule.y),
        definition: {},
        ...RELATION_COLUMNS,
      };
    case 'meets':
      return {
        kind: 'equality',
        eventA: end(rule.x),
        eventB: start(rule.y),
        definition: {},
        ...RELATION_COLUMNS,
      };
    case 'contained_in':
      return {
        kind: 'containment',
        eventA: { eventId: rule.x },
        eventB: { eventId: rule.y },
        definition: {},
        ...RELATION_COLUMNS,
      };
    case 'gap':
      return {
        kind: 'elapsed_gap',
        eventA: { eventId: rule.x, endpoint: rule.xEndpoint ?? 'end' },
        eventB: { eventId: rule.y, endpoint: rule.yEndpoint ?? 'start' },
        definition: rule.elapsed,
        ...RELATION_COLUMNS,
      };
    case 'duration':
      return {
        kind: 'duration',
        eventA: { eventId: rule.x },
        definition: rule.elapsed,
        ...RELATION_COLUMNS,
      };
    case 'endpoint_date': {
      const date = {
        ...RELATION_COLUMNS,
        ...rule.date,
        ...sourceOfOriginal(rule.date.definition.original),
      };
      return 'endpoint' in rule.x
        ? { kind: 'endpoint_window', eventA: rule.x, ...date }
        : { kind: 'occurrence_window', eventA: rule.x, ...date };
    }
    case 'age_at_event':
      return {
        kind: 'age',
        eventA: { eventId: rule.lifespanEventId, endpoint: rule.lifespanEndpoint ?? 'start' },
        eventB: { eventId: rule.eventId, endpoint: rule.eventEndpoint ?? 'start' },
        definition: { years: rule.years },
        ...yearCountColumns(rule.calendar, 'age'),
      };
    case 'calendar_years_after':
      return {
        kind: 'elapsed_calendar_years',
        eventA: rule.from,
        eventB: rule.to,
        definition: { years: rule.years },
        ...yearCountColumns(rule.calendar, rule.form),
      };
    default:
      return assertNever(rule);
  }
}
