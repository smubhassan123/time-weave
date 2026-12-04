import { beforeAll, describe, expect, it } from 'vitest';

import { comparisonResponseSchema } from '@/shared/model';

import { getComparison } from './comparison';
import {
  ABU_BAKR,
  ALI,
  ALI_LIFE,
  BADR,
  CAROL,
  DAVE,
  HIJRA,
  PERIOD,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';
import { getWeave } from './weave';
import type { WeaveRequest } from './weave';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const request = (entities: string[]): WeaveRequest => ({
  entities,
  from: undefined,
  to: undefined,
  mode: 'lanes',
});
const weave = (entities: string[], pageSize?: number) =>
  getWeave(scenario.deps, scenario.release, request(entities), pageSize);

describe('the weave of some lives', () => {
  it('has the whole comparison of the selection, even when it takes several pages', async () => {
    const one = await weave([ALI, ABU_BAKR]);
    const paged = await weave([ALI, ABU_BAKR], 2);
    expect(one.comparison.nextCursor).toBeNull();
    expect(paged.comparison.nextCursor).toBeNull();
    comparisonResponseSchema.parse(paged.comparison);
    const ids = (events: { id: string }[]) => events.map((event) => event.id).sort();
    expect(ids(paged.comparison.events)).toEqual(ids(one.comparison.events));
    expect(new Set(ids(paged.comparison.events)).size).toBe(paged.comparison.events.length);
    expect(paged.comparison.participations).toHaveLength(one.comparison.participations.length);
    expect(paged.comparison.dateNotes).toEqual(one.comparison.dateNotes);
    expect(paged.comparison.periods).toEqual([{ id: PERIOD, eventId: PERIOD }]);
  });

  it('leaves each event’s timing as the comparison of the same lives gives it', async () => {
    const whole = await getComparison(scenario.deps, scenario.release, {
      ...request([ALI, ABU_BAKR]),
      cursor: undefined,
    });
    const { comparison } = await weave([ALI, ABU_BAKR]);
    expect(comparison.events).toEqual(whole.events);
    expect(comparison.events.map((event) => event.id)).toContain(HIJRA);
    expect(comparison.events.map((event) => event.id)).toContain(BADR);
  });

  it('lists the lives in the order selected with their names, and what each still has no date for', async () => {
    const { lives, release } = await weave([CAROL, ALI]);
    expect(release).toBe(1);
    expect(lives.map((life) => life.id)).toEqual([CAROL, ALI]);
    expect(lives[0]).toMatchObject({ name: 'Carol', arabic: undefined, isOngoing: false });
    // Carol takes part in four events the release has no calendar bound for; Ali in none.
    expect(lives.map((life) => life.undated)).toEqual([4, 0]);
  });

  it('lists the undated events by title, with what the lives did in them, and never a lifespan', async () => {
    const { undated } = await weave([CAROL, ALI]);
    expect(undated.events.map((event) => event.title)).toEqual([
      'Undated 14',
      'Undated 15',
      'Undated 16',
      'Undated 17',
    ]);
    expect(undated.participations.map((part) => [part.entityId, part.roleLabel])).toEqual(
      Array(4).fill([CAROL, 'Participant']),
    );
    expect((await weave([ALI])).undated).toEqual({ events: [], participations: [] });
  });

  it('gives a life no years where the release has no date for it', async () => {
    const { lives } = await weave([CAROL]);
    expect(lives[0]?.lifespan).toBeNull();
  });

  it('knows an ongoing life, which has no end to draw', async () => {
    const { lives } = await weave([DAVE]);
    expect(lives).toEqual([expect.objectContaining({ id: DAVE, isOngoing: true })]);
  });

  it('is not found for a life the release does not pin', async () => {
    await expect(weave([ALI, ALI_LIFE])).rejects.toMatchObject({ code: 'not_found' });
  });
});
