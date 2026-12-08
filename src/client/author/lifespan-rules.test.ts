import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { AXIS_POLICY_ID } from '@/shared/calendar';
import { normalizeProductRule, timingRuleSchema } from '@/shared/model';
import type { DateRuleFields, TimingRule } from '@/shared/model';

import {
  LINK_RULE_KINDS,
  draftOfRule,
  newLinkRuleDraft,
  newRuleDraft,
  ownRuleIds,
  ruleOfDraft,
} from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import {
  AGE_RULE_ID,
  BIRTH_RULE_ID,
  LIFESPAN_ID,
  SOURCE_ID,
  storedAge,
  storedBirth,
  storedRules,
} from './testing/builders';

const ID = '00000000-0000-4000-8000-0000000000f1';
const OTHER_EVENT = '00000000-0000-4000-8000-0000000000e9';

describe('newRuleDraft', () => {
  it('starts a date rule on the start or the end of the lifespan, and an age rule', () => {
    expect(newRuleDraft('start', ID)).toMatchObject({ kind: 'date', endpoint: 'start', id: ID });
    expect(newRuleDraft('end', ID)).toMatchObject({ kind: 'date', endpoint: 'end' });
    expect(newRuleDraft('age', ID)).toMatchObject({ kind: 'age', calendar: 'hijri', years: '' });
  });

  it('cannot be turned into a rule until it is filled in', () => {
    expect(ruleOfDraft(newRuleDraft('start', ID), LIFESPAN_ID).ok).toBe(false);
    expect(ruleOfDraft(newRuleDraft('age', ID), LIFESPAN_ID).ok).toBe(false);
  });
});

describe('ruleOfDraft', () => {
  it('makes a date rule on the lifespan endpoint, with the window the calendar worked out', () => {
    const draft: LifespanRuleDraft = {
      kind: 'date',
      id: ID,
      citations: [],
      endpoint: 'end',
      date: {
        ...emptyDateForm(),
        from: { ...emptyDateParts(), precision: 'month', year: '13', month: '6' },
      },
    };
    const result = ruleOfDraft(draft, LIFESPAN_ID);
    expect(result).toMatchObject({
      ok: true,
      rule: {
        kind: 'endpoint_window',
        eventA: { eventId: LIFESPAN_ID, endpoint: 'end' },
        sourceCalendar: 'hijri',
        sourcePrecision: 'month',
        normalizationState: 'normalized',
      },
    });
    expect(result.ok && timingRuleSchema.safeParse(result.rule).success).toBe(true);
  });

  it('makes "N full years" from the start of the lifespan to its end, in the chosen calendar', () => {
    const result = ruleOfDraft(
      { kind: 'age', id: ID, citations: [], calendar: 'gregorian', years: '63' },
      LIFESPAN_ID,
    );
    expect(result).toEqual({
      ok: true,
      rule: expect.objectContaining({
        kind: 'elapsed_calendar_years',
        eventA: { eventId: LIFESPAN_ID, endpoint: 'start' },
        eventB: { eventId: LIFESPAN_ID, endpoint: 'end' },
        definition: { years: 63 },
        sourceCalendar: 'gregorian',
        yearCountForm: 'age',
      }) as unknown,
    });
    expect(result.ok && timingRuleSchema.safeParse(result.rule).success).toBe(true);
  });

  it.each(['', 'abc', '-1', '1.5', '99999'])('refuses the age %j', (years) => {
    const result = ruleOfDraft(
      { kind: 'age', id: ID, citations: [], calendar: 'hijri', years },
      LIFESPAN_ID,
    );
    expect(result.ok).toBe(false);
  });

  it('accepts an age of 0', () => {
    expect(
      ruleOfDraft(
        { kind: 'age', id: ID, citations: [], calendar: 'hijri', years: '0' },
        LIFESPAN_ID,
      ).ok,
    ).toBe(true);
  });

  it('makes a rule with another event, from the lifespan’s side, as the event editor does', () => {
    const draft = newLinkRuleDraft('order', ID);
    expect(ruleOfDraft(draft, LIFESPAN_ID).ok).toBe(false);
    if (draft.kind !== 'order') {
      throw new Error('expected an order rule');
    }
    expect(
      ruleOfDraft({ ...draft, otherId: OTHER_EVENT, relation: 'before' }, LIFESPAN_ID),
    ).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'before', x: LIFESPAN_ID, y: OTHER_EVENT }),
    });
  });
});

describe('draftOfRule', () => {
  it('shows a stored birth window as a date rule on the start, and keeps its sources', () => {
    expect(draftOfRule(storedBirth, LIFESPAN_ID)).toMatchObject({
      kind: 'date',
      id: BIRTH_RULE_ID,
      endpoint: 'start',
      citations: [{ sourceId: SOURCE_ID }],
      date: {
        calendar: 'julian',
        mode: 'between',
        from: { precision: 'year', year: '572' },
        to: { precision: 'year', year: '574' },
      },
    });
  });

  it('shows a stored age as an age rule', () => {
    expect(draftOfRule(storedAge, LIFESPAN_ID)).toEqual({
      kind: 'age',
      id: AGE_RULE_ID,
      citations: [],
      calendar: 'hijri',
      years: '63',
    });
  });

  it('shows an age stored as the age rule kind as a rule of its own, so it is saved as it was found', () => {
    const rule: TimingRule = {
      kind: 'age',
      eventA: { eventId: LIFESPAN_ID, endpoint: 'start' },
      eventB: { eventId: LIFESPAN_ID, endpoint: 'end' },
      definition: { years: 63 },
      definitionSchemaVersion: 1,
      originalText: null,
      normalizationState: 'not_required',
      normalizationPolicyVersion: null,
      sourceCalendar: 'hijri',
      sourcePrecision: null,
      yearCountForm: 'age',
    };
    const draft = draftOfRule({ ruleId: ID, rule, citations: [] }, LIFESPAN_ID);
    expect(draft).toMatchObject({ kind: 'years', form: 'aged', otherId: LIFESPAN_ID, years: '63' });
    expect(ruleOfDraft(draft, LIFESPAN_ID)).toEqual({ ok: true, rule });
  });

  it('turns a draft back into the stored rule it came from', () => {
    for (const stored of storedRules) {
      const draft = draftOfRule(stored, LIFESPAN_ID);
      expect(ruleOfDraft(draft, LIFESPAN_ID)).toEqual({ ok: true, rule: stored.rule });
    }
  });

  it('shows approximate and pending dates as dates the editor can change', () => {
    for (const date of [
      { approximate: true, toleranceYears: '5', intercalationUncertain: false },
      { approximate: true, toleranceYears: '', intercalationUncertain: false },
      { approximate: false, toleranceYears: '', intercalationUncertain: true },
    ]) {
      const form = {
        ...emptyDateForm(),
        calendar: date.intercalationUncertain ? ('hijri' as const) : ('julian' as const),
        from: { ...emptyDateParts(), year: '570' },
        ...date,
      };
      const fields = dateRuleFields(form);
      if (!fields.ok) {
        throw new Error(fields.message);
      }
      const stored = normalizeProductRule({
        kind: 'endpoint_date',
        x: { eventId: LIFESPAN_ID, endpoint: 'start' },
        date: fields.fields,
      });
      expect(draftOfRule({ ruleId: ID, rule: stored, citations: [] }, LIFESPAN_ID)).toMatchObject({
        kind: 'date',
        endpoint: 'start',
        date: form,
      });
    }
  });

  it('shows every other rule on the lifespan as a rule the event editor edits, and saves it as found', () => {
    const birth = { eventId: LIFESPAN_ID, endpoint: 'start' } as const;
    const date = (fields: DateRuleFields): TimingRule =>
      normalizeProductRule({ kind: 'endpoint_date', x: birth, date: fields });
    const others: TimingRule[] = [
      // A date that is saved as text and not interpreted yet.
      date({
        originalText: 'in the year of the elephant',
        normalizationState: 'pending',
        normalizationPolicyVersion: null,
        definition: { original: null, bound: null, approximate: false },
      }),
      // An exact instant.
      date({
        originalText: '1 January 1970 CE, 00:00:05',
        normalizationState: 'normalized',
        normalizationPolicyVersion: AXIS_POLICY_ID,
        definition: {
          original: {
            form: 'date',
            calendar: 'gregorian',
            precision: 'instant',
            year: 1970,
            month: 1,
            day: 1,
            secondOfDay: 5,
          },
          bound: { lower: '5', lowerInclusive: true, upper: '5', upperInclusive: true },
          approximate: false,
        },
      }),
      // Birth at or before another event, and the other way round.
      normalizeProductRule({
        kind: 'at_or_before',
        x: birth,
        y: { eventId: OTHER_EVENT, endpoint: 'start' },
      }),
      normalizeProductRule({
        kind: 'at_or_before',
        x: { eventId: OTHER_EVENT, endpoint: 'start' },
        y: birth,
      }),
      // An age counted as an era, not as full years, from birth to death.
      normalizeProductRule({
        kind: 'calendar_years_after',
        from: birth,
        to: { eventId: LIFESPAN_ID, endpoint: 'end' },
        years: 3,
        calendar: 'hijri',
        form: 'era',
      }),
      // Their age at another event.
      normalizeProductRule({
        kind: 'age_at_event',
        lifespanEventId: LIFESPAN_ID,
        eventId: OTHER_EVENT,
        years: 40,
        calendar: 'hijri',
      }),
    ];
    for (const rule of others) {
      const draft = draftOfRule({ ruleId: ID, rule, citations: [] }, LIFESPAN_ID);
      expect(draft).toMatchObject({ id: ID, citations: [] });
      expect(draft.kind).not.toBe('age');
      expect(ruleOfDraft(draft, LIFESPAN_ID)).toEqual({ ok: true, rule });
    }
  });

  it('offers each kind of rule with another event, from the lifespan’s side', () => {
    expect(LINK_RULE_KINDS.map((kind) => newLinkRuleDraft(kind, ID))).toMatchObject([
      { kind: 'order' },
      { kind: 'gap' },
      { kind: 'years', form: 'aged', direction: 'before' },
      { kind: 'years', form: '' },
    ]);
  });
});

describe('ownRuleIds', () => {
  it('lists the rules that name only the lifespan, and leaves out one tied to another event', () => {
    const tied = normalizeProductRule({
      kind: 'before',
      x: LIFESPAN_ID,
      y: OTHER_EVENT,
    });
    const drafts: LifespanRuleDraft[] = [
      ...storedRules.map((stored) => draftOfRule(stored, LIFESPAN_ID)),
      draftOfRule({ ruleId: ID, rule: tied, citations: [] }, LIFESPAN_ID),
    ];
    expect(ownRuleIds(drafts, LIFESPAN_ID)).toEqual(storedRules.map((stored) => stored.ruleId));
  });
});
