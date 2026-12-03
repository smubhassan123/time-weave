import { beforeAll, describe, expect, it } from 'vitest';

import { yearCountEnvelope } from '@/shared/calendar';
import { fixtures } from '@/shared/fixtures';

import { OTHERS_SHOWN, ageWordsOf, getReadingContents, getReadingEvent } from './reading';
import {
  ABU_BAKR,
  ALI,
  BADR,
  BIG,
  CAROL,
  HIJRA,
  PHASE,
  UNKNOWN_A,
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
const event = (life: string, eventId: string) =>
  getReadingEvent(scenario.deps, scenario.release, life, eventId);

describe('the contents of a life being read', () => {
  it('lists the life’s chapters and its events in time order, with the years of each', async () => {
    const reading = await contents(ALI, 'time');
    expect(reading.order).toBe('time');
    expect(reading.hasTelling).toBe(true);
    expect(reading.life).toMatchObject({ id: ALI, name: 'Ali' });
    expect(reading.chapters.map((chapter) => chapter.id)).toEqual([PHASE]);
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
    expect(reading.parts.map((part) => part.roleLabel)).toEqual(['Stayed behind in Mecca']);
    expect(reading.parts[0]?.narrativeHtml).toBe('<p>Ali stayed.</p>');
    expect(reading.others.total).toBe(1);
    expect(reading.others.shown).toMatchObject([{ id: ABU_BAKR, name: 'Abu Bakr' }]);
    expect(reading.dates?.ce).toBe('1 January 1970 CE');
  });

  it('counts all the others but loads the names of only the first few', async () => {
    const reading = await event(ALI, BIG);
    expect(reading.others.total).toBe(300);
    expect(reading.others.shown.length).toBeLessThanOrEqual(OTHERS_SHOWN);
  });

  it('has no age for a life with no dates, and no date for an undated event', async () => {
    expect((await event(ALI, BADR)).age).toBeNull();
    const undated = await event(CAROL, UNKNOWN_A);
    expect(undated.dates).toBeNull();
    expect(undated.age).toBeNull();
    expect(undated.event.timing.status).toBe('unbounded');
  });

  it('counts only the author’s dating rules, not the built-in ones', async () => {
    expect((await event(ALI, HIJRA)).datingRules).toBe(1);
    expect((await event(CAROL, UNKNOWN_A)).datingRules).toBe(0);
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
    const reading = await getReadingEvent(
      plain.deps,
      plain.release,
      idOf('Abu Bakr'),
      uhudId?.id ?? '',
    );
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
