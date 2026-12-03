import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { EventEditor } from './event-editor';
import { eventLabels } from './event-labels';
import { EventRuleCard } from './event-rule-card';
import { newEventRuleDraft } from './event-rules';
import { SimilarEventsCard } from './similar-events-card';
import { EVENT_ID, UHUD_ID, eventOptions, otherEvents, savedEvent } from './testing/events';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/events',
}));

const text = strings.author.event;
const rules = text.rules;

function render(props: Parameters<typeof EventEditor>[0]): string {
  return renderToStaticMarkup(
    <AuthorCheckProvider>
      <EventEditor {...props} />
    </AuthorCheckProvider>,
  );
}

describe('the event editor for a new event', () => {
  const html = render({ data: null, options: eventOptions() });

  it('has the four sections of W6t, and a draft that is not saved', () => {
    expect(html).toContain(text.editor.sections.what);
    expect(html).toContain(text.editor.sections.when);
    expect(html).toContain(text.editor.sections.who);
    expect(html).toContain(text.editor.sections.story);
    expect(html).toContain(text.editor.newTitle);
    expect(html).toContain(text.editor.notSaved);
    expect(html).toContain(text.editor.readiness.newNote);
    expect(html).not.toContain(text.editor.readiness.markReady);
  });

  it('asks for the title and the Arabic title, right to left', () => {
    expect(html).toContain(text.editor.what.title);
    expect(html).toMatch(/<input[^>]*dir="rtl"[^>]*lang="ar"/);
  });

  it('offers a moment and a lasting event, and shows a moment as an event only', () => {
    expect(html).toContain(text.editor.what.kinds.momentary);
    expect(html).toContain(text.editor.what.kinds.duration);
    // Kind is a two-button group, with the chosen one pressed.
    expect(html).toMatch(/role="group"[^>]*>.*?aria-pressed="true"[^>]*>A moment/s);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Lasted a while/);
    expect(html).toContain(text.editor.what.showAsMoment);
    expect(html).toMatch(/<select[^>]*disabled=""[^>]*>/);
  });

  it('starts with no rules and no people, and says a missing date stays missing', () => {
    expect(html).toContain(text.editor.when.empty);
    expect(html).toContain(text.editor.when.add);
    expect(html).toContain(text.editor.who.empty);
    expect(html).toContain(text.editor.who.add);
    expect(html).toContain(text.editor.who.note);
  });

  it('offers the places that exist, and no place', () => {
    expect(html).toContain('Medina');
    expect(html).toContain(text.editor.what.placeNone);
  });
});

describe('the event editor for a saved event', () => {
  const html = render({ data: savedEvent(), options: eventOptions() });

  it('shows the title, both languages, its state, and that it is saved', () => {
    expect(html).toContain('>The Battle of the Trench</h1>');
    expect(html).toMatch(/<bdi lang="ar"|value="غزوة الخندق"/);
    expect(html).toContain(text.editor.saved);
    expect(html).toContain(text.editor.readiness.markReady);
  });

  it('shows each rule as a sentence with what it means, and a way to change or remove it', () => {
    expect(html).toContain('It came after Battle of Uḥud');
    expect(html).toContain('Means: it began after Battle of Uḥud had ended.');
    expect(html).toContain(strings.author.entity.rules.edit);
    expect(html).toContain(strings.author.entity.rules.remove);
  });

  it('shows each participant with the role, the headline, and the implied rule of the role', () => {
    expect(html).toContain('Led the defence');
    expect(html).toContain(text.editor.who.impliedRules.exists_during);
    expect(html).toContain('The Prophet');
    expect(html).toContain('Salmān al-Fārisī');
  });

  it('does not warn about similar events, which only a new event is checked for', () => {
    expect(html).not.toContain(text.editor.similar.heading);
  });
});

describe('the "N years after" control', () => {
  const labels = eventLabels(otherEvents);
  const card = (draft = newEventRuleDraft('years', EVENT_ID)) =>
    renderToStaticMarkup(
      <EventRuleCard
        draft={draft}
        ctx={{ eventId: EVENT_ID, kind: 'duration' }}
        events={otherEvents}
        labels={labels}
        error={undefined}
        startsEditing
        onChange={() => undefined}
        onRemove={() => undefined}
      />,
    );

  it('makes the author choose "N full years after" or "in the Nth year after", and a calendar', () => {
    const html = card();
    expect(html).toContain(rules.fields.forms.age);
    expect(html).toContain(rules.fields.forms.era);
    expect(html).toContain(rules.fields.chooseForm);
    expect(html).toContain(rules.fields.chooseCalendar);
    // Neither is chosen for them, and the card says what is missing.
    expect(html).not.toMatch(/<option value="age" selected/);
    expect(html).toContain(rules.errors.chooseEvent);
    expect(html).toContain(rules.incomplete);
  });

  it('says the form is missing once the event is chosen, and then the calendar', () => {
    const draft = { ...newEventRuleDraft('years', EVENT_ID) };
    if (draft.kind !== 'years') {
      throw new Error('expected a years draft');
    }
    expect(card({ ...draft, otherId: UHUD_ID, years: '3' })).toContain(rules.errors.chooseForm);
    expect(card({ ...draft, otherId: UHUD_ID, years: '3', form: 'era' })).toContain(
      rules.errors.chooseCalendar,
    );
  });
});

describe('"Is this already here?"', () => {
  it('shows each similar event with a way to open it and a way to say it is different', () => {
    const html = renderToStaticMarkup(
      <SimilarEventsCard
        similar={[
          { id: UHUD_ID, title: 'Siege of Medina', readiness: 'draft', sharesParticipants: true },
        ]}
        onDismiss={() => undefined}
      />,
    );
    expect(html).toContain(text.editor.similar.heading);
    expect(html).toContain(
      '“Siege of Medina” is a draft event with a similar title and the same participants.',
    );
    expect(html).toContain(`href="/author/events/${UHUD_ID}"`);
    expect(html).toContain(text.editor.similar.open);
    expect(html).toContain(text.editor.similar.different);
  });

  it('shows nothing when nothing is similar', () => {
    expect(
      renderToStaticMarkup(<SimilarEventsCard similar={[]} onDismiss={() => undefined} />),
    ).toBe('');
  });
});
