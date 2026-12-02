import type { DateRuleFields } from '@/shared/model';
import { UNAVAILABLE_PRODUCT_RULES } from '@/shared/model';

import { fixtureIds } from './ids';
import type { UnsupportedInput } from './types';

const id = fixtureIds(90);

/** An unsupported date is saved as source text and shows "date interpretation pending" (plan 5.6). */
function pending(text: string): DateRuleFields {
  return {
    originalText: text,
    normalizationState: 'pending',
    normalizationPolicyVersion: null,
    definition: { original: null, bound: null, approximate: false },
  };
}

const date = (calendar: string, year: number, month?: number, day?: number) => ({
  calendar,
  year,
  ...(month === undefined ? {} : { month }),
  ...(day === undefined ? {} : { day }),
});

/** The author-facing rules the model refuses, each with the reason the model gives. */
const unavailableRules: UnsupportedInput[] = Object.entries(UNAVAILABLE_PRODUCT_RULES).map(
  ([kind, reason], index) => ({
    id: `rule-${kind.replaceAll('_', '-')}`,
    title: `The ${kind.replaceAll('_', ' ')} rule is not offered to the author`,
    plan: '5.8',
    input: { form: 'product_rule', value: { kind, x: id(index + 1), y: id(index + 11) } },
    expected: { kind: 'rejected', reason },
  }),
);

/**
 * Every input the app does not turn into a bound, and what happens to it (plan 5.6, the
 * "Normalization" row of 14.1, and the Phase 0 exit gate). In each case the original wording is
 * kept, no bound is fabricated, and a disjoint set of dates is never flattened into a window.
 * `input.value` is a `DateInput` of the calendar module or a product rule of the model.
 */
export const unsupportedInputs: UnsupportedInput[] = [
  {
    id: 'unsupported-calendar',
    title: 'A calendar the app does not support stays text',
    plan: '5.6',
    input: {
      form: 'date',
      value: {
        kind: 'date',
        date: date('coptic', 1340, 1, 5),
        text: '5 Tūt 1340 AM (Coptic)',
      },
    },
    expected: { kind: 'pending', stored: pending('5 Tūt 1340 AM (Coptic)') },
  },
  {
    id: 'regnal-date',
    title: 'A regnal date stays text unless the author encodes it as a relative rule',
    plan: '5.6',
    input: {
      form: 'date',
      value: {
        kind: 'date',
        date: date('regnal', 5),
        text: 'in the fifth year of the reign of Hishām',
      },
    },
    expected: { kind: 'pending', stored: pending('in the fifth year of the reign of Hishām') },
  },
  {
    id: 'unsupported-edtf-disjoint-set',
    title: 'An EDTF "one of" set is never flattened into the window between its dates',
    plan: '5.6',
    input: {
      form: 'date',
      value: { kind: 'date', date: date('edtf', 1250), text: '[1250,1252]' },
    },
    expected: { kind: 'pending', stored: pending('[1250,1252]') },
  },
  {
    id: 'hijri-intercalation-uncertain',
    title: 'An intercalation-uncertain Hijri date with no tolerance of its own stays pending',
    plan: '5.3',
    input: {
      form: 'date',
      value: {
        kind: 'date',
        date: date('hijri', 1, 3),
        intercalationUncertain: true,
        text: 'Rabīʿ I 1 AH, intercalation uncertain',
      },
    },
    expected: { kind: 'pending', stored: pending('Rabīʿ I 1 AH, intercalation uncertain') },
  },
  {
    id: 'tolerance-below-year-precision',
    title: 'A tolerance on a month stays pending: it is defined in whole years only',
    plan: '5.12',
    input: {
      form: 'date',
      value: {
        kind: 'date',
        date: date('gregorian', 1250, 3),
        toleranceYears: 2,
        text: 'around March 1250, give or take 2 years',
      },
    },
    expected: { kind: 'pending', stored: pending('around March 1250, give or take 2 years') },
  },
  {
    id: 'approximate-no-tolerance',
    title: '"Around 1250" with no tolerance is a label with no hard interval',
    plan: '5.4',
    input: {
      form: 'date',
      value: {
        kind: 'date',
        date: date('gregorian', 1250),
        approximate: true,
        text: 'around 1250',
      },
    },
    expected: {
      kind: 'approximate',
      stored: {
        originalText: 'around 1250',
        normalizationState: 'not_required',
        normalizationPolicyVersion: null,
        definition: {
          original: { form: 'date', calendar: 'gregorian', precision: 'year', year: 1250 },
          bound: null,
          approximate: true,
        },
      },
    },
  },
  {
    id: 'unknown-date',
    title: 'An unknown date saves no rule: no bound, and the date reads "unknown"',
    plan: '5.4',
    input: { form: 'date', value: { kind: 'unknown' } },
    expected: { kind: 'unknown' },
  },
  {
    id: 'invalid-30-february',
    title: 'An impossible month and day is refused, never saved as a rule',
    plan: '5.5',
    input: {
      form: 'date',
      value: { kind: 'date', date: date('gregorian', 1250, 2, 30), text: '30 February 1250' },
    },
    expected: { kind: 'invalid' },
  },
  {
    id: 'invalid-gregorian-1900-leap-day',
    title: '29 February 1900 is refused in the Gregorian calendar',
    plan: '5.5',
    input: {
      form: 'date',
      value: { kind: 'date', date: date('gregorian', 1900, 2, 29), text: '29 February 1900' },
    },
    expected: { kind: 'invalid' },
  },
  {
    id: 'invalid-hijri-year-zero',
    title: 'Hijri numbering starts at 1 AH, so year 0 is refused',
    plan: '5.3',
    input: {
      form: 'date',
      value: { kind: 'date', date: date('hijri', 0, 1, 1), text: '1 Muḥarram 0 AH' },
    },
    expected: { kind: 'invalid' },
  },
  {
    id: 'rule-either-or',
    title: 'An either/or rule is not an active rule; the wording stays in a source note',
    plan: '16',
    input: { form: 'product_rule', value: { kind: 'either_or', x: id(1), y: id(2) } },
    expected: {
      kind: 'rejected',
      reason: 'Either/or rules are unsupported as active rules; the source wording is kept',
    },
  },
  ...unavailableRules,
];
