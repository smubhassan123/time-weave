import { beforeAll, describe, expect, it } from 'vitest';

import { orderResponseSchema } from '@/shared/model';

import { getOrder } from './order';
import {
  BADR,
  BIG,
  DAVE_LIFE,
  HIJRA,
  PHASE,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const order = async (a: string, b: string) =>
  orderResponseSchema.parse(await getOrder(scenario.deps, scenario.release, a, b));

describe('the order of two endpoints', () => {
  it('is what the rules between two events of one component entail', async () => {
    expect((await order(`${HIJRA}.start`, `${BADR}.start`)).answer).toBe('before');
    expect((await order(`${BADR}.start`, `${HIJRA}.start`)).answer).toBe('after');
    // The phase starts no later than Badr (not strictly): it can be equal, so not 'before'.
    expect((await order(`${PHASE}.start`, `${BADR}.start`)).answer).not.toBe('after');
  });

  it('echoes the release and the endpoints it was asked about', async () => {
    expect(await order(`${HIJRA}.start`, `${BADR}.end`)).toMatchObject({
      release: 1,
      a: `${HIJRA}.start`,
      b: `${BADR}.end`,
    });
  });

  it('is unknown for events the rules leave unordered', async () => {
    expect((await order(`${UNKNOWN_B}.start`, `${UNKNOWN_C}.start`)).answer).toBe('unknown');
    expect((await order(`${UNKNOWN_A}.start`, `${UNKNOWN_B}.start`)).answer).toBe('before');
  });

  it('compares events of different components only by their calendar windows', async () => {
    // The Hijra is dated 100 and the big battle 500, in components of their own.
    expect((await order(`${HIJRA}.start`, `${BIG}.start`)).answer).toBe('before');
    // An undated event cannot be placed against a dated one.
    expect((await order(`${UNKNOWN_A}.start`, `${BIG}.start`)).answer).toBe('unknown');
  });

  it('is not found when an event is not in the release', async () => {
    const missing = '00000000-0000-4000-8000-0000000000ee';
    await expect(
      getOrder(scenario.deps, scenario.release, `${missing}.start`, `${BADR}.start`),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is unprocessable for the end of a life that is still going on', async () => {
    await expect(
      getOrder(scenario.deps, scenario.release, `${DAVE_LIFE}.end`, `${BADR}.start`),
    ).rejects.toMatchObject({ code: 'unprocessable' });
    expect((await order(`${DAVE_LIFE}.start`, `${BADR}.start`)).answer).toBe('unknown');
  });
});
