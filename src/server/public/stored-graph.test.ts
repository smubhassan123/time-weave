import { beforeAll, describe, expect, it } from 'vitest';

import { pointId } from '@/shared/timing';

import { loadQueries } from './stored-graph';
import {
  BADR,
  DAVE_LIFE,
  HIJRA,
  PERIOD,
  UNKNOWN_B,
  UNKNOWN_C,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

async function load(...eventIds: string[]) {
  const resolved = await scenario.deps.repos.timing.resolved(scenario.release, eventIds);
  return loadQueries(scenario.deps, scenario.release, [
    ...new Set(resolved.map((event) => event.componentResultId)),
  ]);
}
const start = (id: string) => pointId(id, 'start');

describe('queries over the stored graphs', () => {
  it('answer from the release’s own solve, without solving anything', async () => {
    const { queries } = await load(HIJRA, BADR);
    expect(queries.order(start(HIJRA), start(BADR))).toBe('before');
    expect(queries.order(start(BADR), start(HIJRA))).toBe('after');
    expect(queries.entails(start(HIJRA), start(BADR), true)).toBe(true);
  });

  it('keep an order the rules do not decide unknown', async () => {
    const { queries } = await load(UNKNOWN_B, UNKNOWN_C);
    expect(queries.order(start(UNKNOWN_B), start(UNKNOWN_C))).toBe('unknown');
    expect(queries.entails(start(UNKNOWN_B), start(UNKNOWN_C), false)).toBe(false);
  });

  it('know which points exist: an ongoing life has no end', async () => {
    const { hasPoint } = await load(DAVE_LIFE, BADR);
    expect(hasPoint(start(DAVE_LIFE))).toBe(true);
    expect(hasPoint(pointId(DAVE_LIFE, 'end'))).toBe(false);
    expect(hasPoint(pointId(BADR, 'end'))).toBe(true);
  });

  it('answer a membership (the Hijra is before the period) once given the release’s events', async () => {
    const resolved = await scenario.deps.repos.timing.resolved(scenario.release, [HIJRA, PERIOD]);
    const componentIds = [...new Set(resolved.map((event) => event.componentResultId))];
    const input = {
      events: [
        { id: HIJRA, kind: 'momentary' as const },
        { id: PERIOD, kind: 'duration' as const },
      ],
      entities: [],
      participations: [],
    };
    const { queries } = await loadQueries(scenario.deps, scenario.release, componentIds, input);
    expect(queries.membership({ kind: 'event', eventId: HIJRA }, PERIOD)).toBe('not');
    // Without them the engine knows no event, and refuses.
    const bare = await loadQueries(scenario.deps, scenario.release, componentIds);
    expect(() => bare.queries.membership({ kind: 'event', eventId: HIJRA }, PERIOD)).toThrow(
      RangeError,
    );
  });

  it('read only the graphs of the components asked for', async () => {
    const { hasPoint } = await load(HIJRA);
    expect(hasPoint(start(UNKNOWN_B))).toBe(false);
  });
});
