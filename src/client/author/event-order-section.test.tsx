import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { normalizeProductRule } from '@/shared/model';
import type { OrderRule, RelatedEventOrder } from '@/shared/model';
import { strings } from '@/shared/strings';

import { EventOrderSection, EventOrderView } from './event-order-section';
import {
  ALI_ID,
  ALI_LIFE_ID,
  BADR_ID,
  EVENT_ID,
  HIJRA_ID,
  UHUD_ID,
  otherEvents,
} from './testing/events';
import type { EventOrderState } from './use-event-order';

const text = strings.author.event.editor.order;

const RULE_ID = '00000000-0000-4000-8000-0000000000aa';
const OTHER_RULE_ID = '00000000-0000-4000-8000-0000000000ab';
const PARTICIPATION_ID = '00000000-0000-4000-8000-0000000000ac';

/** This event comes after the Hijra: the rule is the Hijra's, so the Hijra's editor shows it. */
const hijraBeforeThis: OrderRule = {
  kind: 'author',
  ruleId: RULE_ID,
  rule: normalizeProductRule({ kind: 'before', x: HIJRA_ID, y: EVENT_ID }),
  subjectEventId: EVENT_ID,
  editor: { type: 'event', id: EVENT_ID },
};
/** A rule between two other events: it is edited where its first event is, and read from there. */
const uhudAfterBadr: OrderRule = {
  kind: 'author',
  ruleId: OTHER_RULE_ID,
  rule: normalizeProductRule({ kind: 'after', x: UHUD_ID, y: BADR_ID }),
  subjectEventId: UHUD_ID,
  editor: { type: 'event', id: UHUD_ID },
};
const tookPart: OrderRule = {
  kind: 'implied',
  participationId: PARTICIPATION_ID,
  entityName: 'ʿAlī',
  eventTitle: 'The Battle of the Trench',
  property: 'after_end',
  editor: { type: 'event', id: EVENT_ID },
};

const related = (patch: Partial<RelatedEventOrder> & Pick<RelatedEventOrder, 'eventId'>) =>
  ({
    title: 'Another event',
    editor: { type: 'event', id: patch.eventId },
    answer: 'unknown',
    detail: 'A sentence about them.',
    rules: [],
    ...patch,
  }) satisfies RelatedEventOrder;

const view = (state: EventOrderState) =>
  renderToStaticMarkup(<EventOrderView state={state} events={otherEvents} eventId={EVENT_ID} />);

describe('How its order was worked out', () => {
  const available: EventOrderState = {
    status: 'available',
    related: [
      related({
        eventId: HIJRA_ID,
        title: 'The Hijra',
        answer: 'after',
        detail: 'This event begins after The Hijra begins.',
        rules: [hijraBeforeThis, { kind: 'momentary', eventTitle: 'The Hijra' }],
      }),
      related({
        eventId: BADR_ID,
        title: 'Battle of Badr',
        answer: 'before',
        rules: [uhudAfterBadr],
      }),
      related({
        eventId: ALI_LIFE_ID,
        title: 'Life of ʿAlī',
        editor: { type: 'entity', id: ALI_ID },
        answer: 'after',
        rules: [tookPart, { kind: 'positive', eventTitle: 'Life of ʿAlī' }],
      }),
      related({
        eventId: UHUD_ID,
        title: 'Battle of Uḥud',
        answer: 'same_time',
        rules: [],
      }),
      related({ eventId: '00000000-0000-4000-8000-0000000000ad', title: 'The Truce' }),
    ],
  };

  it('lists the events it comes before, after, and the ones whose order is unknown, in groups', () => {
    const html = view(available);
    const positions = [
      text.groups.before,
      text.groups.after,
      text.groups.same_time,
      text.groups.unknown,
    ].map((heading) => html.indexOf(heading));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html).toContain('The Hijra');
    expect(html).toContain('The Truce');
  });

  it('links each related event to its editor, and a lifespan to its entity', () => {
    const html = view(available);
    expect(html).toContain(`href="/author/events/${HIJRA_ID}"`);
    expect(html).toContain(`href="/author/entities/${ALI_ID}"`);
  });

  it('names each deciding rule in plain words and links it to where it is edited', () => {
    const html = view(available);
    // A rule that names this event reads from this event.
    expect(html).toContain('It came after The Hijra (this event)');
    expect(html).toContain(`href="/author/events/${EVENT_ID}#rule-${RULE_ID}"`);
    // A rule between two others reads from its first event, and links to that event's editor.
    expect(html).toContain('It came after Battle of Badr (Battle of Uḥud)');
    expect(html).toContain(`href="/author/events/${UHUD_ID}#rule-${OTHER_RULE_ID}"`);
    expect(html).toContain(text.decidedBy);
  });

  it('words a rule that follows from taking part, and the two that every event has', () => {
    const html = view(available);
    expect(html).toContain(
      'ʿAlī took part in The Battle of the Trench. Implies their life ended before the event began.',
    );
    expect(html).toContain(`href="/author/events/${EVENT_ID}#participation-${PARTICIPATION_ID}"`);
    expect(html).toContain('The Hijra is a moment, so it begins and ends together.');
    expect(html).toContain('Life of ʿAlī cannot end before it begins.');
  });

  it('says plainly that no rule decides an order that is unknown, and names none', () => {
    const html = view({ status: 'available', related: [related({ eventId: UHUD_ID })] });
    expect(html).toContain(text.undecided);
    expect(html).not.toContain(text.decidedBy);
  });

  it('says an event with no related events has none', () => {
    expect(view({ status: 'available', related: [] })).toContain(text.empty);
  });

  it('says why there is no order yet, and that it is still on its way', () => {
    expect(view({ status: 'draft' })).toContain(text.draft);
    expect(view({ status: 'unavailable', reason: 'validation' })).toContain(
      text.unavailable.validation,
    );
    expect(view({ status: 'unavailable', reason: 'contradiction' })).toContain(
      text.unavailable.contradiction,
    );
    expect(view({ status: 'loading' })).toContain(text.loading);
    expect(view({ status: 'error' })).toContain(text.error);
  });

  it('shows nothing for an event that is not saved yet, which the check does not know', () => {
    const section = (saved: boolean) =>
      renderToStaticMarkup(
        <EventOrderSection
          eventId={EVENT_ID}
          saved={saved}
          savedOrder={null}
          events={otherEvents}
        />,
      );
    expect(section(false)).toBe('');
    expect(section(true)).toContain(text.heading);
  });
});
