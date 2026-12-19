import { beforeAll, describe, expect, it } from 'vitest';

import { endpointDateAt, instant, occurrenceDateAt, span } from '@/server/release/testing/rules';
import { entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import { yearCountEnvelope } from '@/shared/calendar';
import { fixtures } from '@/shared/fixtures';
import { PARTICIPANT_PAGE_SIZE } from '@/shared/model';
import type { ParticipationVersion } from '@/shared/model';

import { ageWordsOf, getReadingContents, getReadingEvent } from './reading';
import {
  ABU_BAKR,
  ALI,
  BADR,
  BIG,
  CAROL,
  DUELS,
  HIJRA,
  PHASE,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  createScenario,
  createScenarioFrom,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const contents = (life: string, order: 'time' | 'telling') =>
  getReadingContents(scenario.deps, scenario.release, life, order);
/** An event read as the life being read, the way its reading page asks for it. */
const event = (life: string, eventId: string) =>
  getReadingEvent(scenario.deps, scenario.release, eventId, { perspective: life, life });
/** An event read as `perspective` (`undefined`: everyone), on the event's own page. */
const readAs = (eventId: string, perspective: string | undefined) =>
  getReadingEvent(scenario.deps, scenario.release, eventId, { perspective, life: undefined });

describe('the contents of a life being read', () => {
  it('lists the life’s chapters and its events in time order, with the years of each', async () => {
    const reading = await contents(ALI, 'time');
    expect(reading.order).toBe('time');
    expect(reading.hasTelling).toBe(true);
    expect(reading.life).toMatchObject({ id: ALI, name: 'Ali' });
    expect(reading.headings.map((heading) => heading.id)).toEqual([PHASE]);
    expect(reading.items.map((row) => row.id)).toEqual([HIJRA, BADR, BIG]);
    expect(reading.items.find((row) => row.id === HIJRA)).toMatchObject({
      title: 'The Hijra',
      years: { ce: '1970 CE' },
    });
    // Badr lies inside Ali’s chapter by entailment; the Hijra may, but nothing says so.
    expect(reading.items.map((row) => row.chapterId)).toEqual([null, PHASE, null]);
    expect(reading.unplaced).toEqual([]);
  });

  it('follows the author’s telling, which can go against time', async () => {
    const reading = await contents(ALI, 'telling');
    expect(reading.order).toBe('telling');
    expect(reading.items.map((row) => row.id)).toEqual([BADR, HIJRA]);
  });

  it('reads a life with no telling of its own in time order, and keeps undated events apart', async () => {
    const reading = await contents(CAROL, 'telling');
    expect(reading.order).toBe('time');
    expect(reading.hasTelling).toBe(false);
    expect(reading.items).toEqual([]);
    expect(reading.unplaced.map((row) => row.id)).toContain(UNKNOWN_A);
    // An event with no calendar bound has no years, and none is made up.
    expect(reading.unplaced.every((row) => row.years === null)).toBe(true);
  });

  it('is not found for something that is not a life of this release', async () => {
    await expect(contents(HIJRA, 'time')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('an event read as a life', () => {
  it('leads with the life’s own part, then the others who shared the moment', async () => {
    const reading = await event(ALI, HIJRA);
    expect(reading.event.title).toBe('The Hijra');
    expect(reading.perspective).toMatchObject({ id: ALI, name: 'Ali' });
    expect(reading.parts.map((part) => part.roleLabel)).toEqual(['Stayed behind in Mecca']);
    expect(reading.parts[0]?.narrativeHtml).toBe('<p dir="auto">Ali stayed.</p>');
    expect(reading.participants.total).toBe(1);
    expect(reading.participants.entities).toMatchObject([{ id: ABU_BAKR, name: 'Abu Bakr' }]);
    expect(reading.dates?.ce).toBe('1 January 1970 CE');
  });

  it('counts all the others but loads only a page of them, as headlines', async () => {
    const reading = await event(ALI, BIG);
    expect(reading.participants.total).toBe(300);
    expect(reading.participants.items).toHaveLength(PARTICIPANT_PAGE_SIZE);
    expect(reading.participants.nextCursor).not.toBeNull();
    expect(reading.composition.roles).toEqual([
      { role: 'combatant', roleLabel: 'Combatant', count: 300 },
    ]);
  });

  it('has no age for a life with no dates, and no date for an undated event', async () => {
    expect((await event(ALI, BADR)).age).toBeNull();
    const undated = await event(CAROL, UNKNOWN_A);
    expect(undated.dates).toBeNull();
    expect(undated.age).toBeNull();
    expect(undated.event.timing.status).toBe('unbounded');
  });

  it('says how the date is known, counting only the author’s dating rules, not the built-in ones', async () => {
    const [date] = (await event(ALI, HIJRA)).claims;
    expect(date?.kind).toBe('date');
    expect(date?.kind === 'date' ? date.basis : '').toContain('Based on 1 dating rule.');
    const [undated] = (await event(CAROL, UNKNOWN_A)).claims;
    expect(undated).toMatchObject({ kind: 'date', dates: null });
    expect(undated?.basis).not.toContain('Based on');
  });
});

describe('one end of an event, as a step of a reading path reads it', () => {
  const at = (endpoint: 'start' | 'end' | null) =>
    getReadingEvent(scenario.deps, scenario.release, PHASE, {
      perspective: ALI,
      life: undefined,
      endpoint,
    });

  it('dates the end it reads and no more: a missing date stays missing', async () => {
    // The phase has a date for its end only, so the whole event has none to give.
    expect((await at(null)).dates).toBeNull();
    expect((await at('end')).dates).toEqual({
      ah: 'On or after 1389 AH',
      ce: 'On or after 1970 CE',
    });
    expect((await at('start')).dates).toBeNull();
  });

  it('keeps the event’s own timing whole, and gives no age at one end of it', async () => {
    const [whole, end] = await Promise.all([at(null), at('end')]);
    expect(end.event.timing).toEqual(whole.event.timing);
    expect(end.age).toBeNull();
  });
});

describe('switching the perspective of an event', () => {
  it('never changes the timing, the title, the story or the sources', async () => {
    const [everyone, asAli, asAbuBakr, asBystander] = await Promise.all([
      readAs(BADR, undefined),
      readAs(BADR, ALI),
      readAs(BADR, ABU_BAKR),
      // Someone who takes no part is read as everyone.
      readAs(BADR, CAROL),
    ]);
    expect(asAli.event).toEqual(everyone.event);
    expect(asAbuBakr.event).toEqual(everyone.event);
    expect(asBystander.event).toEqual(everyone.event);
    expect(asAli.dates).toEqual(everyone.dates);
    expect(asAbuBakr.dates).toEqual(everyone.dates);
    expect(asBystander.perspective).toBeNull();
    expect(asBystander.parts).toEqual([]);
  });

  it('changes only whose part leads, and who is left out of the others', async () => {
    const asAli = await readAs(BADR, ALI);
    const asAbuBakr = await readAs(BADR, ABU_BAKR);
    expect(asAli.parts.map((part) => part.role)).toEqual(['witness', 'combatant']);
    expect(asAbuBakr.parts.map((part) => part.role)).toEqual(['companion']);
    expect(asAli.participants.items.map((item) => item.entityId)).toEqual([ABU_BAKR]);
    expect(asAbuBakr.participants.items.map((item) => item.entityId)).toEqual([ALI, ALI]);
    expect((await readAs(BADR, undefined)).participants.total).toBe(3);
  });

  it('offers the life in view, who leads, and a couple of the cast, each once, besides everyone', async () => {
    const reading = await getReadingEvent(scenario.deps, scenario.release, BADR, {
      perspective: ABU_BAKR,
      life: ALI,
    });
    expect(reading.readAs.map((entity) => entity.id)).toEqual([ALI, ABU_BAKR]);
    // A life that takes no part in the event is not offered.
    const apart = await getReadingEvent(scenario.deps, scenario.release, BADR, {
      perspective: undefined,
      life: CAROL,
    });
    expect(apart.readAs.map((entity) => entity.id)).toEqual([ALI, ABU_BAKR]);
  });
});

describe('who reader v2 offers to read an event as', () => {
  const offered = async (eventId: string, life: string | undefined) =>
    (
      await getReadingEvent(scenario.deps, scenario.release, eventId, {
        perspective: life,
        life,
      })
    ).readAsText.map((entity) => entity.id);

  it('lists the life in view first, then everyone else whose part has text, in the author’s order', async () => {
    expect(await offered(BADR, ALI)).toEqual([ALI, ABU_BAKR]);
    expect(await offered(BADR, ABU_BAKR)).toEqual([ABU_BAKR, ALI]);
  });

  it('leaves out a life that takes no part, and a part with neither a headline nor an account', async () => {
    expect(await offered(BADR, CAROL)).toEqual([ALI, ABU_BAKR]);
    // Carol takes part in the undated event with nothing to read: only she, as the life in view.
    expect(await offered(UNKNOWN_A, CAROL)).toEqual([CAROL]);
    expect(await offered(UNKNOWN_A, ALI)).toEqual([]);
  });

  it('is not capped as the cast of v1’s "Read as" is, and leaves what v1 offers alone', async () => {
    const reading = await getReadingEvent(scenario.deps, scenario.release, BIG, {
      perspective: ALI,
      life: ALI,
    });
    expect(reading.readAsText).toHaveLength(301);
    expect(reading.readAsText[0]?.id).toBe(ALI);
    expect(reading.readAs.length).toBeLessThan(5);
  });
});

describe('the claims behind an event', () => {
  it('says a participant was alive and present, for a role whose timing property says so', async () => {
    const claims = (await event(ALI, BADR)).claims;
    expect(claims.map((claim) => claim.kind)).toEqual(['date', 'text']);
    expect(claims[1]).toEqual({
      kind: 'text',
      text: 'Ali was alive and present',
      basis:
        'Took part as Witness and Combatant, and taking part means being alive during the event.',
    });
  });

  it('claims nothing about a life when the event is read as everyone', async () => {
    expect((await readAs(BADR, undefined)).claims.map((claim) => claim.kind)).toEqual(['date']);
  });
});

describe('events inside an event', () => {
  it('lists the events the author placed inside it, saying whether the perspective takes part', async () => {
    const asAbuBakr = await readAs(BADR, ABU_BAKR);
    expect(asAbuBakr.within).toMatchObject([
      {
        id: DUELS,
        title: 'The opening single combats',
        participants: 1,
        takenPartIn: true,
        people: [{ id: ABU_BAKR }],
      },
    ]);
    expect((await readAs(BADR, ALI)).within[0]?.takenPartIn).toBe(false);
    expect((await readAs(BADR, undefined)).within[0]?.takenPartIn).toBe(false);
  });

  it('lists none for an event with nothing placed inside it', async () => {
    expect((await readAs(HIJRA, ALI)).within).toEqual([]);
  });
});

describe('before or after, against the neighbours in a life', () => {
  it('compares an event with the ones just before and after it in the perspective’s time order', async () => {
    const reading = await readAs(BADR, ALI);
    expect(reading.comparisons.map((comparison) => comparison.id)).toEqual([HIJRA, BIG]);
    // Badr has no upper bound and the big battle sits in a component of its own: not decided.
    expect(reading.comparisons.map((comparison) => comparison.answer)).toEqual([
      'after',
      'unknown',
    ]);
    expect(reading.comparisons[0]?.words.head).toBe('Before The Battle of Badr.');
    expect(reading.comparisons[1]?.words.head).toBe('A battle of many: order not known.');
  });

  it('is left out when the event is read as everyone', async () => {
    expect((await readAs(BADR, undefined)).comparisons).toEqual([]);
  });

  it('says the order is not known where no rule decides it, and never guesses', async () => {
    const reading = await event(CAROL, UNKNOWN_B);
    const unknown = reading.comparisons.find((comparison) => comparison.id === UNKNOWN_C);
    expect(unknown?.answer).toBe('unknown');
    expect(unknown?.words.detail).toBe(
      'Their possible dates overlap and no rule decides it, so we don’t guess.',
    );
  });
});

describe('an age at an event', () => {
  const uhud = fixtures.find((candidate) => candidate.id === 'worked-uhud');
  if (uhud === undefined) {
    throw new Error('no fixture worked-uhud');
  }
  const idOf = (name: string) =>
    uhud.input.entities.find((entity) => entity.version.displayName === name)?.id ?? '';
  const uhudId = uhud.input.events.find(
    (candidate) => candidate.version.title === 'Battle of Uḥud',
  );

  it('is read in the lunar and in the solar years, which give different numbers', async () => {
    const plain = await createScenarioFrom(uhud.input);
    const reading = await getReadingEvent(plain.deps, plain.release, uhudId?.id ?? '', {
      perspective: idOf('Abu Bakr'),
      life: idOf('Abu Bakr'),
    });
    // Plan 3.3: Abu Bakr was about 50 to 53 solar years old; lunar years are shorter.
    expect(reading.age?.solar).toBe('Age 50 to 53');
    expect(reading.age?.lunar).toMatch(/^Age 5\d to 5\d$/);
    expect(reading.age?.lunar).not.toBe(reading.age?.solar);
  });

  it('is worded as a range, an age with no upper limit, and no age at all', () => {
    expect(ageWordsOf(yearCountEnvelope('hijri', 'age', 53))?.lunar).toBe('Age 52 to 54');
    const open = { lower: '315576000', lowerInclusive: true, upper: null, upperInclusive: false };
    expect(ageWordsOf(open)?.solar).toMatch(/^Age \d+ or more$/);
    const unknown = { lower: null, lowerInclusive: false, upper: null, upperInclusive: false };
    expect(ageWordsOf(unknown)).toBeNull();
    expect(ageWordsOf(null)).toBeNull();
  });
});

describe('the contents of a life being read, through the periods of history', () => {
  const [
    EVE,
    EVE_LIFE,
    ADAM,
    ADAM_LIFE,
    MECCAN,
    MEDINAN,
    CHAPTER,
    IN_MECCA,
    IN_MEDINA,
    UNDATED_DAY,
  ] = [9301, 9302, 9303, 9304, 9310, 9311, 9312, 9313, 9314, 9315].map(id) as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const takesPart = (entityId: string, eventId: string): ParticipationVersion => ({
    entityId,
    eventId,
    roleKey: 'participant',
    roleLabel: null,
    headline: null,
    narrative: null,
    editorialOrder: 0,
    impliedRulesEnabled: true,
  });
  const titled = (eventId: string, title: string, displayClass?: 'period' | 'phase') => ({
    id: eventId,
    version: eventVersion(eventId, title, displayClass),
  });
  const between = (eventId: string, from: string, to: string) => [
    endpointDateAt({ eventId, endpoint: 'start' }, instant(from)),
    endpointDateAt({ eventId, endpoint: 'end' }, instant(to)),
  ];
  let world: Scenario;
  beforeAll(async () => {
    world = await createScenarioFrom({
      entities: [
        { id: EVE, lifespanEventId: EVE_LIFE, version: entityVersion(EVE, 'Eve') },
        { id: ADAM, lifespanEventId: ADAM_LIFE, version: entityVersion(ADAM, 'Adam') },
      ],
      events: [
        { id: EVE_LIFE, version: eventVersion(EVE_LIFE, 'Life of Eve', 'lifespan') },
        { id: ADAM_LIFE, version: eventVersion(ADAM_LIFE, 'Life of Adam', 'lifespan') },
        titled(MECCAN, 'The Meccan period', 'period'),
        titled(MEDINAN, 'The Medinan period', 'period'),
        titled(CHAPTER, 'Eve on the road', 'phase'),
        titled(IN_MECCA, 'In Mecca'),
        titled(IN_MEDINA, 'In Medina'),
        titled(UNDATED_DAY, 'Some day'),
      ],
      participations: [
        takesPart(EVE, CHAPTER),
        takesPart(EVE, IN_MECCA),
        takesPart(ADAM, IN_MEDINA),
        takesPart(ADAM, IN_MECCA),
        takesPart(ADAM, UNDATED_DAY),
      ],
      rules: [
        ...between(MECCAN, '500', '600'),
        ...between(MEDINAN, '600', '700'),
        ...between(CHAPTER, '580', '620'),
        occurrenceDateAt(IN_MECCA, span('510', '520')),
        occurrenceDateAt(IN_MEDINA, span('650', '660')),
      ].map((rule, index) => ({ id: id(9320 + index), rule })),
    });
  });
  const read = (life: string) => getReadingContents(world.deps, world.release, life, 'time');

  it('groups a life with no chapters under the periods, each event under the one it is in', async () => {
    const reading = await read(ADAM);
    expect(reading.kind).toBe('period');
    expect(reading.headings.map((heading) => [heading.id, heading.caption])).toEqual([
      [MECCAN, null],
      [MEDINAN, null],
    ]);
    expect(reading.items.map((row) => [row.id, row.chapterId, row.periodId])).toEqual([
      [IN_MECCA, null, MECCAN],
      [IN_MEDINA, null, MEDINAN],
    ]);
    // An event with no date is in no period, and is listed apart.
    expect(reading.unplaced.map((row) => [row.id, row.periodId])).toEqual([[UNDATED_DAY, null]]);
  });

  it('keeps the chapters of a life that has them, with the periods each is in as a caption', async () => {
    const reading = await read(EVE);
    expect(reading.kind).toBe('chapter');
    expect(reading.headings.map((heading) => [heading.id, heading.caption])).toEqual([
      [CHAPTER, 'The Meccan period → The Medinan period'],
    ]);
    // Her event still says which period it is in, for "Where this sits in the life".
    expect(reading.items.map((row) => [row.id, row.periodId])).toEqual([[IN_MECCA, MECCAN]]);
    expect(reading.periods.map((period) => period.title)).toEqual([
      'The Meccan period',
      'The Medinan period',
    ]);
  });
});
