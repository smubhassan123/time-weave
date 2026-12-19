// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { normalizeProductRule } from '@/shared/model';
import type { AuthoredRule } from '@/shared/model';
import { strings } from '@/shared/strings';

import { draftOfRule as eventDraftOfRule } from './event-rules';
import type { EventRuleDraft } from './event-rules';
import { EventRulesSection } from './event-rules-section';
import { draftOfRule as lifespanDraftOfRule, ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import { LifespanSection } from './lifespan-section';
import { LIFESPAN_ID } from './testing/builders';
import {
  BADR_ID,
  EVENT_ID,
  MECCAN_ID,
  MEDINAN_ID,
  SOURCE_ID,
  UHUD_ID,
  eventOptions,
  otherEvents,
  periodEvents,
} from './testing/events';
import { timingOf } from './testing/paths';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const when = strings.author.event.editor.when;
const rules = strings.author.event.rules;
const sources = { sources: eventOptions().sources, add: () => undefined };

let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

function mount(node: React.ReactNode): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

/** The button with this accessible name, or visible text. */
function button(page: HTMLElement, name: string | RegExp): HTMLButtonElement {
  const found = [...page.querySelectorAll('button')].find((candidate) => {
    const label = candidate.getAttribute('aria-label') ?? candidate.textContent;
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (found === undefined) {
    throw new Error(`no button ${String(name)}`);
  }
  return found;
}

const click = (element: HTMLElement) => {
  act(() => {
    element.click();
  });
};

/** The select with this label. */
function select(page: HTMLElement, label: string): HTMLSelectElement {
  const found = [...page.querySelectorAll('label')].find(
    (candidate) => candidate.textContent === label,
  );
  const control = found === undefined ? null : page.querySelector(`#${CSS.escape(found.htmlFor)}`);
  if (!(control instanceof HTMLSelectElement)) {
    throw new Error(`no select ${label}`);
  }
  return control;
}

function choose(control: HTMLSelectElement, value: string) {
  act(() => {
    control.value = value;
    control.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

const sentences = (page: HTMLElement) =>
  [...page.querySelectorAll('li > span:first-child')].map((span) => span.textContent);

let nextId = 0;
const newRuleId = () => `00000000-0000-4000-8000-00000000${String(++nextId).padStart(4, '0')}`;

describe('"Inside a period" on the rules of an event', () => {
  // The Meccan period began before the Medinan one; the Quraysh years have no dates.
  const timing = timingOf({ [MECCAN_ID]: ['610', '622'], [MEDINAN_ID]: ['622', '632'] });

  function EventSection({ initial = [] }: { initial?: readonly EventRuleDraft[] }) {
    const [drafts, setDrafts] = useState<readonly EventRuleDraft[]>(initial);
    return (
      <EventRulesSection
        eventId={EVENT_ID}
        kind="duration"
        rules={drafts}
        events={[...otherEvents, ...periodEvents]}
        catalog={sources}
        timing={timing}
        ruleErrors={{}}
        newRuleId={newRuleId}
        onRulesChange={setDrafts}
      />
    );
  }

  it('offers one button for each period and phase, periods first, and none for an event', () => {
    const page = mount(<EventSection />);
    expect(page.textContent).toContain(when.inside);
    expect(
      [...page.querySelectorAll('[aria-label^="Put it inside"]')].map((pill) =>
        pill.getAttribute('aria-label'),
      ),
    ).toEqual([
      'Put it inside The Quraysh years',
      'Put it inside The Meccan period',
      'Put it inside The Medinan period',
    ]);
    expect(page.querySelector('[aria-label="Put it inside Battle of Uḥud"]')).toBeNull();
  });

  it('puts the event inside a period or phase with one click, and then offers the others', () => {
    const page = mount(<EventSection />);
    click(button(page, 'Put it inside The Meccan period'));
    expect(sentences(page)).toEqual(['It happened inside The Meccan period']);
    expect(page.textContent).toContain(
      'Means: it began no earlier than The Meccan period began, and ended no later than The Meccan period ended.',
    );
    expect(page.querySelector('[aria-label="Put it inside The Meccan period"]')).toBeNull();
    click(button(page, 'Put it inside The Quraysh years'));
    click(button(page, 'Put it inside The Medinan period'));
    expect(sentences(page)).toEqual([
      'It happened inside The Meccan period',
      'It happened inside The Quraysh years',
      'It happened inside The Medinan period',
    ]);
    expect(page.querySelector('[aria-label^="Put it inside"]')).toBeNull();
  });

  it('does not offer a phase the event is inside already, as a rule loaded with it', () => {
    const inside = eventDraftOfRule(
      {
        ruleId: newRuleId(),
        rule: normalizeProductRule({ kind: 'contained_in', x: EVENT_ID, y: MEDINAN_ID }),
        citations: [],
      },
      { eventId: EVENT_ID, kind: 'duration' },
    );
    const page = mount(<EventSection initial={[inside]} />);
    expect(page.querySelector('[aria-label="Put it inside The Medinan period"]')).toBeNull();
    button(page, 'Put it inside The Meccan period');
  });

  it('lists the phases and periods first when the author picks the period for an “inside” rule', () => {
    const page = mount(<EventSection />);
    click(button(page, when.add));
    click(button(page, when.addKinds.order));
    choose(select(page, rules.fields.relation), 'inside');
    const options = [...select(page, rules.fields.otherEvent).options].map(
      (option) => option.textContent,
    );
    expect(options.slice(0, 4)).toEqual([
      rules.fields.chooseEvent,
      'The Quraysh years',
      'The Meccan period',
      'The Medinan period',
    ]);
  });

  it('offers this event itself, for the rules that compare its own start and end', () => {
    const page = mount(<EventSection />);
    click(button(page, when.add));
    click(button(page, when.addKinds.order));
    expect(
      [...select(page, rules.fields.otherEvent).options].map((option) => option.textContent),
    ).not.toContain(rules.fields.thisEvent);
    choose(select(page, rules.fields.relation), 'strictly_before');
    choose(select(page, rules.fields.otherEvent), EVENT_ID);
    expect(sentences(page)).toEqual(['Its start came before the end of this event']);
  });
});

describe('a rule with another event on a lifespan (once only kept)', () => {
  // From the other event's side: the start of Uḥud is not later than this person's birth.
  const tied: AuthoredRule = {
    ruleId: '00000000-0000-4000-8000-0000000000aa',
    rule: normalizeProductRule({
      kind: 'at_or_before',
      x: { eventId: UHUD_ID, endpoint: 'start' },
      y: { eventId: LIFESPAN_ID, endpoint: 'start' },
    }),
    citations: [{ sourceId: SOURCE_ID }],
  };
  let latest: readonly LifespanRuleDraft[] = [];

  function Section() {
    const [drafts, setDrafts] = useState<readonly LifespanRuleDraft[]>([
      lifespanDraftOfRule(tied, LIFESPAN_ID),
    ]);
    latest = drafts;
    return (
      <LifespanSection
        entityType="person"
        lifespanEventId={LIFESPAN_ID}
        name="Abu Bakr"
        events={otherEvents}
        catalog={sources}
        rules={drafts}
        isOngoing={false}
        ruleErrors={{}}
        ongoingError={undefined}
        newRuleId={newRuleId}
        onRulesChange={setDrafts}
        onOngoingChange={() => undefined}
      />
    );
  }

  it('is worded from the person’s side, with a way to change it and not only to remove it', () => {
    const page = mount(<Section />);
    expect(sentences(page)).toEqual(['Its birth came at or after the start of Battle of Uḥud']);
    expect(page.textContent).toContain(
      'Means: its birth is not earlier than the start of Battle of Uḥud.',
    );
    expect(page.textContent).toContain('Al-Ṭabarī, Tārīkh');
    button(page, strings.author.entity.rules.edit);
    button(page, /^Remove/);
  });

  it('is changed in the editor, and saved as the rule it becomes', () => {
    const page = mount(<Section />);
    click(button(page, strings.author.entity.rules.edit));
    choose(select(page, rules.fields.relation), 'strictly_before');
    choose(select(page, rules.fields.otherEvent), BADR_ID);
    const [changed] = latest;
    if (changed === undefined) {
      throw new Error('the rule is gone');
    }
    // Its birth still against the start of the other event, now strictly before it.
    expect(ruleOfDraft(changed, LIFESPAN_ID)).toEqual({
      ok: true,
      rule: normalizeProductRule({
        kind: 'strictly_before',
        x: { eventId: LIFESPAN_ID, endpoint: 'start' },
        y: { eventId: BADR_ID, endpoint: 'start' },
      }),
    });
    // The draft still carries the rule's identity and its citation.
    expect(changed.id).toBe(tied.ruleId);
    expect(changed.citations).toEqual([{ sourceId: SOURCE_ID }]);
  });
});
