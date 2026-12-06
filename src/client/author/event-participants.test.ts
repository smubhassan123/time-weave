import { describe, expect, it } from 'vitest';

import { participationVersionSchema } from '@/shared/model';

import {
  DEFAULT_ROLE_KEY,
  moveParticipant,
  newParticipantDraft,
  participantDraftOf,
  participantWithoutRole,
  participationVersionOf,
  roleChoices,
  withNarrativeDrafts,
} from './event-participants';
import { EVENT_ID, PERSON_ID, SOURCE_ID, eventOptions, savedEvent } from './testing/events';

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
      citations: [{ sourceId: SOURCE_ID }],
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
      citations: [],
      editorialOrder: 2,
    });
    expect(newParticipantDraft('x', []).editorialOrder).toBe(0);
  });
});

describe('moving a participant', () => {
  const row = (id: string, editorialOrder: number) => ({
    ...newParticipantDraft(id, []),
    entityId: PERSON_ID,
    editorialOrder,
  });
  const orders = (rows: readonly { id: string; editorialOrder: number }[]) =>
    rows.map((r) => [r.id, r.editorialOrder]);

  it('trades places and numbers with its neighbour, and touches no other row', () => {
    const rows = [row('a', 0), row('b', 1), row('c', 5)];
    expect(orders(moveParticipant(rows, 'c', 'up'))).toEqual([
      ['a', 0],
      ['c', 1],
      ['b', 5],
    ]);
    expect(orders(moveParticipant(rows, 'a', 'down'))).toEqual([
      ['b', 0],
      ['a', 1],
      ['c', 5],
    ]);
  });

  it('leaves the rows as they are at either end', () => {
    const rows = [row('a', 0), row('b', 1)];
    expect(moveParticipant(rows, 'a', 'up')).toBe(rows);
    expect(moveParticipant(rows, 'b', 'down')).toBe(rows);
    expect(moveParticipant(rows, 'missing', 'up')).toBe(rows);
  });

  it('gives every row its position when the numbers tie, so the order shown is the order kept', () => {
    const rows = [row('a', 0), row('b', 0), row('c', 0)];
    expect(orders(moveParticipant(rows, 'c', 'up'))).toEqual([
      ['a', 0],
      ['c', 1],
      ['b', 2],
    ]);
  });
});

describe('the account a part was last left with', () => {
  const draft = {
    schemaVersion: 1 as const,
    doc: {
      type: 'doc' as const,
      content: [
        { type: 'paragraph' as const, content: [{ type: 'text' as const, text: 'Draft' }] },
      ],
    },
  };

  it('replaces the saved account of the part it belongs to, and no other', () => {
    const parts = savedEvent().participations.map((part, index) =>
      index === 0 ? { ...part, narrativeDraft: { ...draft, baseRevision: 1 } } : part,
    );
    const rows = withNarrativeDrafts(parts.map(participantDraftOf), parts);
    expect(rows.map((row) => row.narrative)).toEqual([draft, null]);
  });
});

describe('the roles a row offers', () => {
  const { roles } = eventOptions();
  const central = {
    key: 'central-figure',
    label: 'Central figure',
    timingProperty: 'exists_during' as const,
    archived: false,
  };

  it('offers central figure first, then the others as listed, and hides an archived role', () => {
    expect(roleChoices([...roles, central], 'participant').map((role) => role.value)).toEqual([
      'central-figure',
      'commander',
      'participant',
      'died',
    ]);
  });

  it('offers an archived role to the row that has it', () => {
    expect(roleChoices(roles, 'adviser').map((role) => role.value)).toContain('adviser');
  });

  it('starts a row with no role on "Choose a role…", which is not a role', () => {
    const [first, second] = roleChoices([...roles, central], '');
    expect(first).toEqual({ value: '', label: 'Choose a role…' });
    expect(second?.value).toBe('central-figure');
    expect(roleChoices(roles, 'commander').map((role) => role.value)).not.toContain('');
  });

  it('has a first row for a person with no role yet', () => {
    expect(participantWithoutRole('p1', PERSON_ID)).toMatchObject({
      id: 'p1',
      entityId: PERSON_ID,
      roleKey: '',
      headline: '',
    });
  });
});
