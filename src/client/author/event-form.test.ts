import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import {
  eventVersionOfForm,
  formOfEvent,
  hasErrors,
  newEventForm,
  SHOWN_AS,
  validateEventForm,
} from './event-form';
import type { EventForm } from './event-form';
import { newParticipantDraft } from './event-participants';
import { newEventRuleDraft } from './event-rules';
import { EVENT_ID, PERSON_ID, PLACE_ID, savedEvent } from './testing/events';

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
    });
    expect(form.rules).toMatchObject([{ kind: 'order', relation: 'after' }]);
    expect(form.participants).toMatchObject([
      { roleKey: 'commander', headline: 'Led the defence', impliedRulesEnabled: true },
      { roleKey: 'adviser', roleLabel: 'Adviser', impliedRulesEnabled: false },
    ]);
  });
});

describe('eventVersionOfForm', () => {
  const kept = { summary: 'A siege of Medina.', look: 'vellum' };

  it('keeps the summary and look the editor does not edit, and stores the story the form holds', () => {
    const version = eventVersionOfForm(formOfEvent(savedEvent()), EVENT_ID, kept);
    expect(version).toMatchObject({ summary: 'A siege of Medina.', look: 'vellum', body: null });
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
