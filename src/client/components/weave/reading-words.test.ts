import { describe, expect, it } from 'vitest';

import type { CrossSectionAt, CrossSectionResponse } from '@/shared/model';

import {
  cursorWords,
  eraWords,
  firstEra,
  lifeLines,
  statusWords,
  yearsSinceDeath,
} from './reading-words';
import { between, comparison, day, event, id } from './testing/builders';

type Entry = CrossSectionResponse['entries'][number];

const KNOWN_ALL = {
  bornByStart: true,
  bornAfterEnd: false,
  aliveAtStart: true,
  diedBeforeStart: false,
};
const entry = (extra: Partial<Entry> = {}): Entry => ({
  entityId: id(1),
  status: 'alive',
  known: KNOWN_ALL,
  age: null,
  roles: [],
  office: [],
  residence: [],
  era: [],
  ...extra,
});
const years = (minYears: number, maxYears: number | null) => ({
  seconds: { lower: '0', lowerInclusive: true, upper: null, upperInclusive: false },
  years: { minYears, maxYears },
});
const answer = (
  entries: Entry[],
  extra: Partial<CrossSectionResponse> = {},
): CrossSectionResponse => ({
  release: 1,
  at: `date:${day(0)}`,
  ages: 'lunar',
  entries,
  events: [],
  nearest: null,
  ...extra,
});

describe('statusWords: every status the cross-section has', () => {
  const words = (extra: Partial<Entry>, since = null as Parameters<typeof statusWords>[2]) =>
    statusWords(entry(extra), 'lunar', since);

  it('says a life is alive, with its age in the years the reader counts', () => {
    expect(words({ status: 'alive', age: years(21, 21) })).toBe('Alive · aged 21 lunar years');
    expect(words({ status: 'alive', age: years(20, 22) })).toBe(
      'Alive · aged between 20 and 22 lunar years',
    );
    expect(words({ status: 'alive', age: years(20, null) })).toBe(
      'Alive · aged at least 20 lunar years',
    );
    expect(statusWords(entry({ status: 'alive', age: years(20, 22) }), 'solar', null)).toBe(
      'Alive · aged between 20 and 22 solar years',
    );
  });

  it('leaves the age out when there is no bound or the calendar has no reading of it', () => {
    expect(words({ status: 'alive', age: null })).toBe('Alive');
    expect(words({ status: 'alive', age: { seconds: years(0, 0).seconds, years: null } })).toBe(
      'Alive',
    );
  });

  it('says a life was not yet born', () => {
    expect(words({ status: 'not_yet_born' })).toBe('Not yet born');
  });

  it('says how long ago a life died, and only that it had died when that is not known', () => {
    expect(words({ status: 'deceased' }, { minYears: 5, maxYears: 6 })).toBe(
      'Had died between 5 and 6 lunar years before',
    );
    expect(words({ status: 'deceased' }, { minYears: 5, maxYears: 5 })).toBe(
      'Had died 5 lunar years before',
    );
    expect(words({ status: 'deceased' }, { minYears: 5, maxYears: null })).toBe(
      'Had died at least 5 lunar years before',
    );
    expect(words({ status: 'deceased' }, { minYears: 0, maxYears: 0 })).toBe(
      'Had died within the year before',
    );
    expect(words({ status: 'deceased' }, { minYears: 0, maxYears: null })).toBe('Had died');
    expect(words({ status: 'deceased' })).toBe('Had died');
  });

  it('says a life begins or ends during a span', () => {
    expect(words({ status: 'begins_during' })).toBe('Born during this time');
    expect(words({ status: 'ends_during', age: years(30, 31) })).toBe(
      'Alive at the start, and dies during this time · aged between 30 and 31 lunar years',
    );
  });

  it('says only what is known when a life is possibly alive', () => {
    expect(
      words({
        status: 'possibly',
        known: {
          bornByStart: true,
          bornAfterEnd: false,
          aliveAtStart: false,
          diedBeforeStart: false,
        },
      }),
    ).toBe('Possibly alive: born by then; may have died before or after');
    expect(
      words({
        status: 'possibly',
        known: {
          bornByStart: false,
          bornAfterEnd: false,
          aliveAtStart: null,
          diedBeforeStart: null,
        },
      }),
    ).toBe('Possibly alive: may not yet have been born');
    expect(
      words({
        status: 'possibly',
        known: {
          bornByStart: false,
          bornAfterEnd: false,
          aliveAtStart: false,
          diedBeforeStart: false,
        },
      }),
    ).toBe('Possibly alive: may not yet have been born; may have died before or after');
  });
});

describe('lifeLines', () => {
  const world = comparison({
    lives: [
      { n: 1, born: between(-3000, -2990), died: between(100, 400) },
      { n: 2, born: between(0, 10), died: between(5000, 5010) },
    ],
    events: [event({ n: 20, title: 'The council', start: between(1900, 1910) })],
  });
  const at: CrossSectionAt = { kind: 'instant', at: day(1990) };

  it('reads how long ago a dead life died from the end of its own lifespan in the weave', () => {
    const [line] = lifeLines(answer([entry({ status: 'deceased' })]), world, at);
    expect(line).toEqual({
      entityId: id(1),
      words: 'Had died between 4 and 5 lunar years before',
    });
  });

  it('measures from the window of the start of an event cursor', () => {
    const [line] = lifeLines(answer([entry({ status: 'deceased' })]), world, {
      kind: 'event',
      eventId: id(20),
    });
    expect(line?.words).toBe('Had died between 4 and 5 lunar years before');
  });

  it('adds the roles in the event, and the offices and residences, possibly where they are', () => {
    const part = {
      entityId: id(2),
      eventId: id(20),
      role: 'combatant',
      roleLabel: 'Combatant',
      headline: null,
    };
    const response = answer(
      [
        entry({
          entityId: id(2),
          status: 'alive',
          age: years(40, 40),
          roles: [part, { ...part, headline: 'Again' }],
          office: [
            { eventId: id(30), membership: 'definitely' },
            { eventId: id(31), membership: 'possibly' },
          ],
          residence: [{ eventId: id(32), membership: 'possibly' }],
        }),
      ],
      {
        events: [30, 31, 32].map((n) =>
          event({ n, title: `Event ${String(n)}`, start: between(10, 20) }),
        ),
      },
    );
    const [line] = lifeLines(response, world, at);
    expect(line?.words).toBe(
      'Alive · aged 40 lunar years · Role: Combatant · Office: Event 30 · Office: Event 31 (possibly) · Residence: Event 32 (possibly)',
    );
  });

  it('keeps the order of the answer and leaves out an office the answer does not list', () => {
    const lines = lifeLines(
      answer([
        entry({ entityId: id(2), status: 'not_yet_born' }),
        entry({
          entityId: id(1),
          status: 'alive',
          office: [{ eventId: id(99), membership: 'definitely' }],
        }),
      ]),
      world,
      at,
    );
    expect(lines.map((line) => [line.entityId, line.words])).toEqual([
      [id(2), 'Not yet born'],
      [id(1), 'Alive'],
    ]);
  });
});

describe('yearsSinceDeath', () => {
  it('rounds outward and never bounds a side the release leaves open', () => {
    const died = { lower: day(100), upper: day(400) };
    const moment = (days: number) => ({ lower: day(days), upper: day(days) });
    expect(yearsSinceDeath(died, moment(1990), 'lunar')).toEqual({ minYears: 4, maxYears: 5 });
    expect(yearsSinceDeath({ lower: null, upper: day(400) }, moment(3000), 'lunar')).toEqual({
      minYears: 7,
      maxYears: null,
    });
    expect(yearsSinceDeath({ lower: null, upper: null }, moment(3000), 'lunar')).toBeNull();
  });

  it('is not a reading when the moment is before the death', () => {
    expect(
      yearsSinceDeath(
        { lower: day(100), upper: day(110) },
        { lower: day(0), upper: day(0) },
        'lunar',
      ),
    ).toBeNull();
  });
});

describe('eraWords', () => {
  const periods = [
    event({ n: 40, title: 'Medinan phase', start: between(0, 1) }),
    event({ n: 41, title: 'Rashidun era', start: between(0, 1) }),
  ];
  it('names the periods that hold the moment, and says possibly of the ones that may', () => {
    expect(
      eraWords(
        answer([entry({ era: [{ eventId: id(40), membership: 'definitely' }] })], {
          events: periods,
        }),
      ),
    ).toBe('Medinan phase');
    expect(
      eraWords(
        answer(
          [
            entry({
              era: [
                { eventId: id(40), membership: 'possibly' },
                { eventId: id(41), membership: 'possibly' },
              ],
            }),
          ],
          { events: periods },
        ),
      ),
    ).toBe('Possibly Medinan phase · Possibly Rashidun era');
    expect(eraWords(answer([entry()], { events: periods }))).toBeNull();
    expect(eraWords(answer([], { events: periods }))).toBeNull();
  });
});

describe('cursorWords', () => {
  it('words a day in both calendars, exactly', () => {
    // 1 Muḥarram 1 AH began 19 July 622 (Gregorian), the Julian 16 July.
    expect(cursorWords({ kind: 'instant', at: day(0) })).toEqual({
      ah: '1 Muḥarram 1 AH',
      ce: '16 July 622 CE',
    });
  });

  it('words a span by the years it covers', () => {
    expect(cursorWords({ kind: 'span', from: day(0), to: day(354) })).toEqual({
      ah: '1 AH',
      ce: '622–623 CE',
    });
  });

  it('has no words of its own for an event, whose title and date are the mark’s', () => {
    expect(cursorWords({ kind: 'event', eventId: id(1) })).toBeNull();
  });
});

describe('firstEra', () => {
  it('is the calendar the dates setting shows first', () => {
    expect(['ah-ce', 'ah', 'ce-ah', 'ce'].map((dates) => firstEra(dates as 'ce'))).toEqual([
      'ah',
      'ah',
      'ce',
      'ce',
    ]);
  });
});
