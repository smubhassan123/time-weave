import { describe, expect, it } from 'vitest';

import { eventEditorPageSchema, eventListItemSchema } from './author-events';
import { uuid } from './testing/ids';

const item = {
  id: uuid(1),
  title: 'Battle of Badr',
  titleAr: null,
  kind: 'duration',
  displayClass: 'event',
  readiness: 'draft',
  lifespanOf: null,
  participantIds: [uuid(2)],
};

describe('the event pages’ shapes', () => {
  it('accepts an event with its lifespan owner, and refuses an unknown field', () => {
    expect(eventListItemSchema.safeParse(item).success).toBe(true);
    expect(
      eventListItemSchema.safeParse({
        ...item,
        lifespanOf: { entityType: 'person', name: 'ʿAlī' },
      }).success,
    ).toBe(true);
    expect(eventListItemSchema.safeParse({ ...item, extra: 1 }).success).toBe(false);
  });

  it('accepts a new event’s page: no data, and the pickers', () => {
    expect(
      eventEditorPageSchema.safeParse({
        data: null,
        options: {
          roles: [
            {
              key: 'commander',
              label: 'Commander',
              timingProperty: 'exists_during',
              archived: false,
            },
          ],
          places: [{ id: uuid(3), name: 'Medina' }],
          entities: [
            {
              id: uuid(4),
              entityType: 'person',
              readiness: 'ready',
              displayName: 'ʿAlī',
              aliases: [],
              names: { version: 1, english: 'ʿAlī' },
              summary: null,
              honorificKey: null,
              imageryPolicy: 'default',
            },
          ],
          events: [item],
          sources: [{ id: uuid(5), title: 'Sira' }],
          catalog: { passages: [], collections: [] },
        },
      }).success,
    ).toBe(true);
  });

  it('refuses a role whose timing property is not one of the five', () => {
    expect(
      eventEditorPageSchema.safeParse({
        data: null,
        options: {
          roles: [{ key: 'x', label: 'X', timingProperty: 'sometimes', archived: false }],
          places: [],
          entities: [],
          events: [],
        },
      }).success,
    ).toBe(false);
  });
});
