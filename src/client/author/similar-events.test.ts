import { describe, expect, it } from 'vitest';

import type { EventListItem } from '@/shared/model';

import { findSimilarEvents } from './similar-events';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function event(n: number, title: string, patch: Partial<EventListItem> = {}): EventListItem {
  return {
    id: id(n),
    title,
    titleAr: null,
    kind: 'duration',
    displayClass: 'event',
    readiness: 'draft',
    lifespanOf: null,
    participantIds: [],
    ...patch,
  };
}

const typed = (title: string, patch: { titleAr?: string; participantIds?: string[] } = {}) => ({
  title,
  titleAr: '',
  participantIds: [],
  ...patch,
});

describe('findSimilarEvents', () => {
  const siege = event(1, 'Siege of Medina', { participantIds: [id(90), id(91)] });
  const badr = event(2, 'Battle of Badr');
  const trench = event(3, 'The Battle of the Trench', { readiness: 'ready' });

  it('finds an event whose title shares most of its words, ignoring case and diacritics', () => {
    expect(findSimilarEvents(typed('battle of the TRENCH'), [siege, badr, trench])).toEqual([
      {
        id: id(3),
        title: 'The Battle of the Trench',
        readiness: 'ready',
        sharesParticipants: false,
      },
    ]);
    expect(
      findSimilarEvents(typed('Battle of Badr'), [event(4, 'Battle of Badr', { titleAr: null })]),
    ).toHaveLength(1);
  });

  it('finds nothing for a title with little in common, or for no title at all', () => {
    expect(findSimilarEvents(typed('Conquest of Egypt'), [siege, badr, trench])).toEqual([]);
    expect(findSimilarEvents(typed(''), [siege, badr, trench])).toEqual([]);
  });

  it('matches the Arabic title too, whichever language the new title is in', () => {
    const arabic = event(5, 'Battle of Uhud', { titleAr: 'غزوة أحد' });
    expect(findSimilarEvents(typed('Something else', { titleAr: 'غزوة أحد' }), [arabic])).toEqual([
      { id: id(5), title: 'Battle of Uhud', readiness: 'draft', sharesParticipants: false },
    ]);
  });

  it('counts a shared participant: the same people tip a partly similar title over the line', () => {
    const partly = typed('The siege of Yathrib');
    expect(findSimilarEvents(partly, [siege])).toEqual([]);
    expect(findSimilarEvents({ ...partly, participantIds: [id(91)] }, [siege])).toEqual([
      { id: id(1), title: 'Siege of Medina', readiness: 'draft', sharesParticipants: true },
    ]);
  });

  it('never matches on participants alone', () => {
    expect(
      findSimilarEvents(typed('Conquest of Egypt', { participantIds: [id(90)] }), [siege]),
    ).toEqual([]);
  });

  it('leaves out the event itself and lifespan events, which are not events to enter twice', () => {
    const life = event(6, 'Life of ʿAlī', { lifespanOf: { entityType: 'person', name: 'ʿAlī' } });
    expect(findSimilarEvents({ ...typed('Life of ʿAlī'), id: id(6) }, [life])).toEqual([]);
    expect(findSimilarEvents(typed('Life of ʿAlī'), [life])).toEqual([]);
    expect(findSimilarEvents({ ...typed('Battle of Badr'), id: id(2) }, [badr])).toEqual([]);
  });

  it('lists the most alike first, at most three, and not what is barely alike', () => {
    const found = findSimilarEvents(typed('Great Battle of Badr'), [
      event(21, 'Battle of Badr'),
      event(23, 'Battle of'),
      event(20, 'Great Battle of Badr'),
      event(24, 'Battle'),
      event(22, 'Great Battle of'),
    ]);
    expect(found.map((other) => other.id)).toEqual([id(20), id(21), id(22)]);
  });
});
