import { beforeAll, describe, expect, it } from 'vitest';

import { getCompare } from './compare';
import { ABU_BAKR, ALI, BADR, BIG, CAROL, HIJRA, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const compare = (entities: string[], eventId?: string) =>
  getCompare(scenario.deps, scenario.release, { entities, eventId });

describe('compare with…', () => {
  it('lists the lives in view in lane order, with their names', async () => {
    const result = await compare([ALI, CAROL]);
    expect(result.inView.map((life) => [life.id, life.name])).toEqual([
      [ALI, 'Ali'],
      [CAROL, 'Carol'],
    ]);
    expect(result.event).toBeNull();
    expect(result.fromEvent).toEqual({ choices: [], more: 0 });
  });

  it('lists who took part in the event the reader was at, with what each did, without the lives in view', async () => {
    const result = await compare([ALI], HIJRA);
    expect(result.event).toMatchObject({ id: HIJRA });
    expect(result.fromEvent.choices.map((choice) => [choice.id, choice.role])).toEqual([
      [ABU_BAKR, 'Companion'],
    ]);
    expect(result.fromEvent.more).toBe(0);
  });

  it('says how many parts of a crowded event are not listed', async () => {
    const result = await compare([ALI], BIG);
    expect(result.fromEvent.more).toBeGreaterThan(200);
  });

  it('ranks the lives that shared the most events with the first life, without the ones in view', async () => {
    const alone = await compare([ALI]);
    expect(alone.sharedMost.name).toBe('Ali');
    expect(alone.sharedMost.choices.map((choice) => [choice.id, choice.shared])).toEqual([
      [ABU_BAKR, 2],
    ]);
    const together = await compare([ALI, ABU_BAKR]);
    expect(together.sharedMost.choices).toEqual([]);
  });

  it('knows no event that is not in the release, and refuses a life that is not', async () => {
    expect((await compare([ALI], 'no-such-event')).event).toBeNull();
    await expect(compare([ALI, BADR])).rejects.toMatchObject({ code: 'not_found' });
  });
});
