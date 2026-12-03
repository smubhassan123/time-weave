import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import {
  eventVersionOfForm,
  formOfEvent,
  hasErrors,
  lookOptions,
  newEventForm,
  newEventFormWith,
  SHOWN_AS,
  validateEventForm,
  withDrafts,
} from './event-form';
import type { EventForm } from './event-form';
import { newParticipantDraft } from './event-participants';
import { newEventRuleDraft } from './event-rules';
import {
  EVENT_ID,
  PARTICIPATION2_ID,
  PARTICIPATION_ID,
  PERSON_ID,
  PLACE_ID,
  SOURCE_ID,
  eventOptions,
  savedEvent,
} from './testing/events';

const what = strings.author.event.editor.what.errors;
const who = strings.author.event.editor.who.errors;

const filled = (patch: Partial<EventForm> = {}): EventForm => ({
  ...newEventForm(),
  title: 'The Battle of the Trench',
  ...patch,
});

describe('formOfEvent', () => {
  it('shows the saved event, its rules from its own side, and its participants', () => {
    const form = formOfEvent(savedEvent());
    expect(form).toMatchObject({
      title: 'The Battle of the Trench',
      titleAr: 'غزوة الخندق',
      kind: 'duration',
      displayClass: 'period',
      placeId: PLACE_ID,
      readiness: 'draft',
      look: 'vellum',
      sourceIds: [SOURCE_ID],
    });
    expect(form.rules).toMatchObject([{ kind: 'order', relation: 'after' }]);
    expect(form.participants).toMatchObject([
      { roleKey: 'commander', headline: 'Led the defence', impliedRulesEnabled: true },
      { roleKey: 'adviser', roleLabel: 'Adviser', impliedRulesEnabled: false },
    ]);
  });
});

describe('eventVersionOfForm', () => {
  const kept = { summary: 'A siege of Medina.' };

  it('keeps the summary the editor does not edit, and stores the story and look the form holds', () => {
    const version = eventVersionOfForm(formOfEvent(savedEvent()), EVENT_ID, kept);
    expect(version).toMatchObject({ summary: 'A siege of Medina.', look: 'vellum', body: null });
    expect(eventVersionOfForm(filled({ look: 'night_stars' }), EVENT_ID, kept).look).toBe(
      'night_stars',
    );
  });

  it('shows a moment as an event, whatever “show it as” held', () => {
    const version = eventVersionOfForm(
      filled({ kind: 'momentary', displayClass: 'period' }),
      EVENT_ID,
      kept,
    );
    expect(version.displayClass).toBe('event');
  });

  it('trims the title, and has no Arabic title or place when none is given', () => {
    expect(eventVersionOfForm(filled({ title: '  Badr  ' }), EVENT_ID, kept)).toMatchObject({
      title: 'Badr',
      titleAr: null,
      placeId: null,
    });
  });

  it('offers every way to show an event but a lifespan', () => {
    expect(SHOWN_AS).toEqual(['event', 'period', 'phase', 'tenure', 'residence']);
  });
});

describe('validateEventForm', () => {
  it('asks for a title, and for the Arabic title to be in Arabic script', () => {
    expect(validateEventForm(filled({ title: ' ' }), EVENT_ID).title).toBe(what.title);
    expect(validateEventForm(filled({ titleAr: 'Khandaq' }), EVENT_ID).titleAr).toBe(what.titleAr);
    expect(hasErrors(validateEventForm(filled({ titleAr: 'الخندق' }), EVENT_ID))).toBe(false);
  });

  it('says what is wrong with each rule that is not finished, by its id', () => {
    const draft = newEventRuleDraft('order', 'r1');
    const errors = validateEventForm(filled({ rules: [draft] }), EVENT_ID);
    expect(errors.rules).toEqual({ r1: strings.author.event.rules.errors.chooseEvent });
  });

  it('checks each participant: who, the role, the headline, and no role twice', () => {
    const row = { ...newParticipantDraft('p1', []), entityId: PERSON_ID };
    const errors = (participants: EventForm['participants']) =>
      validateEventForm(filled({ participants }), EVENT_ID).participants;
    expect(errors([newParticipantDraft('p1', [])])).toEqual({ p1: who.entity });
    expect(errors([{ ...row, roleKey: '' }])).toEqual({ p1: who.role });
    expect(errors([{ ...row, headline: 'x'.repeat(201) }])).toEqual({ p1: who.headline });
    expect(errors([{ ...row, headline: 'ص'.repeat(200) }])).toEqual({});
    expect(errors([row, { ...row, id: 'p2' }])).toEqual({ p2: who.duplicate });
    expect(errors([row, { ...row, id: 'p2', roleKey: 'commander' }])).toEqual({});
  });
});

describe('a new event', () => {
  it('has the default look and cites nothing', () => {
    expect(newEventForm()).toMatchObject({ look: 'default', sourceIds: [] });
  });
});

describe('withDrafts', () => {
  const doc = (text: string) => ({
    schemaVersion: 1 as const,
    doc: {
      type: 'doc' as const,
      content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
    },
  });

  it('shows the story and the account of each part as the author last left them', () => {
    const data = savedEvent({
      bodyDraft: { ...doc('Story draft'), baseRevision: 1 },
    });
    const [first, second] = data.participations;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participations');
    }
    const withDraft = {
      ...data,
      participations: [
        { ...first, narrativeDraft: { ...doc('Account draft'), baseRevision: 1 } },
        second,
      ],
    };
    const form = withDrafts(formOfEvent(withDraft), withDraft);
    expect(form.body).toEqual(doc('Story draft'));
    expect(form.participants.map((row) => [row.id, row.narrative])).toEqual([
      [PARTICIPATION_ID, doc('Account draft')],
      [PARTICIPATION2_ID, null],
    ]);
  });

  it('is the saved form when nothing was kept', () => {
    const data = savedEvent();
    expect(withDrafts(formOfEvent(data), data)).toEqual(formOfEvent(data));
  });
});

describe('lookOptions', () => {
  it('offers the conventions looks by name', () => {
    expect(lookOptions('default')).toEqual([
      { value: 'default', label: 'Plain vellum' },
      { value: 'night_stars', label: 'Night, star pattern' },
      { value: 'earth_dust', label: 'Earth and dust' },
    ]);
  });

  it('shows a stored look the conventions do not name, so saving never changes it unasked', () => {
    expect(lookOptions('vellum').at(-1)).toEqual({ value: 'vellum', label: 'vellum' });
  });
});

describe('a new event started from the weave', () => {
  const options = eventOptions();

  it('starts with that entity as a participant, in the role a new row gets', () => {
    const form = newEventFormWith(PERSON_ID, options.entities, 'p1');
    expect(form.participants).toEqual([{ ...newParticipantDraft('p1', []), entityId: PERSON_ID }]);
    expect(form.participants[0]?.roleKey).toBe('participant');
    expect({ ...form, participants: [] }).toEqual(newEventForm());
  });

  it('ignores an entity that is not one the author can choose, and no entity', () => {
    expect(
      newEventFormWith('00000000-0000-4000-8000-00000000ffff', options.entities, 'p1'),
    ).toEqual(newEventForm());
    expect(newEventFormWith(null, options.entities, 'p1')).toEqual(newEventForm());
  });
});
