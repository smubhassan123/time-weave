import { describe, expect, it } from 'vitest';

import { dateRuleFields, emptyDateForm, emptyDateParts } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { normalizeProductRule } from '@/shared/model';
import type { ProductRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventLabels } from './event-labels';
import { eventRuleText } from './event-rule-text';
import type { EventRuleContext } from './event-rules';
import { ALI_LIFE_ID, EVENT_ID, HIJRA_ID, UHUD_ID, otherEvents } from './testing/events';

const labels = eventLabels(otherEvents, EVENT_ID);
const ctx: EventRuleContext = { eventId: EVENT_ID, kind: 'duration' };
const text = strings.author.event.rules;

const wordsOf = (rule: ProductRule, context = ctx) =>
  eventRuleText(normalizeProductRule(rule), context, labels);

function dateRule(form: Partial<DateForm>, endpoint: 'start' | 'end' = 'start'): ProductRule {
  const date = dateRuleFields({ ...emptyDateForm(), ...form });
  if (!date.ok) {
    throw new Error(date.message);
  }
  return { kind: 'endpoint_date', x: { eventId: EVENT_ID, endpoint }, date: date.fields };
}

describe('"Means: …" for every kind of rule', () => {
  it('words an order rule against the other event, from this event’s side', () => {
    expect(wordsOf({ kind: 'after', x: EVENT_ID, y: UHUD_ID })).toEqual({
      sentence: 'It came after Battle of Uḥud',
      means: 'Means: it began after Battle of Uḥud had ended.',
    });
    expect(wordsOf({ kind: 'before', x: EVENT_ID, y: UHUD_ID })).toEqual({
      sentence: 'It came before Battle of Uḥud',
      means: 'Means: it ended before Battle of Uḥud began.',
    });
    expect(wordsOf({ kind: 'starts_before', x: EVENT_ID, y: UHUD_ID }).means).toBe(
      'Means: its start is earlier than the start of Battle of Uḥud. Either may end first.',
    );
    expect(wordsOf({ kind: 'same_time', x: EVENT_ID, y: UHUD_ID }).means).toBe(
      'Means: it began at exactly the moment Battle of Uḥud began.',
    );
    expect(wordsOf({ kind: 'meets', x: EVENT_ID, y: UHUD_ID }).means).toBe(
      'Means: it ended at exactly the moment Battle of Uḥud began, with no gap.',
    );
    expect(wordsOf({ kind: 'contained_in', x: EVENT_ID, y: UHUD_ID }).means).toBe(
      'Means: it began no earlier than Battle of Uḥud began, and ended no later than Battle of Uḥud ended.',
    );
  });

  it('words the same stored rule from the other side when it is the other event’s', () => {
    // "Uḥud came before this event" reads, from this event, as "it came after Uḥud".
    expect(wordsOf({ kind: 'before', x: UHUD_ID, y: EVENT_ID }).sentence).toBe(
      'It came after Battle of Uḥud',
    );
    expect(wordsOf({ kind: 'meets', x: UHUD_ID, y: EVENT_ID }).sentence).toBe(
      'It began right after Battle of Uḥud',
    );
    expect(wordsOf({ kind: 'contained_in', x: UHUD_ID, y: EVENT_ID }).sentence).toBe(
      'It contains Battle of Uḥud',
    );
    expect(wordsOf({ kind: 'starts_before', x: UHUD_ID, y: EVENT_ID }).sentence).toBe(
      'It began after Battle of Uḥud began',
    );
  });

  it('says which endpoints "at or before" compares, and names a lifespan point as a birth', () => {
    expect(
      wordsOf({
        kind: 'at_or_before',
        x: { eventId: EVENT_ID, endpoint: 'end' },
        y: { eventId: ALI_LIFE_ID, endpoint: 'start' },
      }),
    ).toEqual({
      sentence: 'Its end came at or before the birth of ʿAlī',
      means: 'Means: its end is not later than the birth of ʿAlī.',
    });
    expect(
      wordsOf({
        kind: 'at_or_before',
        x: { eventId: EVENT_ID, endpoint: 'start' },
        y: { eventId: UHUD_ID, endpoint: 'end' },
      }).sentence,
    ).toBe('Its start came at or before the end of Battle of Uḥud');
  });

  it('words a gap by the time between the events’ ends and starts, never as a date', () => {
    expect(
      wordsOf({
        kind: 'gap',
        x: UHUD_ID,
        y: EVENT_ID,
        elapsed: { unit: 'days', min: '3', max: '5' },
      }),
    ).toEqual({
      sentence: 'It began between 3 and 5 days after Battle of Uḥud ended',
      means:
        'Means: the time from the end of Battle of Uḥud to the start of this event is between 3 and 5 days.',
    });
    expect(
      wordsOf({
        kind: 'gap',
        x: EVENT_ID,
        y: UHUD_ID,
        elapsed: { unit: 'hours', min: '2', max: null },
      }).sentence,
    ).toBe('It ended at least 2 hours before Battle of Uḥud began');
    expect(
      wordsOf({
        kind: 'gap',
        x: UHUD_ID,
        y: EVENT_ID,
        elapsed: { unit: 'days', min: '1', max: '1' },
      }).sentence,
    ).toBe('It began exactly 1 day after Battle of Uḥud ended');
  });

  it('words a duration relative to its start, and invents no end date', () => {
    expect(
      wordsOf({
        kind: 'duration',
        x: EVENT_ID,
        elapsed: { unit: 'days', min: '14', max: '30' },
      }),
    ).toEqual({
      sentence: 'It lasted between 14 and 30 days',
      means: 'Means: it ended between 14 and 30 days after it began.',
    });
    expect(
      wordsOf({
        kind: 'duration',
        x: EVENT_ID,
        elapsed: { unit: 'minutes', min: null, max: '90' },
      }).sentence,
    ).toBe('It lasted at most 90 minutes');
  });

  it('words a date as a window at the precision given, for a lasting event and a moment', () => {
    expect(
      wordsOf(
        dateRule({
          calendar: 'julian',
          from: { ...emptyDateParts(), precision: 'month', year: '627', month: '3' },
        }),
      ),
    ).toEqual({
      sentence: 'It began in March 627 CE',
      means: 'Means: In March 627 CE.',
    });
    expect(
      wordsOf(dateRule({ calendar: 'julian', from: { ...emptyDateParts(), year: '627' } }, 'end'))
        .sentence,
    ).toBe('It ended in 627 CE');
    const momentRule = normalizeProductRule({
      kind: 'endpoint_date',
      x: { eventId: EVENT_ID },
      date: (() => {
        const date = dateRuleFields({
          ...emptyDateForm(),
          calendar: 'julian',
          from: { ...emptyDateParts(), year: '627' },
        });
        if (!date.ok) {
          throw new Error(date.message);
        }
        return date.fields;
      })(),
    });
    expect(
      eventRuleText(momentRule, { eventId: EVENT_ID, kind: 'momentary' }, labels).sentence,
    ).toBe('It happened in 627 CE');
  });

  it('adds the Hijri two-day allowance for the moon to a Hijri date’s meaning', () => {
    const words = wordsOf(
      dateRule({
        calendar: 'hijri',
        from: { ...emptyDateParts(), precision: 'month', year: '5', month: '10' },
      }),
    );
    expect(words.sentence).toBe('It began in Shawwāl 5 AH');
    expect(words.means).toMatch(/^Means: Sometime between February 627 CE and March 627 CE\./);
    expect(words.means).toContain(
      'Hijri dates allow 2 days either way for the sighting of the moon.',
    );
  });

  it('leaves the Hijri allowance out of a Gregorian date, and says an approximate date fixes none', () => {
    expect(
      wordsOf(dateRule({ calendar: 'julian', from: { ...emptyDateParts(), year: '570' } })).means,
    ).not.toContain('Hijri');
    expect(
      wordsOf(
        dateRule({
          calendar: 'julian',
          approximate: true,
          from: { ...emptyDateParts(), year: '570' },
        }),
      ),
    ).toEqual({
      sentence: 'It began around 570 CE',
      means: strings.author.entity.rules.approximateMeans,
    });
  });

  it('words an age by the lifespan it counts from, in the calendar’s kind of year', () => {
    expect(
      wordsOf({
        kind: 'age_at_event',
        lifespanEventId: ALI_LIFE_ID,
        eventId: EVENT_ID,
        years: 23,
        calendar: 'hijri',
      }),
    ).toEqual({
      sentence: 'ʿAlī was aged 23 at the start of this event, counting lunar years',
      means: 'Means: 23 full lunar years pass from the birth of ʿAlī to the start of this event.',
    });
    expect(
      wordsOf({
        kind: 'age_at_event',
        lifespanEventId: ALI_LIFE_ID,
        eventId: EVENT_ID,
        years: 40,
        calendar: 'gregorian',
      }).sentence,
    ).toContain('solar years');
  });

  it('words “N full years after” and “in the Nth year after” differently, each with its calendar', () => {
    expect(
      wordsOf({
        kind: 'calendar_years_after',
        from: { eventId: HIJRA_ID, endpoint: 'start' },
        to: { eventId: EVENT_ID, endpoint: 'start' },
        years: 3,
        calendar: 'hijri',
        form: 'age',
      }),
    ).toEqual({
      sentence: 'It began 3 full lunar years after the start of The Hijra',
      means: 'Means: 3 full lunar years have passed since the start of The Hijra, but not yet 4.',
    });
    expect(
      wordsOf({
        kind: 'calendar_years_after',
        from: { eventId: ALI_LIFE_ID, endpoint: 'end' },
        to: { eventId: EVENT_ID, endpoint: 'end' },
        years: 3,
        calendar: 'julian',
        form: 'era',
      }),
    ).toEqual({
      sentence: 'It ended in solar year 3 after the death of ʿAlī',
      means: 'Means: 2 full solar years have passed since the death of ʿAlī, but not yet 3.',
    });
  });

  it('words the endpoint relations by the endpoints they compare, from either side', () => {
    const at = (
      kind: 'strictly_before' | 'same_instant' | 'at_or_before',
      thisFirst: boolean,
      theirEndpoint: 'start' | 'end' = 'end',
    ): ProductRule => {
      const mine = { eventId: EVENT_ID, endpoint: 'start' as const };
      const theirs = { eventId: UHUD_ID, endpoint: theirEndpoint };
      return thisFirst ? { kind, x: mine, y: theirs } : { kind, x: theirs, y: mine };
    };
    expect(wordsOf(at('strictly_before', true))).toEqual({
      sentence: 'Its start came before the end of Battle of Uḥud',
      means: 'Means: its start is earlier than the end of Battle of Uḥud.',
    });
    // The other event's start, strictly before this start, is a start-to-start order of its own.
    expect(wordsOf(at('strictly_before', false, 'start')).sentence).toBe(
      'It began after Battle of Uḥud began',
    );
    expect(wordsOf(at('same_instant', false, 'start')).sentence).toBe(
      'It began at the same time as Battle of Uḥud',
    );
    expect(
      wordsOf({
        kind: 'strictly_before',
        x: { eventId: UHUD_ID, endpoint: 'start' },
        y: { eventId: EVENT_ID, endpoint: 'end' },
      }),
    ).toEqual({
      sentence: 'Its end came after the start of Battle of Uḥud',
      means: 'Means: its end is later than the start of Battle of Uḥud.',
    });
    expect(wordsOf(at('at_or_before', false))).toEqual({
      sentence: 'Its start came at or after the end of Battle of Uḥud',
      means: 'Means: its start is not earlier than the end of Battle of Uḥud.',
    });
    expect(wordsOf(at('same_instant', true))).toEqual({
      sentence: 'Its start came at the same moment as the end of Battle of Uḥud',
      means: 'Means: its start is at exactly the moment of the end of Battle of Uḥud.',
    });
    expect(wordsOf(at('same_instant', false)).sentence).toBe('It began right after Battle of Uḥud');
  });

  it('words a gap between other endpoints by those endpoints', () => {
    const elapsed = { unit: 'days' as const, min: '3', max: null };
    expect(
      wordsOf({
        kind: 'gap',
        x: UHUD_ID,
        xEndpoint: 'start',
        y: EVENT_ID,
        yEndpoint: 'end',
        elapsed,
      }),
    ).toEqual({
      sentence: 'Its end came at least 3 days after the start of Battle of Uḥud',
      means: 'Means: the time from the start of Battle of Uḥud to its end is at least 3 days.',
    });
    expect(
      wordsOf({
        kind: 'gap',
        x: EVENT_ID,
        xEndpoint: 'start',
        y: UHUD_ID,
        yEndpoint: 'end',
        elapsed,
      }),
    ).toEqual({
      sentence: 'Its start came at least 3 days before the end of Battle of Uḥud',
      means: 'Means: the time from its start to the end of Battle of Uḥud is at least 3 days.',
    });
  });

  it('words years counted from this event to another, and an age of this person at another event', () => {
    expect(
      wordsOf({
        kind: 'calendar_years_after',
        from: { eventId: EVENT_ID, endpoint: 'end' },
        to: { eventId: HIJRA_ID, endpoint: 'start' },
        years: 3,
        calendar: 'hijri',
        form: 'age',
      }),
    ).toEqual({
      sentence: 'The start of The Hijra came 3 full lunar years after its end',
      means:
        'Means: 3 full lunar years have passed from its end to the start of The Hijra, but not yet 4.',
    });
    expect(
      wordsOf({
        kind: 'calendar_years_after',
        from: { eventId: EVENT_ID, endpoint: 'start' },
        to: { eventId: HIJRA_ID, endpoint: 'start' },
        years: 3,
        calendar: 'julian',
        form: 'era',
      }),
    ).toEqual({
      sentence: 'The start of The Hijra came in solar year 3 after its start',
      means:
        'Means: 2 full solar years have passed from its start to the start of The Hijra, but not yet 3.',
    });
    const person: EventRuleContext = { eventId: ALI_LIFE_ID, kind: 'duration' };
    expect(
      wordsOf(
        {
          kind: 'age_at_event',
          lifespanEventId: ALI_LIFE_ID,
          eventId: HIJRA_ID,
          years: 23,
          calendar: 'hijri',
        },
        person,
      ),
    ).toEqual({
      sentence: 'ʿAlī was aged 23 at the start of The Hijra, counting lunar years',
      means: 'Means: 23 full lunar years pass from the birth of ʿAlī to the start of The Hijra.',
    });
  });

  it('words an age counted from a point that is not a birth as plain years', () => {
    expect(
      wordsOf({
        kind: 'age_at_event',
        lifespanEventId: ALI_LIFE_ID,
        lifespanEndpoint: 'end',
        eventId: EVENT_ID,
        years: 2,
        calendar: 'hijri',
      }).sentence,
    ).toBe('It began 2 full lunar years after the death of ʿAlī');
  });

  it('words a rule between this event’s own start and end as “this event”', () => {
    expect(
      wordsOf({
        kind: 'strictly_before',
        x: { eventId: EVENT_ID, endpoint: 'start' },
        y: { eventId: EVENT_ID, endpoint: 'end' },
      }).sentence,
    ).toBe('Its start came before the end of this event');
    expect(
      wordsOf({
        kind: 'calendar_years_after',
        from: { eventId: EVENT_ID, endpoint: 'start' },
        to: { eventId: EVENT_ID, endpoint: 'end' },
        years: 63,
        calendar: 'hijri',
        form: 'age',
      }).sentence,
    ).toBe('The end of this event came 63 full lunar years after its start');
  });

  it('words the birth and death dates of a lifespan, and its ends in its own words', () => {
    const person: EventRuleContext = { eventId: ALI_LIFE_ID, kind: 'duration' };
    const date = dateRuleFields({ ...emptyDateForm(), from: { ...emptyDateParts(), year: '40' } });
    if (!date.ok) {
      throw new Error(date.message);
    }
    expect(
      wordsOf(
        { kind: 'endpoint_date', x: { eventId: ALI_LIFE_ID, endpoint: 'end' }, date: date.fields },
        person,
      ).sentence,
    ).toBe('Died in 40 AH');
    expect(
      wordsOf(
        {
          kind: 'at_or_before',
          x: { eventId: ALI_LIFE_ID, endpoint: 'start' },
          y: { eventId: UHUD_ID, endpoint: 'start' },
        },
        person,
      ).sentence,
    ).toBe('Its birth came at or before the start of Battle of Uḥud');
  });

  it('words a date that is only words, without a window', () => {
    expect(wordsOf(dateRule({ mode: 'pending', wording: 'in the spring' }))).toEqual({
      sentence: 'It began: in the spring',
      means: strings.author.entity.rules.pendingMeans,
    });
  });

  it('names an event it does not know without guessing', () => {
    expect(
      wordsOf({ kind: 'after', x: EVENT_ID, y: '00000000-0000-4000-8000-0000000000ff' }).sentence,
    ).toBe(`It came after ${text.unknownEvent}`);
  });
});
