import { describe, expect, it } from 'vitest';

import { readMarkOf } from './reader-cookie';
import {
  chapterGroups,
  firstEvents,
  foldRun,
  groupByChapter,
  lifeTimeline,
  openingPlace,
  readCount,
  readingOrder,
  readingPlace,
  readStateOf,
  runsByChapter,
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

  it('group the events of time order once under each chapter, each group where its first event is read', () => {
    const groups = groupByChapter(
      [step(1, null), step(2, a), step(3, null), step(4, b), step(5, a), step(6, null)],
      [a, b],
    );
    expect(groups.map((group) => [group.chapterId, ids(group.steps)])).toEqual([
      [null, [eventId(1), eventId(3), eventId(6)]],
      ['a', [eventId(2), eventId(5)]],
      ['b', [eventId(4)]],
    ]);
  });

  it('leave out a chapter with no events, and the group of the rest when there are none', () => {
    expect(groupByChapter([step(1, b)], [a, b]).map((group) => group.chapterId)).toEqual(['b']);
    expect(groupByChapter([step(1), step(2)], [a])).toEqual([
      { chapterId: null, steps: [step(1), step(2)] },
    ]);
    expect(groupByChapter([], [a])).toEqual([]);
  });

  it('put an event of a chapter the life does not list with the rest', () => {
    expect(groupByChapter([step(1, 'gone')], [a]).map((group) => group.chapterId)).toEqual([null]);
  });

  it('keep the author’s sequence in a telling, starting a new group when the chapter changes', () => {
    const runs = runsByChapter([step(1, a), step(2, a), step(3, null), step(4, b), step(5, a)]);
    expect(runs.map((run) => [run.chapterId, ids(run.steps)])).toEqual([
      ['a', [eventId(1), eventId(2)]],
      [null, [eventId(3)]],
      ['b', [eventId(4)]],
      ['a', [eventId(5)]],
    ]);
    expect(runsByChapter([])).toEqual([]);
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

describe('the contents folds', () => {
  const marks = (...events: number[]) => new Set(events.map((n) => readMarkOf(eventId(n))));
  const run = (count: number) => Array.from({ length: count }, (_, n) => step(n + 1, 'a'));
  const shape = (entries: ReturnType<typeof foldRun<ReturnType<typeof step>>>) =>
    entries.map((entry) =>
      entry.kind === 'row' ? entry.step.id : `${entry.folds}:${String(entry.steps.length)}`,
    );

  it('fold read events past the first three into one "more read" line', () => {
    const entries = foldRun(run(8), eventId(8), marks(1, 2, 3, 4, 5, 6, 7));
    expect(shape(entries)).toEqual([eventId(1), eventId(2), eventId(3), 'read:4', eventId(8)]);
  });

  it('fold the rest of a long chapter past five events, keeping the one being read', () => {
    expect(shape(foldRun(run(30), eventId(1), marks()))).toEqual([
      ...[1, 2, 3, 4, 5].map(eventId),
      'more:25',
    ]);
    // Reading event 20: the first five, a fold, the event being read, then a fold.
    expect(shape(foldRun(run(30), eventId(20), marks()))).toEqual([
      ...[1, 2, 3, 4, 5].map(eventId),
      'more:14',
      eventId(20),
      'more:10',
    ]);
  });

  it('count what is folded, and leave one event alone rather than fold it', () => {
    // Four read events show three and fold one: nothing is folded for a single event.
    expect(shape(foldRun(run(5), eventId(5), marks(1, 2, 3, 4)))).toEqual(
      [1, 2, 3, 4, 5].map(eventId),
    );
    expect(shape(foldRun(run(6), eventId(1), marks()))).toEqual([1, 2, 3, 4, 5, 6].map(eventId));
    expect(shape(foldRun(run(7), eventId(1), marks()))).toEqual([
      ...[1, 2, 3, 4, 5].map(eventId),
      'more:2',
    ]);
  });

  it('keep every event in its order, so the folds and rows hold each event once', () => {
    const entries = foldRun(run(40), eventId(25), marks(1, 2, 3, 4, 5, 6, 7, 8, 9, 10));
    const held = entries.flatMap((entry) => (entry.kind === 'row' ? [entry.step] : entry.steps));
    expect(ids(held)).toEqual(ids(run(40)));
    expect(entries.every((entry) => entry.kind === 'row' || entry.key === entry.steps[0]?.id)).toBe(
      true,
    );
  });
});

describe('the first events of a period in reader v2’s card', () => {
  const run = (count: number) => Array.from({ length: count }, (_, n) => step(n + 1, 'a'));
  const seen = (count: number, current: number) => {
    const { shown, more } = firstEvents(run(count), eventId(current));
    return { shown: shown.length, more: more.length, held: ids([...shown, ...more]) };
  };

  it('lists the first five and counts what "+ N more" opens', () => {
    expect(seen(30, 1)).toMatchObject({ shown: 5, more: 25 });
    expect(seen(7, 5)).toMatchObject({ shown: 5, more: 2 });
    expect(seen(30, 5)).toMatchObject({ shown: 5, more: 25 });
  });

  it('lists every event up to the one being read when it is after the fifth', () => {
    expect(seen(30, 20)).toMatchObject({ shown: 20, more: 10 });
    expect(seen(30, 6)).toMatchObject({ shown: 6, more: 24 });
    // The current event is the last of the shown ones, and never lost to the fold.
    expect(ids(firstEvents(run(30), eventId(20)).shown).at(-1)).toBe(eventId(20));
  });

  it('shows a single hidden event rather than fold it', () => {
    expect(seen(6, 1)).toMatchObject({ shown: 6, more: 0 });
    // Reading event 6 of 7 leaves one hidden, so all seven show.
    expect(seen(7, 6)).toMatchObject({ shown: 7, more: 0 });
    expect(seen(30, 29)).toMatchObject({ shown: 30, more: 0 });
    expect(seen(3, 2)).toMatchObject({ shown: 3, more: 0 });
  });

  it('keeps every event once, in order, and folds nothing for an event the period lacks', () => {
    for (const [count, current] of [
      [30, 1],
      [30, 20],
      [7, 6],
      [0, 1],
    ] as const) {
      expect(seen(count, current).held).toEqual(ids(run(count)));
    }
    expect(seen(30, 99)).toMatchObject({ shown: 5, more: 25 });
  });
});

describe('the periods of a life', () => {
  const steps = [step(1, 'a'), step(2, null), step(3, 'b'), step(4, 'a'), step(5, 'zz')];

  it('group time order by chapter, with the events in no chapter as a group of their own', () => {
    const groups = chapterGroups('time', steps, ['a', 'b']);
    expect(groups.map((g) => [g.chapterId, ids(g.steps)])).toEqual([
      ['a', [eventId(1), eventId(4)]],
      [null, [eventId(2), eventId(5)]],
      ['b', [eventId(3)]],
    ]);
    expect(chapterGroups(undefined, steps, ['a', 'b'])).toEqual(groups);
  });

  it('keep the telling in runs, so a chapter can come back', () => {
    const groups = chapterGroups('telling', steps, ['a', 'b']);
    expect(groups.map((g) => g.chapterId)).toEqual(['a', null, 'b', 'a', 'zz']);
  });
});

describe('the life timeline', () => {
  const steps = [
    step(1, 'a'),
    step(2, 'a'),
    step(3, 'b'),
    step(4, 'b'),
    step(5, 'b'),
    step(6, null),
    step(7, 'gone'),
  ];

  it('marks the chapter of the event being read, and where in it the event stands', () => {
    const timeline = lifeTimeline(steps, ['a', 'b', 'c'], eventId(4));
    expect(timeline.map((segment) => [segment.chapterId, segment.events, segment.current])).toEqual(
      [
        ['a', 2, false],
        ['b', 3, true],
        [null, 2, false],
      ],
    );
    expect(timeline.map((segment) => segment.here)).toEqual([null, 0.5, null]);
    expect(lifeTimeline(steps, ['a', 'b'], eventId(3)).find((s) => s.current)?.here).toBeCloseTo(
      1 / 6,
    );
  });

  it('leaves out a chapter with no events, and puts the unplaced events last', () => {
    const timeline = lifeTimeline(steps, ['c', 'b', 'a'], eventId(6));
    expect(timeline.map((segment) => segment.chapterId)).toEqual(['b', 'a', null]);
    expect(timeline.find((segment) => segment.current)?.chapterId).toBeNull();
  });

  it('has nothing for an event the life does not have', () => {
    expect(lifeTimeline(steps, ['a'], eventId(99))).toEqual([]);
    expect(lifeTimeline([], ['a'], eventId(1))).toEqual([]);
  });
});
