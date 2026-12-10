import { describe, expect, it } from 'vitest';

import { id, passage, weavePassages } from '../weave/testing/builders';

import { passagesByEvent } from './passage-counts';

const passages = weavePassages({
  passages: [
    passage(1, '96:1-5', { eventNs: [10] }),
    passage(2, '74:1-7', { eventNs: [10, 11] }),
    passage(3, 'Bukhari 3', { kind: 'hadith', eventNs: [10] }),
    passage(4, 'Bukhari 4', { kind: 'hadith', eventNs: [12, 12] }),
    // Placed in an era, not at an event: no row has it.
    passage(5, '2:1', { eraN: 20 }),
  ],
  events: [],
});

describe('the passages each row counts', () => {
  it('counts the passages placed at each event, once, whatever their kind', () => {
    const counts = passagesByEvent(passages, []);
    expect([...counts.entries()].map(([eventId, { count }]) => [eventId, count])).toEqual([
      [id(10), 3],
      [id(11), 1],
      [id(12), 1],
    ]);
  });

  it('has nothing for an event with no passage, or one that is only in an era', () => {
    const counts = passagesByEvent(passages, ['revelation', 'hadith']);
    expect(counts.has(id(99))).toBe(false);
    expect(counts.has(id(20))).toBe(false);
  });

  it('marks an event that has a passage of a band that is on, and no other', () => {
    const banded = (bands: Parameters<typeof passagesByEvent>[1]) =>
      [...passagesByEvent(passages, bands).entries()].flatMap(([eventId, row]) =>
        row.banded ? [eventId] : [],
      );
    expect(banded([])).toEqual([]);
    expect(banded(['revelation'])).toEqual([id(10), id(11)]);
    expect(banded(['hadith'])).toEqual([id(10), id(12)]);
    expect(banded(['revelation', 'hadith'])).toEqual([id(10), id(11), id(12)]);
  });
});
