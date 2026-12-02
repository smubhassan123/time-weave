import type { ElapsedDefinition, Endpoint, SourceCalendar, TimingRule } from '@/shared/model';

/**
 * Stored rules for the compiler tests. The timing module may use the model for types only, so
 * these repeat what `normalizeProductRule` makes for each product row (plan 5.8) as plain
 * data.
 */

export const ref = (eventId: string, endpoint: Endpoint) => ({ eventId, endpoint });

const RELATION = {
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
} as const;

type Ref = ReturnType<typeof ref>;

export const endpointOrder = (a: Ref, b: Ref, strict: boolean): TimingRule => ({
  kind: 'endpoint_order',
  eventA: a,
  eventB: b,
  definition: { strict },
  ...RELATION,
});

export const before = (x: string, y: string) => endpointOrder(ref(x, 'end'), ref(y, 'start'), true);
export const after = (x: string, y: string) => endpointOrder(ref(y, 'end'), ref(x, 'start'), true);
export const startsBefore = (x: string, y: string) =>
  endpointOrder(ref(x, 'start'), ref(y, 'start'), true);

export const equality = (a: Ref, b: Ref): TimingRule => ({
  kind: 'equality',
  eventA: a,
  eventB: b,
  definition: {},
  ...RELATION,
});

export const containment = (x: string, y: string): TimingRule => ({
  kind: 'containment',
  eventA: { eventId: x },
  eventB: { eventId: y },
  definition: {},
  ...RELATION,
});

export const gap = (x: string, y: string, elapsed: ElapsedDefinition): TimingRule => ({
  kind: 'elapsed_gap',
  eventA: ref(x, 'end'),
  eventB: ref(y, 'start'),
  definition: elapsed,
  ...RELATION,
});

export const duration = (x: string, elapsed: ElapsedDefinition): TimingRule => ({
  kind: 'duration',
  eventA: { eventId: x },
  definition: elapsed,
  ...RELATION,
});

export const BOUND = { lower: '-100', lowerInclusive: true, upper: '-50', upperInclusive: false };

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
} as const;

/** A date that is not normalized: unsupported input, or approximate wording with no tolerance. */
const UNBOUNDED_DATE = {
  ...DATE,
  originalText: 'around 3 Rabi I',
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  definition: { original: null, bound: null, approximate: true },
} as const;

export const endpointDate = (x: Ref): TimingRule => ({
  kind: 'endpoint_window',
  eventA: x,
  ...DATE,
});

export const occurrenceDate = (eventId: string): TimingRule => ({
  kind: 'occurrence_window',
  eventA: { eventId },
  ...DATE,
});

export const approximateDate = (eventId: string): TimingRule => ({
  kind: 'occurrence_window',
  eventA: { eventId },
  ...UNBOUNDED_DATE,
});

export const pendingDate = (x: Ref): TimingRule => ({
  kind: 'endpoint_window',
  eventA: x,
  ...UNBOUNDED_DATE,
  normalizationState: 'pending',
  definition: { original: null, bound: null, approximate: false },
});

const YEARS = {
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
} as const;

export const ageAtEvent = (
  lifespanEventId: string,
  eventId: string,
  years: number,
  calendar: SourceCalendar,
): TimingRule => ({
  kind: 'age',
  eventA: ref(lifespanEventId, 'start'),
  eventB: ref(eventId, 'start'),
  definition: { years },
  ...YEARS,
  normalizationPolicyVersion: null,
  sourcePrecision: null,
  sourceCalendar: calendar,
  yearCountForm: 'age',
});

export const calendarYearsAfter = (
  from: Ref,
  to: Ref,
  years: number,
  calendar: SourceCalendar,
  form: 'age' | 'era',
): TimingRule => ({
  kind: 'elapsed_calendar_years',
  eventA: from,
  eventB: to,
  definition: { years },
  ...YEARS,
  normalizationPolicyVersion: null,
  sourcePrecision: null,
  sourceCalendar: calendar,
  yearCountForm: form,
});
