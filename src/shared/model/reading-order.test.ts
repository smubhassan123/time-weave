import { describe, expect, it } from 'vitest';

import { readMarkOf } from './reader-cookie';
import {
  groupByChapter,
  openingPlace,
  readCount,
  readingOrder,
  readingPlace,
  readStateOf,
} from './reading-order';

const eventId = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const step = (n: number, chapterId: string | null = null) => ({ id: eventId(n), chapterId });
const ids = (steps: readonly { id: string }[]) => steps.map((s) => s.id);

/** The same four events in time order and in the author's telling, which goes against time. */
const timeOrder = readingOrder({ items: [step(1), step(2), step(3)], unplaced: [step(4)] });
const tellingOrder = readingOrder({ items: [step(3), step(1), step(4), step(2)], unplaced: [] });

describe('the reading order', () => {
  it('lists the placed events, then the undated ones', () => {
    expect(ids(timeOrder)).toEqual([1, 2, 3, 4].map(eventId));
    expect(readingOrder({ items: [], unplaced: [] })).toEqual([]);
  });
});

describe('next and previous', () => {
  it('follow time order, with the undated events last', () => {
    expect(readingPlace(timeOrder, eventId(1))).toMatchObject({
      position: 1,
      total: 4,
      previous: null,
      next: step(2),
    });
    expect(readingPlace(timeOrder, eventId(3))).toMatchObject({
      position: 3,
      previous: step(2),
      next: step(4),
    });
    expect(readingPlace(timeOrder, eventId(4))).toMatchObject({ position: 4, next: null });
  });

  it('follow the author’s telling, which can go against time', () => {
    expect(readingPlace(tellingOrder, eventId(3))).toMatchObject({
      position: 1,
      previous: null,
      next: step(1),
    });
    expect(readingPlace(tellingOrder, eventId(1))).toMatchObject({
      position: 2,
      previous: step(3),
      next: step(4),
    });
    expect(readingPlace(tellingOrder, eventId(2))).toMatchObject({ position: 4, next: null });
  });

  it('has no place for an event the order does not have', () => {
    expect(readingPlace(timeOrder, eventId(9))).toBeNull();
    expect(readingPlace([], eventId(1))).toBeNull();
  });
});

describe('where reading opens', () => {
  it('is at the event asked for, in the order the reader is in', () => {
    expect(openingPlace(tellingOrder, eventId(1))).toMatchObject({ current: step(1), position: 2 });
  });

  it('is at the start when the order has no such event, or none is asked for', () => {
    expect(openingPlace(timeOrder, eventId(9))?.current).toEqual(step(1));
    expect(openingPlace(tellingOrder, undefined)?.current).toEqual(step(3));
  });

  it('is nowhere for a life with no events', () => {
    expect(openingPlace([], eventId(1))).toBeNull();
  });
});

describe('the chapters of the contents', () => {
  const [a, b] = ['a', 'b'];

  it('group consecutive events under the chapter they are entailed to lie in', () => {
    const runs = groupByChapter([step(1, a), step(2, a), step(3, null), step(4, b)]);
    expect(runs.map((run) => [run.chapterId, ids(run.steps)])).toEqual([
      ['a', [eventId(1), eventId(2)]],
      [null, [eventId(3)]],
      ['b', [eventId(4)]],
    ]);
  });

  it('start a new group when a chapter comes back, so reading order is kept', () => {
    const runs = groupByChapter([step(1, a), step(2, b), step(3, a)]);
    expect(runs.map((run) => run.chapterId)).toEqual(['a', 'b', 'a']);
    expect(groupByChapter([])).toEqual([]);
  });
});

describe('read marks', () => {
  const marks = (...events: number[]) => new Set(events.map((n) => readMarkOf(eventId(n))));

  it('say which event is being read, which were read, and which are not', () => {
    const read = marks(1, 3);
    expect(readStateOf(eventId(2), eventId(2), read)).toBe('current');
    expect(readStateOf(eventId(1), eventId(2), read)).toBe('read');
    expect(readStateOf(eventId(4), eventId(2), read)).toBe('unread');
  });

  it('change once an event is marked read, and count the one being read', () => {
    const before = marks(1);
    expect(readCount(timeOrder, eventId(2), before)).toBe(2);
    // Turning the page marks the event just left; the count follows the cookie.
    const after = marks(1, 2);
    expect(readStateOf(eventId(2), eventId(3), before)).toBe('unread');
    expect(readStateOf(eventId(2), eventId(3), after)).toBe('read');
    expect(readCount(timeOrder, eventId(3), after)).toBe(3);
  });

  it('count nothing for a reader with no marks and no current event in the list', () => {
    expect(readCount(timeOrder, eventId(9), marks())).toBe(0);
  });
});
