import { describe, expect, it } from 'vitest';

import { participationVersionSchema } from '@/shared/model';

import {
  DEFAULT_ROLE_KEY,
  newParticipantDraft,
  participantDraftOf,
  participationVersionOf,
} from './event-participants';
import { EVENT_ID, PERSON_ID, SOURCE_ID, savedEvent } from './testing/events';

const [first, second] = savedEvent().participations;
if (first === undefined || second === undefined) {
  throw new Error('expected two participations');
}

describe('a participant row', () => {
  it('shows a saved participation, and writes back exactly what it was', () => {
    const draft = participantDraftOf(first);
    expect(draft).toMatchObject({
      id: first.participationId,
      entityId: PERSON_ID,
      roleKey: 'commander',
      headline: 'Led the defence',
      impliedRulesEnabled: true,
      sourceIds: [SOURCE_ID],
    });
    expect(participationVersionOf(draft, EVENT_ID)).toEqual(first.version);
  });

  it('keeps the account and the order of the part, which this editor does not edit', () => {
    const narrative = {
      schemaVersion: 1 as const,
      doc: { type: 'doc' as const, content: [{ type: 'paragraph' as const }] },
    };
    const draft = participantDraftOf({
      ...second,
      version: { ...second.version, narrative, editorialOrder: 7 },
    });
    const version = participationVersionOf({ ...draft, headline: 'New headline' }, EVENT_ID);
    expect(version).toMatchObject({ narrative, editorialOrder: 7, headline: 'New headline' });
    expect(participationVersionSchema.safeParse(version).success).toBe(true);
  });

  it('saves a blank headline and a blank wording for the role as none', () => {
    const draft = { ...participantDraftOf(first), headline: '  ', roleLabel: ' ' };
    expect(participationVersionOf(draft, EVENT_ID)).toMatchObject({
      headline: null,
      roleLabel: null,
    });
  });

  it('starts a new row with nobody chosen, the plain role, the role’s rule on, and the next place', () => {
    const row = newParticipantDraft('x', [participantDraftOf(first), participantDraftOf(second)]);
    expect(row).toMatchObject({
      entityId: '',
      roleKey: DEFAULT_ROLE_KEY,
      impliedRulesEnabled: true,
      narrative: null,
      sourceIds: [],
      editorialOrder: 2,
    });
    expect(newParticipantDraft('x', []).editorialOrder).toBe(0);
  });
});
