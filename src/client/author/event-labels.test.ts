import { describe, expect, it } from 'vitest';

import { eventLabels } from './event-labels';
import { ALI_LIFE_ID, UHUD_ID, otherEvents } from './testing/events';

const labels = eventLabels(otherEvents);

describe('eventLabels', () => {
  it('names an event by its title, and a lifespan by its entity’s current name', () => {
    expect(labels.title(UHUD_ID)).toBe('Battle of Uḥud');
    expect(labels.title(ALI_LIFE_ID)).toBe('Life of ʿAlī');
    expect(labels.lifespanOf(ALI_LIFE_ID)).toEqual({ entityType: 'person', name: 'ʿAlī' });
    expect(labels.lifespanOf(UHUD_ID)).toBeNull();
  });

  it('names the endpoints of an event as its start and end, and of a lifespan by the entity type', () => {
    expect(labels.point(UHUD_ID, 'start')).toBe('the start of Battle of Uḥud');
    expect(labels.point(UHUD_ID, 'end')).toBe('the end of Battle of Uḥud');
    expect(labels.point(ALI_LIFE_ID, 'start')).toBe('the birth of ʿAlī');
    expect(labels.point(ALI_LIFE_ID, 'end')).toBe('the death of ʿAlī');
    const polity = eventLabels(
      otherEvents.map((event) =>
        event.id === ALI_LIFE_ID
          ? { ...event, lifespanOf: { entityType: 'polity' as const, name: 'The caliphate' } }
          : event,
      ),
    );
    expect(polity.point(ALI_LIFE_ID, 'start')).toBe('the founding of The caliphate');
  });
});
