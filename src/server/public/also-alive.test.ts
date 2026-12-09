import { beforeAll, describe, expect, it } from 'vitest';

import { fixtures } from '@/shared/fixtures';

import { ALSO_ALIVE_SHOWN, getAlsoAlive } from './also-alive';
import { getCrossSection } from './cross-section';
import type { ListedLife } from './lives';
import { createScenarioFrom } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

const uhud = fixtures.find((candidate) => candidate.id === 'worked-uhud');
if (uhud === undefined) {
  throw new Error('no fixture worked-uhud');
}
const UHUD = uhud.input.events.find((event) => event.version.title === 'Battle of Uḥud')?.id ?? '';

const listed = (life: (typeof uhud.input.entities)[number]): ListedLife => ({
  id: life.id,
  name: life.version.displayName,
  arabic: undefined,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 0,
  lifespan: null,
  aliases: [],
});
const LIVES = uhud.input.entities.map(listed);

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenarioFrom(uhud.input);
});

const alsoAlive = (lifeId: string, candidates = LIVES, eventId = UHUD) =>
  getAlsoAlive(scenario.deps, scenario.release, { eventId, lifeId, candidates });

describe('Also alive then', () => {
  it('names lives other than the one being read, as the cross-section has them alive', async () => {
    const [first] = LIVES;
    const read = first?.id ?? '';
    const named = await alsoAlive(read);
    expect(named.length).toBeGreaterThan(0);
    expect(named.length).toBeLessThanOrEqual(ALSO_ALIVE_SHOWN);
    expect(named.map((life) => life.id)).not.toContain(read);
    // Each is a life the engine entails was alive at the event.
    const { entries } = await getCrossSection(scenario.deps, scenario.release, {
      entities: named.map((life) => life.id),
      at: { kind: 'event', eventId: UHUD },
      ages: 'lunar',
    });
    expect(entries.every((entry) => entry.status === 'alive')).toBe(true);
  });

  it('keeps the order of the candidates and stops at three', async () => {
    const named = await alsoAlive('not-a-candidate');
    const order = LIVES.map((life) => life.id);
    const indexes = named.map((life) => order.indexOf(life.id));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(named.length).toBeLessThanOrEqual(ALSO_ALIVE_SHOWN);
  });

  it('names no one when the life is the only candidate', async () => {
    const [only] = LIVES;
    expect(await alsoAlive(only?.id ?? '', only === undefined ? [] : [only])).toEqual([]);
  });
});
