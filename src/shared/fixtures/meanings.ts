import type { NormalizationState, RuleKind, SourceCalendar, SourcePrecision } from '@/shared/model';

/**
 * What every accepted input means (the Phase 0 exit gate), in the words of plan 5.4 and 5.8. A
 * test checks that each rule kind, precision, calendar, and normalization state is in the model's
 * list and is used by at least one fixture, so no accepted input is left without an expected
 * result. Constraints name an event's `start` and `end` points (plan 5.7).
 */

export const ruleKindMeanings: Record<RuleKind, string> = {
  occurrence_window:
    'A momentary event occurs in the normalized window: lo <= E.start <= hi, and E.end = E.start',
  endpoint_window: 'One endpoint lies in the normalized window: lo <= X.point <= hi',
  endpoint_order:
    'Strict: A.point < B.point. Not strict: A.point <= B.point. "Before" is A.end < B.start',
  elapsed_gap: 'min <= B.point - A.point <= max, in exact seconds, minutes, hours, or days',
  duration: 'min <= E.end - E.start <= max',
  equality: 'A.point = B.point ("same time" is start to start, "meets" is end to start)',
  containment: 'B.start <= A.start and A.end <= B.end, inclusive',
  age: "A is the birth: minElapsed(N) <= B - A < maxElapsed(N + 1), in the rule's calendar",
  elapsed_calendar_years:
    'Age form: as an age. Era form (the Nth year): minElapsed(N - 1) <= B - A < maxElapsed(N)',
};

export const precisionMeanings: Record<SourcePrecision, string> = {
  instant: 'A singleton [t, t]',
  day: 'The day [start of day, start of next day)',
  month: 'The month span; a Hijri month is widened by the policy tolerance',
  year: 'The year span; a Hijri year is widened by the policy tolerance',
  window: 'From the start of the first date to the end of the last, both days or months included',
};

export const calendarMeanings: Record<SourceCalendar, string> = {
  gregorian: 'Proleptic Gregorian, the axis itself',
  julian: 'Julian days and years, converted to the Gregorian axis',
  hijri: 'Tabular civil calendar, each date widened by 2 days at each end',
};

export const normalizationStateMeanings: Record<NormalizationState, string> = {
  normalized: 'The date has a bound and the policy version that produced it',
  pending: 'Unsupported input: the original text is kept and no bound exists',
  not_required: 'Approximate wording: a label only, with no bound',
};
