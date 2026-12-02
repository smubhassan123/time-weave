import 'server-only';

import type { Endpoint, TimingRule } from '@/shared/model';

/**
 * The date rules the builder tests need, as the stored rows `normalizeProductRule` makes (plan
 * 5.8). The timing module's own test helpers stay inside that module.
 */

export interface DateBound {
  readonly lower: string;
  readonly lowerInclusive: boolean;
  readonly upper: string;
  readonly upperInclusive: boolean;
}

const COMMON = {
  definitionSchemaVersion: 1,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
} as const;

/** The exact instant `value` (a canonical decimal string): `[value, value]`. */
export const instant = (value: string): DateBound => ({
  lower: value,
  lowerInclusive: true,
  upper: value,
  upperInclusive: true,
});

/** The half-open window `[lower, upper)`, as a day or a month is. */
export const span = (lower: string, upper: string): DateBound => ({
  lower,
  lowerInclusive: true,
  upper,
  upperInclusive: false,
});

const normalizedDate = (bound: DateBound) =>
  ({
    ...COMMON,
    originalText: '3 Rabi I 2 AH',
    normalizationState: 'normalized',
    normalizationPolicyVersion: 'civil-axis-v1',
    sourceCalendar: 'hijri',
    sourcePrecision: 'day',
    definition: {
      original: { form: 'date', calendar: 'hijri', precision: 'day', year: 2, month: 3, day: 3 },
      bound,
      approximate: false,
    },
  }) as const;

/** A normalized date that says the event happened inside `bound`. */
export const occurrenceDateAt = (eventId: string, bound: DateBound): TimingRule => ({
  kind: 'occurrence_window',
  eventA: { eventId },
  ...normalizedDate(bound),
});

/** A normalized date that says one endpoint of an event is inside `bound`. */
export const endpointDateAt = (
  point: { eventId: string; endpoint: Endpoint },
  bound: DateBound,
): TimingRule => ({ kind: 'endpoint_window', eventA: point, ...normalizedDate(bound) });

/** A date whose normalization has not finished: it has no bound yet. */
export const pendingDate = (point: { eventId: string; endpoint: Endpoint }): TimingRule => ({
  kind: 'endpoint_window',
  eventA: point,
  ...COMMON,
  originalText: '3 Rabi I 2 AH',
  normalizationState: 'pending',
  normalizationPolicyVersion: null,
  definition: { original: null, bound: null, approximate: false },
});
