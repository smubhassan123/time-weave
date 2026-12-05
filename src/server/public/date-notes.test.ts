import { describe, expect, it } from 'vitest';

import type { ReleasedDateRule } from '@/server/repo/public-content';

import { dateNotesOf, dateWordingsOf } from './date-notes';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EVENT = id(1);
const OTHER = id(2);

const normalized = {
  original: { form: 'date', calendar: 'hijri', precision: 'month', year: 2, month: 9 },
  bound: { lower: '10', lowerInclusive: true, upper: '20', upperInclusive: false },
  approximate: false,
};

const rule = (n: number, extra: Partial<ReleasedDateRule> = {}): ReleasedDateRule => ({
  rule_id: id(100 + n),
  revision: 1,
  kind: 'occurrence_window',
  event_a_id: EVENT,
  event_a_endpoint: null,
  source_precision: 'month',
  normalization_state: 'normalized',
  original_text: 'Ramaḍān 2 AH',
  definition: normalized,
  ...extra,
});

describe('date notes', () => {
  it('give an event its own date’s source precision', () => {
    expect(dateNotesOf([rule(1)])).toEqual({
      [EVENT]: { precision: 'month', approximate: [], pending: [] },
    });
  });

  it('say nothing of an event whose rules have nothing to add, and nothing of other rules', () => {
    expect(dateNotesOf([])).toEqual({});
    const kinds = rule(1, { kind: 'endpoint_window', event_a_endpoint: 'start' });
    // The date of one end of a life is not "a known month" of the life, so it has no precision.
    expect(dateNotesOf([kinds])).toEqual({});
  });

  it('keep approximate wording as the author wrote it, without a bound or a precision', () => {
    const around = rule(1, {
      normalization_state: 'not_required',
      source_precision: null,
      original_text: 'around 595',
      definition: { original: null, bound: null, approximate: true },
    });
    expect(dateNotesOf([around])).toEqual({
      [EVENT]: {
        precision: null,
        approximate: [{ endpoint: null, text: 'around 595' }],
        pending: [],
      },
    });
  });

  it('give a date with a tolerance the approximate wording but no precision', () => {
    const tolerance = rule(1, { definition: { ...normalized, approximate: true } });
    expect(dateNotesOf([tolerance])[EVENT]).toEqual({
      precision: null,
      approximate: [{ endpoint: null, text: 'Ramaḍān 2 AH' }],
      pending: [],
    });
  });

  it('keep the text of a date that is still being worked out, and which end it belongs to', () => {
    const pending = rule(1, {
      kind: 'endpoint_window',
      event_a_endpoint: 'end',
      normalization_state: 'pending',
      source_precision: null,
      original_text: '3 Rabīʿ I, year of the elephant',
      definition: { original: null, bound: null, approximate: false },
    });
    expect(dateNotesOf([pending])).toEqual({
      [EVENT]: {
        precision: null,
        approximate: [],
        pending: [{ endpoint: 'end', text: '3 Rabīʿ I, year of the elephant' }],
      },
    });
  });

  it('collect several rules of one event in rule id order, and keep events apart', () => {
    const born = rule(2, {
      kind: 'endpoint_window',
      event_a_endpoint: 'start',
      normalization_state: 'not_required',
      source_precision: null,
      original_text: 'about 570',
      definition: { original: null, bound: null, approximate: true },
    });
    const died = rule(1, {
      kind: 'endpoint_window',
      event_a_endpoint: 'end',
      normalization_state: 'not_required',
      source_precision: null,
      original_text: 'about 632',
      definition: { original: null, bound: null, approximate: true },
    });
    const notes = dateNotesOf([born, died, rule(3, { event_a_id: OTHER })]);
    expect(notes[EVENT]?.approximate).toEqual([
      { endpoint: 'end', text: 'about 632' },
      { endpoint: 'start', text: 'about 570' },
    ]);
    expect(notes[OTHER]?.precision).toBe('month');
  });
});

describe('date wordings', () => {
  const worded = (n: number, note: string, extra: Partial<ReleasedDateRule> = {}) =>
    rule(n, { definition: { ...normalized, note }, ...extra });

  it('give the author’s wordings of an event’s dates, in rule order', () => {
    const rules = [worded(2, 'in the Year of the Elephant'), worded(1, 'Rabīʿ al-Awwal'), rule(3)];
    expect(dateWordingsOf(rules, EVENT, null)).toEqual([
      'Rabīʿ al-Awwal',
      'in the Year of the Elephant',
    ]);
  });

  it('keep only one end of the event when asked, and never another event’s', () => {
    const rules = [
      worded(1, 'Rabīʿ al-Awwal', { kind: 'endpoint_window', event_a_endpoint: 'start' }),
      worded(2, 'Rabīʿ al-Awwal 11 AH', { kind: 'endpoint_window', event_a_endpoint: 'end' }),
      worded(3, 'not this one', { event_a_id: OTHER }),
    ];
    expect(dateWordingsOf(rules, EVENT, 'start')).toEqual(['Rabīʿ al-Awwal']);
    expect(dateWordingsOf(rules, EVENT, 'end')).toEqual(['Rabīʿ al-Awwal 11 AH']);
    expect(dateWordingsOf(rules, OTHER, null)).toEqual(['not this one']);
  });
});
