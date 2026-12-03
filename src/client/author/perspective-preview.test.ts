import { describe, expect, it } from 'vitest';

import { formOfEvent } from './event-form';
import type { EventForm } from './event-form';
import { newParticipantDraft } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import { previewAs } from './perspective-preview';
import { PERSON2_ID, PERSON_ID, eventOptions, savedEvent } from './testing/events';

const account = (text: string): ParticipantDraft['narrative'] => ({
  schemaVersion: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
});

const options = eventOptions();
const world = { people: options.entities, roles: options.roles, summary: 'A siege of Medina.' };

const row = (id: string, patch: Partial<ParticipantDraft>): ParticipantDraft => ({
  ...newParticipantDraft(id, []),
  entityId: PERSON_ID,
  ...patch,
});

const formOf = (participants: ParticipantDraft[]): EventForm => ({
  ...formOfEvent(savedEvent()),
  participants,
});

describe('previewing an event as one of its participants', () => {
  it('leads with that person’s role, headline, and account, and then the others', () => {
    const form = formOf([
      row('prophet', {
        roleKey: 'commander',
        headline: 'Led the defence',
        narrative: account('He dug the trench.'),
        editorialOrder: 0,
      }),
      row('salman', {
        entityId: PERSON2_ID,
        roleKey: 'adviser',
        roleLabel: 'Proposed the trench',
        headline: 'Had the idea',
        narrative: account('He proposed it.'),
        editorialOrder: 1,
      }),
    ]);
    const view = previewAs(form, PERSON2_ID, world);
    expect(view.name).toBe('Salmān al-Fārisī');
    expect(view.parts).toEqual([
      {
        participationId: 'salman',
        roleLabel: 'Proposed the trench',
        headline: 'Had the idea',
        narrative: account('He proposed it.'),
      },
    ]);
    expect(view.others).toEqual([
      {
        participationId: 'prophet',
        entityId: PERSON_ID,
        name: 'The Prophet',
        roleLabel: 'Commander',
        headline: 'Led the defence',
      },
    ]);
  });

  it('is the same event whoever it is read as: the title, summary, and story do not change', () => {
    const form = {
      ...formOf([
        row('a', { roleKey: 'commander' }),
        row('b', { entityId: PERSON2_ID, roleKey: 'participant' }),
      ]),
      body: account('The story.') as EventForm['body'],
    };
    const asFirst = previewAs(form, PERSON_ID, world);
    const asSecond = previewAs(form, PERSON2_ID, world);
    for (const view of [asFirst, asSecond]) {
      expect(view).toMatchObject({
        title: 'The Battle of the Trench',
        titleAr: 'غزوة الخندق',
        summary: 'A siege of Medina.',
        body: form.body,
      });
    }
    expect(asFirst.parts.map((part) => part.participationId)).toEqual(['a']);
    expect(asSecond.parts.map((part) => part.participationId)).toEqual(['b']);
  });

  it('shows every role of someone with two, in the author’s order, and the rest after them', () => {
    const form = formOf([
      row('third', { entityId: PERSON2_ID, roleKey: 'participant', editorialOrder: 1 }),
      row('witness', { roleKey: 'participant', headline: 'Watched', editorialOrder: 3 }),
      row('commander', { roleKey: 'commander', headline: 'Led', editorialOrder: 0 }),
    ]);
    const view = previewAs(form, PERSON_ID, world);
    expect(view.parts.map((part) => [part.roleLabel, part.headline])).toEqual([
      ['Commander', 'Led'],
      ['Participant', 'Watched'],
    ]);
    expect(view.others.map((other) => other.participationId)).toEqual(['third']);
  });

  it('words a role as the public page does: the author’s wording, else the role’s name', () => {
    const form = formOf([
      row('a', { roleKey: 'commander', roleLabel: '  ' }),
      row('b', { entityId: PERSON2_ID, roleKey: 'unknown-role' }),
    ]);
    expect(previewAs(form, PERSON_ID, world).parts[0]?.roleLabel).toBe('Commander');
    expect(previewAs(form, PERSON_ID, world).others[0]?.roleLabel).toBe('unknown-role');
  });

  it('is built from the draft: an edit not yet saved shows, and a row with no one chosen does not', () => {
    const form = formOf([row('a', { headline: ' New headline ' }), row('blank', { entityId: '' })]);
    const view = previewAs(form, PERSON_ID, world);
    expect(view.parts[0]?.headline).toBe('New headline');
    expect(view.others).toEqual([]);
  });

  it('has no part for someone who is not in the event', () => {
    const view = previewAs(formOf([row('a', {})]), PERSON2_ID, world);
    expect(view.parts).toEqual([]);
    expect(view.others).toHaveLength(1);
  });
});
