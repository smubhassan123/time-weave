import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { normalizeProductRule, productRuleSchema, timingRuleSchema } from '@/shared/model';
import type { AuthoredRule, EventListItem, ProductRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  draftOfRule,
  insidePeriodChoices,
  insideRuleDraft,
  newEventRuleDraft,
  ruleOfDraft,
} from './event-rules';
import type { EventRuleBody, EventRuleContext, EventRuleDraft } from './event-rules';
import { ALI_LIFE_ID, BADR_ID, EVENT_ID, EVENT_RULE_ID, HIJRA_ID, UHUD_ID } from './testing/events';
import { timingOf } from './testing/paths';

const text = strings.author.event.rules.errors;

const ctx: EventRuleContext = { eventId: EVENT_ID, kind: 'duration' };
const moment: EventRuleContext = { eventId: EVENT_ID, kind: 'momentary' };

const draftOf = (body: EventRuleBody): EventRuleDraft => ({
  ...body,
  id: EVENT_RULE_ID,
  citations: [],
});
const stored = (draft: EventRuleDraft, context = ctx): AuthoredRule => {
  const result = ruleOfDraft(draft, context);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return { ruleId: EVENT_RULE_ID, rule: result.rule, citations: [] };
};

const order = (
  relation: Extract<EventRuleBody, { kind: 'order' }>['relation'],
  patch: Partial<Extract<EventRuleBody, { kind: 'order' }>> = {},
): EventRuleBody => ({
  kind: 'order',
  relation,
  otherId: UHUD_ID,
  mine: 'start',
  theirs: 'end',
  reversed: false,
  ...patch,
});

const days = (min: string, max: string) => ({ unit: 'days' as const, min, max });

const gap = (
  patch: Partial<Extract<EventRuleBody, { kind: 'gap' }>> = {},
): Extract<EventRuleBody, { kind: 'gap' }> => ({
  kind: 'gap',
  direction: 'after',
  otherId: UHUD_ID,
  mine: 'start',
  theirs: 'end',
  elapsed: days('3', '5'),
  ...patch,
});

const years = (
  patch: Partial<Extract<EventRuleBody, { kind: 'years' }>> = {},
): Extract<EventRuleBody, { kind: 'years' }> => ({
  kind: 'years',
  direction: 'after',
  otherId: HIJRA_ID,
  mine: 'start',
  theirs: 'start',
  form: 'age',
  calendar: 'hijri',
  years: '3',
  ...patch,
});

const startDate = (() => {
  const date = dateRuleFields({
    ...emptyDateForm(),
    calendar: 'hijri',
    from: { ...emptyDateParts(), precision: 'month', year: '5', month: '10' },
  });
  if (!date.ok) {
    throw new Error(date.message);
  }
  return date.fields;
})();

/**
 * Every product rule of plan 5.8 that the author offers, as the editor drafts it for the event
 * under edit (`EVENT_ID`) and the product rule it must come to.
 */
const cases: {
  name: string;
  body: EventRuleBody;
  product: ProductRule;
  context?: EventRuleContext;
}[] = [
  { name: 'before', body: order('before'), product: { kind: 'before', x: EVENT_ID, y: UHUD_ID } },
  { name: 'after', body: order('after'), product: { kind: 'after', x: EVENT_ID, y: UHUD_ID } },
  {
    name: 'starts_before',
    body: order('starts_before'),
    product: { kind: 'starts_before', x: EVENT_ID, y: UHUD_ID },
  },
  {
    name: 'at_or_before',
    body: order('at_or_before', { mine: 'end', theirs: 'start' }),
    product: {
      kind: 'at_or_before',
      x: { eventId: EVENT_ID, endpoint: 'end' },
      y: { eventId: UHUD_ID, endpoint: 'start' },
    },
  },
  {
    name: 'same_time',
    body: order('same_time'),
    product: { kind: 'same_time', x: EVENT_ID, y: UHUD_ID },
  },
  { name: 'meets', body: order('meets'), product: { kind: 'meets', x: EVENT_ID, y: UHUD_ID } },
  {
    name: 'contained_in',
    body: order('inside'),
    product: { kind: 'contained_in', x: EVENT_ID, y: UHUD_ID },
  },
  {
    name: 'gap (this began after the other ended)',
    body: gap(),
    product: {
      kind: 'gap',
      x: UHUD_ID,
      y: EVENT_ID,
      elapsed: { unit: 'days', min: '3', max: '5' },
    },
  },
  {
    name: 'gap (this ended before the other began)',
    body: gap({
      direction: 'before',
      mine: 'end',
      theirs: 'start',
      elapsed: days('', '5'),
    }),
    product: {
      kind: 'gap',
      x: EVENT_ID,
      y: UHUD_ID,
      elapsed: { unit: 'days', min: null, max: '5' },
    },
  },
  {
    name: 'duration',
    body: { kind: 'duration', elapsed: { unit: 'hours', min: '1.5', max: '4' } },
    product: {
      kind: 'duration',
      x: EVENT_ID,
      elapsed: { unit: 'hours', min: '1.5', max: '4' },
    },
  },
  {
    name: 'endpoint_date on the end of a lasting event',
    body: { kind: 'date', endpoint: 'end', date: dateForm() },
    product: {
      kind: 'endpoint_date',
      x: { eventId: EVENT_ID, endpoint: 'end' },
      date: startDate,
    },
  },
  {
    name: 'endpoint_date on a moment (its occurrence)',
    body: { kind: 'date', endpoint: 'start', date: dateForm() },
    product: { kind: 'endpoint_date', x: { eventId: EVENT_ID }, date: startDate },
    context: moment,
  },
  {
    name: 'age_at_event (the other event is the person, from their birth to the start of this one)',
    body: years({ otherId: ALI_LIFE_ID, form: 'aged', years: '63' }),
    product: {
      kind: 'age_at_event',
      lifespanEventId: ALI_LIFE_ID,
      eventId: EVENT_ID,
      years: 63,
      calendar: 'hijri',
    },
  },
  {
    name: 'calendar_years_after in the age form',
    body: years({ mine: 'end' }),
    product: {
      kind: 'calendar_years_after',
      from: { eventId: HIJRA_ID, endpoint: 'start' },
      to: { eventId: EVENT_ID, endpoint: 'end' },
      years: 3,
      calendar: 'hijri',
      form: 'age',
    },
  },
  {
    name: 'calendar_years_after in the era form',
    body: years({ theirs: 'end', form: 'era', calendar: 'julian' }),
    product: {
      kind: 'calendar_years_after',
      from: { eventId: HIJRA_ID, endpoint: 'end' },
      to: { eventId: EVENT_ID, endpoint: 'start' },
      years: 3,
      calendar: 'julian',
      form: 'era',
    },
  },
  {
    name: 'strictly_before between the chosen endpoints',
    body: order('strictly_before', { mine: 'start', theirs: 'end' }),
    product: {
      kind: 'strictly_before',
      x: { eventId: EVENT_ID, endpoint: 'start' },
      y: { eventId: UHUD_ID, endpoint: 'end' },
    },
  },
  {
    name: 'strictly_before, read from the other event (later than)',
    body: order('strictly_after', { mine: 'end', theirs: 'end' }),
    product: {
      kind: 'strictly_before',
      x: { eventId: UHUD_ID, endpoint: 'end' },
      y: { eventId: EVENT_ID, endpoint: 'end' },
    },
  },
  {
    name: 'at_or_before, read from the other event (at or after)',
    body: order('at_or_after', { mine: 'start', theirs: 'end' }),
    product: {
      kind: 'at_or_before',
      x: { eventId: UHUD_ID, endpoint: 'end' },
      y: { eventId: EVENT_ID, endpoint: 'start' },
    },
  },
  {
    name: 'same_instant between the chosen endpoints',
    body: order('same_instant', { mine: 'end', theirs: 'end' }),
    product: {
      kind: 'same_instant',
      x: { eventId: EVENT_ID, endpoint: 'end' },
      y: { eventId: UHUD_ID, endpoint: 'end' },
    },
  },
  {
    name: 'same_instant, stored with the other event first',
    body: order('same_instant', { mine: 'end', theirs: 'start', reversed: true }),
    product: {
      kind: 'same_instant',
      x: { eventId: UHUD_ID, endpoint: 'start' },
      y: { eventId: EVENT_ID, endpoint: 'end' },
    },
  },
  {
    name: 'same_time, stored with the other event first',
    body: order('same_time', { reversed: true }),
    product: { kind: 'same_time', x: UHUD_ID, y: EVENT_ID },
  },
  {
    name: 'a gap between other endpoints, read from the other event',
    body: gap({ direction: 'after', mine: 'end', theirs: 'end' }),
    product: {
      kind: 'gap',
      x: UHUD_ID,
      xEndpoint: 'end',
      y: EVENT_ID,
      yEndpoint: 'end',
      elapsed: { unit: 'days', min: '3', max: '5' },
    },
  },
  {
    name: 'calendar_years_after counted from this event, to the other',
    body: years({ direction: 'before', mine: 'end', form: 'era' }),
    product: {
      kind: 'calendar_years_after',
      from: { eventId: EVENT_ID, endpoint: 'end' },
      to: { eventId: HIJRA_ID, endpoint: 'start' },
      years: 3,
      calendar: 'hijri',
      form: 'era',
    },
  },
  {
    name: 'age_at_event of this person at another event, between chosen endpoints',
    body: years({
      direction: 'before',
      otherId: UHUD_ID,
      form: 'aged',
      theirs: 'end',
      years: '40',
    }),
    product: {
      kind: 'age_at_event',
      lifespanEventId: EVENT_ID,
      lifespanEndpoint: 'start',
      eventId: UHUD_ID,
      eventEndpoint: 'end',
      years: 40,
      calendar: 'hijri',
    },
  },
  {
    name: 'a rule between this event’s own start and end',
    body: years({ direction: 'before', otherId: EVENT_ID, theirs: 'end', years: '63' }),
    product: {
      kind: 'calendar_years_after',
      from: { eventId: EVENT_ID, endpoint: 'start' },
      to: { eventId: EVENT_ID, endpoint: 'end' },
      years: 63,
      calendar: 'hijri',
      form: 'age',
    },
  },
  {
    name: 'contained_in itself',
    body: order('inside', { otherId: EVENT_ID }),
    product: { kind: 'contained_in', x: EVENT_ID, y: EVENT_ID },
  },
];

function dateForm() {
  return {
    ...emptyDateForm(),
    calendar: 'hijri' as const,
    from: { ...emptyDateParts(), precision: 'month' as const, year: '5', month: '10' },
  };
}

describe('the payload of every rule kind', () => {
  it('stores an amount in its canonical form', () => {
    const result = ruleOfDraft(
      draftOf({ kind: 'duration', elapsed: { unit: 'hours', min: '1.50', max: '04' } }),
      ctx,
    );
    expect(result.ok).toBe(false);
    expect(
      ruleOfDraft(
        draftOf({ kind: 'duration', elapsed: { unit: 'hours', min: '1.50', max: '4' } }),
        ctx,
      ),
    ).toMatchObject({ ok: true, rule: { definition: { unit: 'hours', min: '1.5', max: '4' } } });
  });

  it('covers every product rule: the twelve of plan 5.8, and the two between any endpoints', () => {
    const offered = productRuleSchema.options.map((option) => option.shape.kind.value).sort();
    expect(offered).toHaveLength(14);
    const covered = [...new Set(cases.map(({ product }) => product.kind))].sort();
    expect(covered).toEqual(offered);
  });

  it.each(cases.map((c) => [c.name, c] as const))(
    '%s: the draft maps to the product rule’s stored rule, and reads back as the same draft',
    (_name, { body, product, context = ctx }) => {
      const draft = draftOf(body);
      const result = ruleOfDraft(draft, context);
      expect(result).toEqual({ ok: true, rule: normalizeProductRule(product) });
      if (!result.ok) {
        return;
      }
      expect(timingRuleSchema.safeParse(result.rule).success).toBe(true);
      const shown = draftOfRule(
        { ruleId: EVENT_RULE_ID, rule: result.rule, citations: [] },
        context,
      );
      // The draft, with the amounts as stored: `1.50` is kept as `1.5`.
      expect(shown).toMatchObject({ ...body, id: EVENT_RULE_ID, citations: [] });
      expect(ruleOfDraft(shown, context)).toEqual(result);
    },
  );

  it('maps the reverse readings of an order rule to the other event’s side', () => {
    expect(ruleOfDraft(draftOf(order('starts_after')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'starts_before', x: UHUD_ID, y: EVENT_ID }),
    });
    expect(ruleOfDraft(draftOf(order('met_by')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'meets', x: UHUD_ID, y: EVENT_ID }),
    });
    expect(ruleOfDraft(draftOf(order('contains')), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'contained_in', x: UHUD_ID, y: EVENT_ID }),
    });
  });

  it('reads a rule stored from the other event’s side as the same relation from this one', () => {
    // Made while editing the other event: "Uḥud came before the Trench", i.e. end(Uḥud) < start(this).
    const fromUhud = stored(draftOf(order('before', { otherId: EVENT_ID })), {
      eventId: UHUD_ID,
      kind: 'duration',
    });
    expect(draftOfRule(fromUhud, ctx)).toMatchObject({
      kind: 'order',
      relation: 'after',
      otherId: UHUD_ID,
    });
    const inside = stored(draftOf(order('inside', { otherId: EVENT_ID })), {
      eventId: UHUD_ID,
      kind: 'duration',
    });
    expect(draftOfRule(inside, ctx)).toMatchObject({ relation: 'contains', otherId: UHUD_ID });
    const storedGap = stored(draftOf(gap({ otherId: EVENT_ID, elapsed: days('1', '2') })), {
      eventId: UHUD_ID,
      kind: 'duration',
    });
    expect(draftOfRule(storedGap, ctx)).toMatchObject({
      kind: 'gap',
      direction: 'before',
      otherId: UHUD_ID,
    });
  });
});

describe('every rule that names the event can be edited', () => {
  const draftFor = (rule: ProductRule, context = ctx) =>
    draftOfRule(
      { ruleId: EVENT_RULE_ID, rule: normalizeProductRule(rule), citations: [] },
      context,
    );

  it('reads a rule that the other event holds first from this event’s side, and keeps its endpoints', () => {
    // "At or before" from the other event's side: the other's start is not later than this end.
    expect(
      draftFor({
        kind: 'at_or_before',
        x: { eventId: UHUD_ID, endpoint: 'start' },
        y: { eventId: EVENT_ID, endpoint: 'end' },
      }),
    ).toMatchObject({
      kind: 'order',
      relation: 'at_or_after',
      otherId: UHUD_ID,
      mine: 'end',
      theirs: 'start',
    });
    // Calendar years counted from this event to another.
    expect(
      draftFor({
        kind: 'calendar_years_after',
        from: { eventId: EVENT_ID, endpoint: 'start' },
        to: { eventId: UHUD_ID, endpoint: 'start' },
        years: 3,
        calendar: 'hijri',
        form: 'age',
      }),
    ).toMatchObject({ kind: 'years', direction: 'before', otherId: UHUD_ID, years: '3' });
    // This person's age at another event.
    expect(
      draftFor({
        kind: 'age_at_event',
        lifespanEventId: EVENT_ID,
        eventId: UHUD_ID,
        years: 40,
        calendar: 'hijri',
      }),
    ).toMatchObject({ kind: 'years', direction: 'before', form: 'aged', otherId: UHUD_ID });
  });

  it('shows the friendly relation when the endpoints are the ones it fixes, and the endpoints otherwise', () => {
    const strict = (a: 'start' | 'end', b: 'start' | 'end', mineFirst = true) =>
      draftFor({
        kind: 'strictly_before',
        x: mineFirst ? { eventId: EVENT_ID, endpoint: a } : { eventId: UHUD_ID, endpoint: a },
        y: mineFirst ? { eventId: UHUD_ID, endpoint: b } : { eventId: EVENT_ID, endpoint: b },
      });
    expect(strict('end', 'start')).toMatchObject({ relation: 'before' });
    expect(strict('start', 'start')).toMatchObject({ relation: 'starts_before' });
    expect(strict('start', 'end')).toMatchObject({
      relation: 'strictly_before',
      mine: 'start',
      theirs: 'end',
    });
    expect(strict('end', 'end', false)).toMatchObject({
      relation: 'strictly_after',
      mine: 'end',
      theirs: 'end',
    });
    expect(strict('start', 'start', false)).toMatchObject({ relation: 'starts_after' });
  });

  it('reads the same-time rules from either side, and remembers which event the rule names first', () => {
    const equal = (x: 'start' | 'end', y: 'start' | 'end', mineFirst: boolean) =>
      draftFor({
        kind: 'same_instant',
        x: { eventId: mineFirst ? EVENT_ID : UHUD_ID, endpoint: x },
        y: { eventId: mineFirst ? UHUD_ID : EVENT_ID, endpoint: y },
      });
    expect(equal('start', 'start', true)).toMatchObject({ relation: 'same_time', reversed: false });
    expect(equal('start', 'start', false)).toMatchObject({ relation: 'same_time', reversed: true });
    expect(equal('end', 'start', true)).toMatchObject({ relation: 'meets' });
    expect(equal('end', 'start', false)).toMatchObject({ relation: 'met_by' });
    expect(equal('start', 'end', true)).toMatchObject({
      relation: 'same_instant',
      mine: 'start',
      theirs: 'end',
      reversed: false,
    });
    expect(equal('start', 'end', false)).toMatchObject({
      relation: 'same_instant',
      mine: 'end',
      theirs: 'start',
      reversed: true,
    });
  });

  it('reads a rule that names this event twice with this event first', () => {
    expect(
      draftFor({
        kind: 'gap',
        x: EVENT_ID,
        y: EVENT_ID,
        elapsed: { unit: 'days', min: '1', max: null },
      }),
    ).toMatchObject({
      kind: 'gap',
      direction: 'before',
      otherId: EVENT_ID,
      mine: 'end',
      theirs: 'start',
    });
  });

  it('shows a rule that does not name this event for what it is: a mistake in the caller', () => {
    expect(() => draftFor({ kind: 'before', x: UHUD_ID, y: BADR_ID })).toThrow(/does not name/);
  });

  it('shows an exact instant, and a date with only its words', () => {
    const instant = dateRuleFields({
      ...emptyDateForm(),
      calendar: 'gregorian',
      from: {
        ...emptyDateParts(),
        precision: 'instant',
        year: '1970',
        month: '1',
        day: '1',
        time: '00:00:05',
      },
    });
    const words = dateRuleFields({
      ...emptyDateForm(),
      mode: 'around',
      wording: 'about the time of the treaty',
    });
    for (const date of [instant, words]) {
      if (!date.ok) {
        throw new Error(date.message);
      }
      const rule = normalizeProductRule({
        kind: 'endpoint_date',
        x: { eventId: EVENT_ID, endpoint: 'start' },
        date: date.fields,
      });
      const draft = draftOfRule({ ruleId: EVENT_RULE_ID, rule, citations: [] }, ctx);
      expect(draft.kind).toBe('date');
      expect(ruleOfDraft(draft, ctx)).toEqual({ ok: true, rule });
    }
  });
});

describe('what stops a rule from being saved', () => {
  const message = (body: EventRuleBody, context = ctx) => {
    const result = ruleOfDraft(draftOf(body), context);
    return result.ok ? null : result.message;
  };

  it('needs the other event', () => {
    expect(message(order('after', { otherId: '' }))).toBe(text.chooseEvent);
    expect(message(gap({ otherId: '', elapsed: days('1', '') }))).toBe(text.chooseEvent);
  });

  it('lets a rule name this event twice, for its own start and end', () => {
    expect(message(order('strictly_before', { otherId: EVENT_ID, theirs: 'end' }))).toBeNull();
    expect(message(gap({ otherId: EVENT_ID, elapsed: days('1', '') }))).toBeNull();
  });

  it('needs a date, with the calendar module’s reason when it is impossible', () => {
    expect(message({ kind: 'date', endpoint: 'start', date: emptyDateForm() })).toBe(
      strings.author.entity.date.errors.year,
    );
  });

  it('needs an amount in digits, not below 0, and the least not above the most', () => {
    const amounts = (min: string, max: string) => message(gap({ elapsed: days(min, max) }));
    expect(amounts('', '')).toBe(text.noAmount);
    expect(amounts('soon', '')).toBe(text.amount);
    expect(amounts('-1', '')).toBe(text.amount);
    expect(amounts('1e3', '')).toBe(text.amount);
    expect(amounts('5', '3')).toBe(text.minOverMax);
    expect(amounts('0.5', '')).toBeNull();
    expect(amounts('3', '3')).toBeNull();
  });

  it('needs an age to be a whole number of years within the calendar, for a person and a calendar', () => {
    const age = (patch: Partial<Extract<EventRuleBody, { kind: 'years' }>>) =>
      message(years({ otherId: ALI_LIFE_ID, form: 'aged', years: '63', ...patch }));
    expect(age({})).toBeNull();
    expect(age({ otherId: '' })).toBe(text.choosePerson);
    expect(age({ calendar: '' })).toBe(text.chooseCalendar);
    expect(age({ years: 'sixty' })).toMatch(/^Enter the years as a whole number from 0 to \d+\.$/);
    expect(age({ years: '-3' })).toMatch(/whole number/);
  });

  describe('“N years after”: a form and a calendar are required, never defaulted (plan 5.9)', () => {
    const yearsMessage = (patch: Partial<Extract<EventRuleBody, { kind: 'years' }>>) =>
      message(years(patch));

    it('starts with neither chosen, so a new one cannot be saved as it is', () => {
      const fresh = newEventRuleDraft('years', EVENT_RULE_ID);
      expect(fresh).toMatchObject({ kind: 'years', form: '', calendar: '' });
      expect(ruleOfDraft(draftOf(years({ form: '', calendar: '' })), ctx)).toEqual({
        ok: false,
        message: text.chooseForm,
      });
    });

    it('starts an age with the “aged” form chosen, and no calendar', () => {
      expect(newEventRuleDraft('age', EVENT_RULE_ID)).toMatchObject({
        kind: 'years',
        form: 'aged',
        calendar: '',
      });
    });

    it('refuses a missing form and a missing calendar, each with its own message', () => {
      expect(yearsMessage({})).toBeNull();
      expect(yearsMessage({ form: '' })).toBe(text.chooseForm);
      expect(yearsMessage({ calendar: '' })).toBe(text.chooseCalendar);
      expect(yearsMessage({ form: '', calendar: '' })).toBe(text.chooseForm);
    });

    it('stores the form and calendar the author chose', () => {
      for (const form of ['age', 'era'] as const) {
        for (const calendar of ['hijri', 'julian', 'gregorian'] as const) {
          const result = ruleOfDraft(draftOf(years({ form, calendar, years: '2' })), ctx);
          expect(result).toMatchObject({
            ok: true,
            rule: { kind: 'elapsed_calendar_years', yearCountForm: form, sourceCalendar: calendar },
          });
        }
      }
    });

    it('counts the Nth year from 1, and keeps the years within the calendar', () => {
      expect(yearsMessage({ form: 'era', years: '0' })).toMatch(/from 1 to/);
      expect(yearsMessage({ form: 'age', years: '0' })).toBeNull();
      expect(yearsMessage({ years: '100000' })).toMatch(/whole number from 0 to/);
    });

    it('needs the other event', () => {
      expect(yearsMessage({ otherId: '' })).toBe(text.chooseEvent);
    });
  });
});

describe('newEventRuleDraft', () => {
  it('starts each kind of rule empty, with nothing chosen for the author', () => {
    for (const kind of ['date', 'order', 'gap', 'duration', 'age', 'years'] as const) {
      const draft = newEventRuleDraft(kind, EVENT_RULE_ID);
      expect(draft).toMatchObject({ id: EVENT_RULE_ID, citations: [] });
      expect(ruleOfDraft(draft, ctx).ok).toBe(false);
    }
  });

  it('makes “inside a period” ready to save', () => {
    expect(ruleOfDraft(insideRuleDraft(EVENT_RULE_ID, UHUD_ID), ctx)).toEqual({
      ok: true,
      rule: normalizeProductRule({ kind: 'contained_in', x: EVENT_ID, y: UHUD_ID }),
    });
  });
});

describe('insidePeriodChoices: what "Inside a period" offers', () => {
  const listed = (id: string, displayClass: EventListItem['displayClass']): EventListItem => ({
    id,
    title: id,
    titleAr: null,
    kind: 'duration',
    displayClass,
    readiness: 'ready',
    lifespanOf: null,
    participantIds: [],
  });
  const events = [
    listed('badr', 'event'),
    listed('a-chapter', 'phase'),
    listed('medinan', 'period'),
    listed('early-chapter', 'phase'),
    listed('meccan', 'period'),
    listed('undated', 'period'),
    listed('before', 'period'),
    listed(EVENT_ID, 'period'),
  ];
  // Before, Meccan and Medinan follow one another; the chapters are dated the other way round.
  const timing = timingOf({
    before: ['570', '610'],
    meccan: ['610', '622'],
    medinan: ['622', '632'],
    'early-chapter': ['600', '610'],
    'a-chapter': ['700', '710'],
  });
  const ids = (list: readonly EventListItem[]) => list.map((event) => event.id);

  it('lists periods and then phases, each in time order, and no other event', () => {
    expect(ids(insidePeriodChoices(events, EVENT_ID, [], timing))).toEqual([
      'before',
      'meccan',
      'medinan',
      'undated',
      'early-chapter',
      'a-chapter',
    ]);
  });

  it('leaves an event with no earliest start after the dated ones, as it came', () => {
    expect(ids(insidePeriodChoices(events, EVENT_ID, [], new Map()))).toEqual([
      'medinan',
      'meccan',
      'undated',
      'before',
      'a-chapter',
      'early-chapter',
    ]);
  });

  it('leaves out the event itself and the periods it is inside already', () => {
    const inside = [
      insideRuleDraft(EVENT_RULE_ID, 'meccan'),
      draftOf(order('before', { otherId: 'before' })),
    ];
    expect(ids(insidePeriodChoices(events, EVENT_ID, inside, timing))).toEqual([
      'before',
      'medinan',
      'undated',
      'early-chapter',
      'a-chapter',
    ]);
  });
});
