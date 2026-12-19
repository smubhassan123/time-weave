import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { EventEditor } from './event-editor';
import { eventLabels } from './event-labels';
import { EventRuleCard } from './event-rule-card';
import { newEventRuleDraft } from './event-rules';
import { SimilarEventsCard } from './similar-events-card';
import {
  EVENT_ID,
  PERSON2_ID,
  PERSON_ID,
  UHUD_ID,
  eventOptions,
  otherEvents,
  savedEvent,
} from './testing/events';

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
    expect(html).not.toContain(strings.author.readiness.markReady);
  });

  it('has the look of its page, plain vellum to start, and a way to cite sources for the event', () => {
    expect(html).toContain(text.editor.sections.look);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Plain vellum/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Night, star pattern/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Earth and dust/);
    expect(html).toContain(text.editor.look.note);
    expect(html).toContain(text.editor.sections.sources);
    expect(html).toContain(text.editor.sources.event);
  });

  it('starts with the person it was opened for as a participant, when they exist', () => {
    const started = render({ data: null, options: eventOptions(), withEntityId: PERSON_ID });
    expect(started).toContain('Move The Prophet up');
    expect(started).not.toContain(text.editor.who.empty);
    const unknown = render({
      data: null,
      options: eventOptions(),
      withEntityId: '00000000-0000-4000-8000-00000000ffff',
    });
    expect(unknown).toContain(text.editor.who.empty);
  });

  it('offers a drop zone and a Choose file button for a markdown file, on a new event only', () => {
    expect(html).toContain(text.editor.importFile.drop);
    expect(html).toContain(text.editor.importFile.choose);
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="\.md,text\/markdown"/);
    expect(render({ data: savedEvent(), options: eventOptions() })).not.toContain(
      text.editor.importFile.drop,
    );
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

  it('words the classes as periods of history and chapters of one life, with a line of help', () => {
    expect(html).toContain('A period of history, across all lives');
    expect(html).toContain('A chapter of one life');
    expect(html).toContain(text.editor.what.showAsHelp);
  });

  it('shows the title, both languages, its state, and that it is saved', () => {
    expect(html).toContain('>The Battle of the Trench</h1>');
    expect(html).toMatch(/<bdi lang="ar"|value="غزوة الخندق"/);
    expect(html).toContain(text.editor.saved);
    expect(html).toContain(strings.author.readiness.markReady);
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

  it('shows each participant closed on what it holds, with the order and the part to open', () => {
    expect(html).toContain('Add account ▾');
    expect(html).toContain(`aria-label="Move The Prophet down"`);
    expect(html).toContain(text.editor.who.orderNote);
    // The account is written only once the row is opened.
    expect(html).not.toContain(text.editor.who.account.sources);
  });

  it('shows the sources the event cites, and the ones each rule cites', () => {
    expect(html).toContain('Cited: Al-Ṭabarī, Tārīkh');
    expect(html).toContain('Al-Ṭabarī, Tārīkh');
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
        catalog={{ sources: eventOptions().sources, add: () => undefined }}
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

describe('the preview link of the event editor', () => {
  it('weaves the lives of the saved event with the event open, in the preview tab', () => {
    const html = render({ data: savedEvent(), options: eventOptions() });
    expect(html).toContain(
      `href="/author/preview/weave?entities=${PERSON_ID},${PERSON2_ID}&amp;mode=lanes&amp;open=${EVENT_ID}"`,
    );
    expect(html).toMatch(/target="tw-preview"[^>]*>Preview<\/a>/);
  });

  it('is not there for an event that is not saved, which the preview does not have', () => {
    expect(render({ data: null, options: eventOptions() })).not.toContain('tw-preview');
  });
});
