import { describe, expect, it } from 'vitest';

import { id } from '../weave/testing/builders';

import { knownPeopleOf } from './known-people';

const [A, B, C] = [1, 2, 3].map(id) as [string, string, string];
const [BADR, UHUD] = [112, 113].map(id) as [string, string];

const life = (lifeId: string, name: string) => ({
  id: lifeId,
  name,
  arabic: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
});
const part = (entityId: string, eventId: string, roleLabel: string, headline: string | null) => ({
  entityId,
  eventId,
  role: roleLabel.toLowerCase(),
  roleLabel,
  headline,
});

describe('the people the weave knows of an event', () => {
  const lives = [life(A, 'Muhammad'), life(B, 'Abū Bakr'), life(C, 'ʿUmar')];
  const comparison = {
    participations: [
      part(A, BADR, 'Commander', 'Led the army'),
      part(B, BADR, 'Companion', null),
      part(A, UHUD, 'Commander', null),
      part(C, BADR, 'Fighter', null),
    ],
  };

  it('is the lives of the event with their parts, as the route lists participants', () => {
    expect(knownPeopleOf([A, B], BADR, lives, comparison)).toEqual({
      items: [part(A, BADR, 'Commander', 'Led the army'), part(B, BADR, 'Companion', null)],
      entities: [
        {
          id: A,
          type: 'person',
          name: 'Muhammad',
          arabic: null,
          honorificKey: null,
          avatarKey: null,
        },
        {
          id: B,
          type: 'person',
          name: 'Abū Bakr',
          arabic: null,
          honorificKey: null,
          avatarKey: null,
        },
      ],
      total: 2,
      nextCursor: null,
    });
  });

  it('is empty for an event with no lives of the weave', () => {
    expect(knownPeopleOf([], BADR, lives, comparison)).toEqual({
      items: [],
      entities: [],
      total: 0,
      nextCursor: null,
    });
  });
});
