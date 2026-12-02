import { beforeAll, describe, expect, it } from 'vitest';

import { endpointDateAt, occurrenceDateAt, span } from '@/server/release/testing/rules';
import { eventVersion, id } from '@/server/workspace/testing/builders';
import { elapsedToYears } from '@/shared/calendar';
import { fixtures, roleProperties } from '@/shared/fixtures';
import type { Fixture, ScenarioInput } from '@/shared/fixtures';
import {
  crossSectionQuerySchema,
  crossSectionResponseSchema,
  entityListSchema,
} from '@/shared/model';
import type { CrossSectionResponse, ParticipationVersion, TimingRule } from '@/shared/model';
import {
  compileRules,
  createQueries,
  parseRational,
  solve,
  toNumrangeBounds,
} from '@/shared/timing';
import type { CompileInput, Cursor } from '@/shared/timing';

import { getCrossSection } from './cross-section';
import type { CrossSectionRequest } from './cross-section';
import { createScenarioFrom } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

function uhudFixture(): Fixture {
  const found = fixtures.find((candidate) => candidate.id === 'worked-uhud');
  if (found === undefined) {
    throw new Error('no fixture worked-uhud');
  }
  return found;
}

const uhud = uhudFixture();
const lifeNamed = (name: string): string => {
  const found = uhud.input.entities.find((entity) => entity.version.displayName === name);
  if (found === undefined) {
    throw new Error(`no life ${name}`);
  }
  return found.id;
};
const [PROPHET, ABU_BAKR, ALI, HAMZAH] = ['Muḥammad', 'Abu Bakr', 'ʿAlī', 'Ḥamzah'].map(
  lifeNamed,
) as [string, string, string, string];
const UHUD = uhud.input.events.find((event) => event.version.title === 'Battle of Uḥud')?.id ?? '';
const LIVES = [PROPHET, ABU_BAKR, ALI, HAMZAH];

// Axis seconds, hand-derived like the fixture's dates: the Hijri windows of dates.ts of the fixtures.
const HIJRA_DAY = span('-42515712000', '-42515280000'); // 12 Rabi I 1 AH
const DEATH_DAY = span('-42209510400', '-42209078400'); // 12 Rabi I 11 AH
const YEAR_3 = span('-42460502400', '-42429571200'); // 3 AH
const SHAWWAL_3 = span('-42437520000', '-42434668800');

const [HIJRA, EMIGRATION, DEATH, MEDINAN, MECCAN, YEAR_THREE, STANDARD_BEARER, CALIPHATE, MEDINA] =
  [201, 202, 203, 204, 205, 206, 207, 208, 209].map(id) as [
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

const take = (entityId: string, eventId: string, roleKey: string): ParticipationVersion => ({
  entityId,
  eventId,
  roleKey,
  roleLabel: null,
  headline: null,
  narrative: null,
  editorialOrder: 0,
  impliedRulesEnabled: true,
});

/**
 * Uḥud with a few more events around it: the Hijra (twice, with the same date, to tie), the
 * Prophet's death, three periods, an office each for ʿAlī and Abu Bakr, and ʿAlī's residence.
 */
const rules: [string, TimingRule][] = [
  [id(210), occurrenceDateAt(HIJRA, HIJRA_DAY)],
  [id(211), occurrenceDateAt(EMIGRATION, HIJRA_DAY)],
  [id(212), occurrenceDateAt(DEATH, DEATH_DAY)],
  [id(213), endpointDateAt({ eventId: MEDINAN, endpoint: 'start' }, HIJRA_DAY)],
  [id(214), endpointDateAt({ eventId: MEDINAN, endpoint: 'end' }, DEATH_DAY)],
  [
    id(215),
    endpointDateAt({ eventId: MECCAN, endpoint: 'start' }, span('-42700000000', '-42699000000')),
  ],
  [id(216), endpointDateAt({ eventId: MECCAN, endpoint: 'end' }, HIJRA_DAY)],
  [id(217), endpointDateAt({ eventId: YEAR_THREE, endpoint: 'start' }, YEAR_3)],
  [id(218), endpointDateAt({ eventId: YEAR_THREE, endpoint: 'end' }, YEAR_3)],
  [id(219), endpointDateAt({ eventId: STANDARD_BEARER, endpoint: 'start' }, SHAWWAL_3)],
  [id(220), endpointDateAt({ eventId: STANDARD_BEARER, endpoint: 'end' }, DEATH_DAY)],
  [id(221), endpointDateAt({ eventId: CALIPHATE, endpoint: 'start' }, DEATH_DAY)],
  [id(222), endpointDateAt({ eventId: MEDINA, endpoint: 'start' }, HIJRA_DAY)],
  [id(223), endpointDateAt({ eventId: MEDINA, endpoint: 'end' }, DEATH_DAY)],
];

const world: ScenarioInput = {
  entities: uhud.input.entities,
  events: [
    ...uhud.input.events,
    { id: HIJRA, version: eventVersion(HIJRA, 'The Hijra') },
    { id: EMIGRATION, version: eventVersion(EMIGRATION, 'The emigration') },
    { id: DEATH, version: eventVersion(DEATH, 'The Prophet’s death') },
    { id: MEDINAN, version: eventVersion(MEDINAN, 'The Medinan period', 'period') },
    { id: MECCAN, version: eventVersion(MECCAN, 'The Meccan period', 'period') },
    { id: YEAR_THREE, version: eventVersion(YEAR_THREE, 'Year 3 AH', 'period') },
    { id: STANDARD_BEARER, version: eventVersion(STANDARD_BEARER, 'Standard-bearer', 'tenure') },
    { id: CALIPHATE, version: eventVersion(CALIPHATE, 'The caliphate', 'tenure') },
    { id: MEDINA, version: eventVersion(MEDINA, 'ʿAlī in Medina', 'residence') },
  ],
  participations: [
    ...uhud.input.participations,
    take(ABU_BAKR, HIJRA, 'companion'),
    take(ALI, EMIGRATION, 'participant'),
    take(ALI, DEATH, 'witness'),
    take(ABU_BAKR, DEATH, 'witness'),
    take(ALI, STANDARD_BEARER, 'subject'),
    take(ABU_BAKR, CALIPHATE, 'subject'),
    take(ALI, MEDINA, 'resident'),
  ],
  rules: [...uhud.input.rules, ...rules.map(([ruleId, rule]) => ({ id: ruleId, rule }))],
};

let scenario: Scenario;
let plain: Scenario;
beforeAll(async () => {
  [scenario, plain] = await Promise.all([
    createScenarioFrom(world),
    createScenarioFrom(uhud.input),
  ]);
});

const ask = async (
  at: string,
  options: { entities?: readonly string[]; ages?: string; from?: Scenario } = {},
): Promise<CrossSectionResponse> => {
  const request: CrossSectionRequest = crossSectionQuerySchema.parse({
    entities: (options.entities ?? LIVES).join(','),
    at,
    ...(options.ages === undefined ? {} : { ages: options.ages }),
  });
  const from = options.from ?? scenario;
  return crossSectionResponseSchema.parse(await getCrossSection(from.deps, from.release, request));
};

const entry = (response: CrossSectionResponse, entityId: string) => {
  const found = response.entries.find((candidate) => candidate.entityId === entityId);
  if (found === undefined) {
    throw new Error(`no entry for ${entityId}`);
  }
  return found;
};

const titles = (response: CrossSectionResponse, items: { eventId: string }[]) =>
  items.map((item) => response.events.find((event) => event.id === item.eventId)?.title);

/** The engine's own answers for a fixture's input, the way the timing tests ask for them. */
function engineOf(input: Fixture['input']) {
  const compileInput: CompileInput = {
    events: input.events.map((event) => ({ id: event.id, kind: event.version.kind })),
    entities: input.entities.map((entity) => ({
      id: entity.id,
      lifespanEventId: entity.lifespanEventId,
      isOngoing: entity.version.isOngoing,
    })),
    roles: roleProperties,
    participations: input.participations.map((part) => ({
      id: `${part.entityId}:${part.eventId}:${part.roleKey}`,
      entityId: part.entityId,
      eventId: part.eventId,
      roleKey: part.roleKey,
      impliedRulesEnabled: part.impliedRulesEnabled,
    })),
    rules: input.rules.map((rule) => ({ id: rule.id, rule: rule.rule })),
  };
  const compiled = compileRules(compileInput);
  return createQueries(compileInput, compiled, solve(compiled));
}

describe('the cross-section at Uḥud (plan 3.3)', () => {
  it('matches the engine’s answers exactly: status, what is known, age, and roles', async () => {
    const response = await ask(`event:${UHUD}`, { from: plain });
    const expected = engineOf(uhud.input).crossSection({ kind: 'event', eventId: UHUD }, LIVES);
    expect(response.entries.map((item) => item.entityId)).toEqual(LIVES);
    response.entries.forEach((item, index) => {
      const answer = expected[index];
      expect(item.status).toBe(answer?.status);
      expect(item.known).toEqual(answer?.known);
      expect(item.age?.seconds ?? null).toEqual(
        answer?.age === null || answer?.age === undefined ? null : toNumrangeBounds(answer.age),
      );
      expect(item.roles.map((role) => role.role)).toEqual(answer?.roles);
    });
  });

  it('says who was alive, who dies in the battle, and what each did there', async () => {
    const response = await ask(`event:${UHUD}`, { from: plain });
    expect(
      response.entries.map((item) => [item.status, item.roles.map((role) => role.role)]),
    ).toEqual([
      ['alive', ['commander']],
      ['alive', ['combatant']],
      ['alive', ['combatant']],
      ['ends_during', ['martyred']],
    ]);
    expect(entry(response, HAMZAH).roles[0]).toMatchObject({
      entityId: HAMZAH,
      eventId: UHUD,
      role: 'martyred',
    });
  });

  it('reads ages in whole solar years, rounded outward, never as a midpoint', async () => {
    const solar = await ask(`event:${UHUD}`, { from: plain, ages: 'solar' });
    // Plan 3.3: Abu Bakr about 50 to 53, ʿAlī about 23 to 26; the fixture's own readings.
    expect(entry(solar, ABU_BAKR).age?.years).toEqual({ minYears: 50, maxYears: 53 });
    expect(entry(solar, ALI).age?.years).toEqual({ minYears: 23, maxYears: 26 });
    expect(entry(solar, PROPHET).age?.years).toEqual({ minYears: 54, maxYears: 55 });
    expect(entry(solar, HAMZAH).age?.years).toEqual({ minYears: 56, maxYears: 57 });
    expect(solar.ages).toBe('solar');
  });

  it('defaults to lunar years, which are the Hijri calendar’s and longer in count', async () => {
    const lunar = await ask(`event:${UHUD}`, { from: plain });
    const seconds = entry(lunar, ABU_BAKR).age?.seconds;
    expect(lunar.ages).toBe('lunar');
    expect(seconds).toBeDefined();
    if (seconds === undefined) {
      return;
    }
    const years = elapsedToYears('hijri', seconds);
    expect(entry(lunar, ABU_BAKR).age?.years).toEqual({
      minYears: years.minYears,
      maxYears: years.maxYears,
    });
    expect(entry(lunar, ABU_BAKR).age?.years?.minYears).toBeGreaterThan(50);
  });

  it('has no offices, residences, or eras where the release has none', async () => {
    const response = await ask(`event:${UHUD}`, { from: plain });
    expect(response.events).toEqual([]);
    expect(response.entries.every((item) => item.era.length === 0)).toBe(true);
    expect(response.nearest).toBeNull();
  });
});

describe('offices, residences, and eras at an event', () => {
  it('lists those that definitely or possibly contain it and drops the rest', async () => {
    const response = await ask(`event:${UHUD}`);
    const aliEntry = entry(response, ALI);
    expect(aliEntry.era).toEqual([
      { eventId: MEDINAN, membership: 'definitely' },
      { eventId: YEAR_THREE, membership: 'possibly' },
    ]);
    expect(titles(response, aliEntry.office)).toEqual(['Standard-bearer']);
    expect(aliEntry.office[0]?.membership).toBe('possibly');
    expect(aliEntry.residence).toEqual([{ eventId: MEDINA, membership: 'definitely' }]);
    // The caliphate starts years after the battle; the Meccan period ended before it.
    expect(entry(response, ABU_BAKR).office).toEqual([]);
    expect(response.events.map((event) => event.id).sort()).toEqual(
      [MEDINAN, YEAR_THREE, STANDARD_BEARER, MEDINA].sort(),
    );
  });

  it('keeps every life’s status and roles as the engine has them with the extra events', async () => {
    const response = await ask(`event:${UHUD}`);
    const expected = engineOf(world).crossSection({ kind: 'event', eventId: UHUD }, LIVES);
    response.entries.forEach((item, index) => {
      expect(item.status).toBe(expected[index]?.status);
      expect(item.roles.map((role) => role.role)).toEqual(expected[index]?.roles);
    });
  });
});

const MIDDLE = '-42480000000';

describe('date cursors', () => {
  const BEFORE_UHUD = '-42450000000';
  const everyone = (cursor: Cursor) =>
    engineOf(world)
      .crossSection(cursor, LIVES)
      .map((item) => item.status);

  it('reads an instant like the engine: no roles, a status for each, offices and eras by membership', async () => {
    const response = await ask(`date:${BEFORE_UHUD}`);
    const expected = everyone({ kind: 'instant', at: parseRational(BEFORE_UHUD) });
    expect(response.entries.map((item) => item.status)).toEqual(expected);
    expect(expected).toEqual(['alive', 'alive', 'alive', 'alive']);
    expect(response.entries.every((item) => item.roles.length === 0)).toBe(true);
    expect(entry(response, ALI).era).toEqual([
      { eventId: MEDINAN, membership: 'definitely' },
      { eventId: YEAR_THREE, membership: 'possibly' },
    ]);
    // The standard-bearer's office starts in Shawwāl, which is after this instant.
    expect(entry(response, ALI).office).toEqual([]);
    expect(response.at).toBe(`date:${BEFORE_UHUD}`);
  });

  it('reads a half-open span: a life that dies in it ends during it', async () => {
    const response = await ask(`date:${YEAR_3.lower}..${YEAR_3.upper}`);
    const expected = everyone({
      kind: 'span',
      from: parseRational(YEAR_3.lower),
      to: parseRational(YEAR_3.upper),
    });
    expect(response.entries.map((item) => item.status)).toEqual(expected);
    expect(entry(response, HAMZAH).status).toBe('ends_during');
    expect(entry(response, ALI).office).toEqual([
      { eventId: STANDARD_BEARER, membership: 'possibly' },
    ]);
    expect(entry(response, ALI).residence).toEqual([{ eventId: MEDINA, membership: 'definitely' }]);
    expect(entry(response, ALI).era).toEqual([
      { eventId: MEDINAN, membership: 'definitely' },
      { eventId: YEAR_THREE, membership: 'possibly' },
    ]);
    expect(response.at).toBe(`date:${YEAR_3.lower}..${YEAR_3.upper}`);
  });

  it('reads ages in the chosen year type from the same seconds', async () => {
    const lunar = await ask(`date:${BEFORE_UHUD}`);
    const solar = await ask(`date:${BEFORE_UHUD}`, { ages: 'solar' });
    expect(entry(solar, ABU_BAKR).age?.seconds).toEqual(entry(lunar, ABU_BAKR).age?.seconds);
    expect(entry(solar, ABU_BAKR).age?.years).not.toEqual(entry(lunar, ABU_BAKR).age?.years);
    expect(entry(solar, ABU_BAKR).status).toBe(entry(lunar, ABU_BAKR).status);
  });

  it('keeps a membership that is not decided "possibly", and drops one that is "not"', async () => {
    // The day after the Hijra, the Meccan period has ended and the caliphate has not begun.
    const response = await ask(`date:${HIJRA_DAY.upper}`);
    const eras = entry(response, ALI).era.map((item) => item.eventId);
    expect(eras).not.toContain(MECCAN);
    expect(eras).toContain(MEDINAN);
    // On the first moment of the day, the Medinan period may or may not have begun.
    const onTheDay = await ask(`date:${HIJRA_DAY.lower}`);
    expect(entry(onTheDay, ALI).era).toContainEqual({ eventId: MEDINAN, membership: 'possibly' });
    expect(entry(response, ABU_BAKR).office).toEqual([]);
  });
});

describe('the nearest events when nothing is on the line', () => {
  const nearest = async (at: string, entities = [ABU_BAKR, ALI]) => {
    const response = await ask(at, { entities });
    return {
      above: response.nearest?.above?.id ?? null,
      below: response.nearest?.below?.id ?? null,
      response,
    };
  };

  it('finds the closest event above and below an instant between two events', async () => {
    const { above, below, response } = await nearest(`date:${MIDDLE}`, [ABU_BAKR]);
    expect(above).toBe(HIJRA);
    expect(below).toBe(UHUD);
    expect(response.nearest?.above?.displayClass).toBe('event');
    expect(response.nearest?.below?.title).toBe('Battle of Uḥud');
    // The nearest events are the lives' own events, not periods or offices.
    expect(response.events).not.toContainEqual(expect.objectContaining({ id: HIJRA }));
  });

  it('breaks a tie by event id: the later one above, the earlier one below', async () => {
    const both = await nearest(`date:${MIDDLE}`);
    expect(both.above).toBe(EMIGRATION);
    const [early] = [HIJRA, EMIGRATION].sort();
    expect(both.above).not.toBe(early);
  });

  it('has only one side when the cursor is before every event or after them all', async () => {
    expect(await nearest('date:-42600000000')).toMatchObject({ above: null, below: HIJRA });
    expect(await nearest('date:-42100000000')).toMatchObject({ above: DEATH, below: null });
  });

  it('is null when an event of the lives may be on the instant or in the span', async () => {
    expect((await nearest('date:-42436000000')).response.nearest).toBeNull();
    expect((await nearest(`date:${YEAR_3.lower}..${YEAR_3.upper}`)).response.nearest).toBeNull();
  });

  it('is null for an event cursor, which is on the line itself', async () => {
    expect((await nearest(`event:${UHUD}`)).response.nearest).toBeNull();
  });

  it('only counts the selected lives’ events', async () => {
    // The Prophet takes part in none of the dated events but Uḥud.
    const { above, below } = await nearest(`date:${MIDDLE}`, [PROPHET]);
    expect(above).toBeNull();
    expect(below).toBe(UHUD);
  });
});

describe('what the request may be', () => {
  const parse = (query: Record<string, string>) => crossSectionQuerySchema.safeParse(query);

  it('parses event, instant, and span cursors', () => {
    const base = { entities: id(1) };
    expect(parse({ ...base, at: `event:${UHUD}` }).data?.at).toEqual({
      kind: 'event',
      eventId: UHUD,
    });
    expect(parse({ ...base, at: 'date:-42436000000' }).data?.at).toEqual({
      kind: 'instant',
      at: '-42436000000',
    });
    expect(parse({ ...base, at: 'date:-5..10' }).data?.at).toEqual({
      kind: 'span',
      from: '-5',
      to: '10',
    });
    expect(parse({ ...base, at: 'date:0.5..1.5' }).data?.at).toMatchObject({ kind: 'span' });
  });

  it('refuses a cursor that is not an event, an instant, or a span that starts before it ends', () => {
    const base = { entities: id(1) };
    for (const at of [
      '',
      'event:',
      'event:not-an-id',
      'date:',
      'date:5 AH',
      'date:01',
      'date:1.50',
      'date:5..5',
      'date:6..5',
      'date:1..',
      'date:..2',
      'date:1..2..3',
      `place:${UHUD}`,
    ]) {
      expect(parse({ ...base, at }).success, at).toBe(false);
    }
    expect(parse({ ...base }).success).toBe(false);
  });

  it('defaults ages to lunar and accepts solar only otherwise', () => {
    const base = { entities: id(1), at: 'date:0' };
    expect(parse(base).data?.ages).toBe('lunar');
    expect(parse({ ...base, ages: 'solar' }).data?.ages).toBe('solar');
    expect(parse({ ...base, ages: 'sidereal' }).success).toBe(false);
  });

  it('takes the life list the way the comparison does', () => {
    expect(entityListSchema.safeParse(`${id(1)},${id(1)}`).data).toEqual([id(1)]);
    expect(parse({ entities: '', at: 'date:0' }).success).toBe(false);
  });
});

describe('what is not in the release', () => {
  it('is not found for a life or an event the release does not pin', async () => {
    const missing = id(999);
    await expect(ask('date:0', { entities: [missing] })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(ask(`event:${missing}`)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('says "possibly", with nothing known, for a life the release has not placed', async () => {
    const { deps, release } = scenario;
    const lifespan = world.entities.find((candidate) => candidate.id === ALI)?.lifespanEventId;
    const unplaced: Scenario['deps'] = {
      ...deps,
      repos: {
        ...deps.repos,
        timing: {
          ...deps.repos.timing,
          resolved: async (...args) =>
            (await deps.repos.timing.resolved(...args)).filter(
              (event) => event.eventId !== lifespan,
            ),
        },
      },
    };
    const response = crossSectionResponseSchema.parse(
      await getCrossSection(unplaced, release, {
        entities: [ALI, ABU_BAKR],
        at: { kind: 'event', eventId: UHUD },
        ages: 'lunar',
      }),
    );
    expect(entry(response, ALI)).toMatchObject({
      status: 'possibly',
      age: null,
      known: { bornByStart: false, aliveAtStart: false },
    });
    expect(entry(response, ALI).roles.map((role) => role.role)).toEqual(['combatant']);
    expect(entry(response, ABU_BAKR).status).toBe('alive');
  });
});
