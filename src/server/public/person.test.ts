import { beforeAll, describe, expect, it } from 'vitest';

import { endpointDateAt, span } from '@/server/release/testing/rules';
import { entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import { honorifics } from '@/shared/conventions';
import { fixtures } from '@/shared/fixtures';
import type { ParticipationVersion } from '@/shared/model';

import { SHARED_MOST_SHOWN, UNDATED_NAMED, getPerson, livedWordsOf } from './person';
import {
  ALI,
  BADR,
  CAROL,
  DAVE,
  HIJRA,
  LIFE_OF_ALI_PATH,
  PHASE,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  UNKNOWN_D,
  ABU_BAKR,
  createScenario,
  createScenarioFrom,
} from './testing/memory-public';
import type { Scenario, WorldInput } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const person = (life: string, from: Scenario = scenario) =>
  getPerson(from.deps, from.release, life);

describe('a person page', () => {
  it('counts the events to read, and the chapters with the events that lie in them', async () => {
    const ali = await person(ALI);
    expect(ali).toMatchObject({ id: ALI, name: 'Ali', type: 'person', events: 3 });
    // Badr is entailed to lie in Ali's phase; the Hijra and the big battle may, but nothing says so.
    expect(ali.chapters).toEqual([
      {
        id: PHASE,
        title: 'Ali in Medina',
        office: false,
        when: null,
        events: 1,
        firstEventId: BADR,
      },
    ]);
    expect(ali.glance.map((row) => row.kind)).toEqual(['born', 'chapter', 'died']);
  });

  it('lists who shared the most events, and the released paths through the life', async () => {
    const ali = await person(ALI);
    expect(ali.sharedMost).toEqual([
      expect.objectContaining({ id: ABU_BAKR, name: 'Abu Bakr', shared: 2 }),
    ]);
    expect(ali.paths).toEqual([{ id: LIFE_OF_ALI_PATH, title: 'The life of Ali', steps: 2 }]);
    const abuBakr = await person(ABU_BAKR);
    expect(abuBakr.sharedMost.map((other) => other.id)).toEqual([ALI]);
    // The path passes through the Hijra, which Abu Bakr took part in, though it is not told as him.
    expect(abuBakr.paths.map((path) => path.id)).toEqual([LIFE_OF_ALI_PATH]);
    expect((await person(CAROL)).paths).toEqual([]);
  });

  it('names the undated events by title and counts them all', async () => {
    const carol = await person(CAROL);
    expect(carol.undated.total).toBe(4);
    expect(carol.undated.named.map((event) => event.id)).toEqual(
      [UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D].slice(0, UNDATED_NAMED),
    );
    expect((await person(ALI)).undated).toEqual({ total: 0, named: [] });
  });

  it('gives a life with no dates a born and died row with no date, and invents none', async () => {
    const carol = await person(CAROL);
    expect(carol.glance).toEqual([
      { kind: 'born', when: null, years: null, range: false, wordings: [], sources: [] },
      { kind: 'died', when: null, years: null, range: false, wordings: [], sources: [] },
    ]);
    expect(carol.lived).toBeNull();
  });

  it('ends a life that goes on with "continues"', async () => {
    const dave = await person(DAVE);
    expect(dave.glance.at(-1)).toEqual({ kind: 'continues' });
    expect(dave.events).toBe(0);
    expect(dave.lived).toBeNull();
  });

  it('is not found for something that is not a life of the release', async () => {
    await expect(person(HIJRA)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('a person page over dated lives', () => {
  const uhud = fixtures.find((candidate) => candidate.id === 'worked-uhud');
  if (uhud === undefined) {
    throw new Error('no fixture worked-uhud');
  }
  const idOf = (name: string) =>
    uhud.input.entities.find((entity) => entity.version.displayName === name)?.id ?? '';
  const [UHUD, ZAYD, ZAYD_LIFE, SECOND_BATTLE, CALIPH] = [
    uhud.input.events.find((event) => event.version.title === 'Battle of Uḥud')?.id ?? '',
    ...[9001, 9002, 9003, 9004].map(id),
  ] as [string, string, string, string, string];
  const [PROPHET_ID, ABU_BAKR_ID, ALI_ID, HAMZAH_ID] = [
    'Muḥammad',
    'Abu Bakr',
    'ʿAlī',
    'Ḥamzah',
  ].map(idOf) as [string, string, string, string];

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
  // Zayd's birth carries the author's own wording beside its date.
  const born = endpointDateAt(
    { eventId: ZAYD_LIFE, endpoint: 'start' },
    span('-44179516800', '-44147980800'),
  );
  const wordedBirth =
    born.kind === 'endpoint_window'
      ? {
          ...born,
          definition: { ...born.definition, note: 'Rabīʿ al-Awwal, in the Year of the Elephant' },
        }
      : born;
  // A fifth life, a second battle that Abu Bakr, ʿAlī and Zayd took part in, and an office held.
  const input: WorldInput = {
    entities: [
      ...uhud.input.entities,
      { id: ZAYD, lifespanEventId: ZAYD_LIFE, version: entityVersion(ZAYD, 'Zayd') },
    ],
    events: [
      ...uhud.input.events,
      { id: ZAYD_LIFE, version: eventVersion(ZAYD_LIFE, 'Life of Zayd', 'lifespan') },
      { id: SECOND_BATTLE, version: eventVersion(SECOND_BATTLE, 'A second battle') },
      { id: CALIPH, version: eventVersion(CALIPH, 'Caliph', 'tenure') },
    ],
    participations: [
      ...uhud.input.participations,
      takesPart(ZAYD, UHUD),
      takesPart(ABU_BAKR_ID, SECOND_BATTLE),
      takesPart(ALI_ID, SECOND_BATTLE),
      takesPart(ZAYD, SECOND_BATTLE),
      takesPart(ABU_BAKR_ID, CALIPH),
    ],
    rules: [
      ...uhud.input.rules.map(({ id: ruleId, rule }) => ({ id: ruleId, rule })),
      {
        id: id(9010),
        rule: endpointDateAt(
          { eventId: CALIPH, endpoint: 'start' },
          span('-42209510400', '-42209078400'),
        ),
      },
      {
        id: id(9011),
        rule: endpointDateAt(
          { eventId: CALIPH, endpoint: 'end' },
          span('-41893728000', '-41893296000'),
        ),
      },
      { id: id(9012), rule: wordedBirth },
    ],
  };
  let dated: Scenario;
  beforeAll(async () => {
    dated = await createScenarioFrom(input);
  });

  it('gives the name parts the author saved, in order, and the honorific from the conventions', async () => {
    const abuBakr = await person(ABU_BAKR_ID, dated);
    expect(abuBakr.parts).toEqual([
      { part: 'kunya', value: 'Abū Bakr' },
      { part: 'laqab', value: 'al-Ṣiddīq' },
    ]);
    expect(abuBakr).toMatchObject({ arabic: 'أبو بكر', honorific: honorifics.companion.forms });
    // The display name is the heading, so it is not also "known as".
    expect(abuBakr.alsoKnownAs).toEqual([]);
  });

  it('words a birth in a range as a range and a death known only from below as open', async () => {
    const [born, , died] = (await person(ABU_BAKR_ID, dated)).glance;
    expect(born).toMatchObject({
      kind: 'born',
      range: true,
      when: { ce: 'sometime between 572 CE and 574 CE' },
    });
    // The office began in 632 CE, so the life lasted at least until then and nothing says more.
    expect(died).toMatchObject({ kind: 'died', range: true, when: { ce: 'on or after 632 CE' } });
  });

  it('shows the author’s wording of a birth beside its date, and none where there is none', async () => {
    const [born, died] = (await person(ZAYD, dated)).glance;
    expect(born).toMatchObject({
      kind: 'born',
      wordings: ['Rabīʿ al-Awwal, in the Year of the Elephant'],
    });
    expect(died).toMatchObject({ kind: 'died', wordings: [] });
  });

  it('shows the office held with the years it was held', async () => {
    const { chapters, glance } = await person(ABU_BAKR_ID, dated);
    expect(chapters).toMatchObject([
      { id: CALIPH, title: 'Caliph', office: true, events: 0, firstEventId: null },
    ]);
    expect(chapters[0]?.when?.ce).toMatch(/^\d+–\d+ CE$/);
    expect(glance.map((row) => row.kind)).toEqual(['born', 'office', 'died']);
  });

  it('bounds how long a life lasted in lunar and in solar years, which differ', async () => {
    const hamzah = await person(HAMZAH_ID, dated);
    expect(hamzah.lived).toEqual({
      lunar: 'Lived about 57 to 59 lunar years',
      solar: 'Lived about 56 to 57 solar years',
    });
    // With no limit on the end, only the least is known, and it says so.
    expect((await person(ABU_BAKR_ID, dated)).lived?.solar).toMatch(
      /^Lived at least \d+ solar years$/,
    );
  });

  it('ranks who shared the most events, by name on a tie, and shows only the first few', async () => {
    const { sharedMost } = await person(ABU_BAKR_ID, dated);
    expect(sharedMost).toHaveLength(SHARED_MOST_SHOWN);
    // Two shared two events; ties are in name order (UTF-16, so Zayd is before ʿAlī).
    expect(sharedMost.map((other) => [other.id, other.shared])).toEqual([
      [ZAYD, 2],
      [ALI_ID, 2],
      [PROPHET_ID, 1],
    ]);
  });
});

describe('the length of a life in words', () => {
  const days = (count: number) => ({
    lower: String(count * 86400),
    lowerInclusive: true,
    upper: String(count * 86400),
    upperInclusive: true,
  });

  it('fills the count and the kind of year for a life of one year, which is singular', () => {
    expect(livedWordsOf(days(400))).toEqual({
      lunar: 'Lived about 1 lunar year',
      solar: 'Lived about 1 solar year',
    });
  });

  it('is plural for more years, and says "at least" with no upper limit', () => {
    expect(livedWordsOf(days(36500))).toEqual({
      lunar: 'Lived about 102 to 103 lunar years',
      solar: 'Lived about 99 solar years',
    });
    const open = {
      lower: String(400 * 86400),
      lowerInclusive: true,
      upper: null,
      upperInclusive: false,
    };
    expect(livedWordsOf(open)?.solar).toBe('Lived at least 1 solar year');
  });

  it('has no words for a length nothing bounds', () => {
    expect(
      livedWordsOf({ lower: null, lowerInclusive: false, upper: null, upperInclusive: false }),
    ).toBeNull();
  });
});
