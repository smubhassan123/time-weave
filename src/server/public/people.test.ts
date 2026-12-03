import { beforeAll, describe, expect, it } from 'vitest';

import { PARTICIPANT_PAGE_SIZE } from '@/shared/model';

import { getEventPeople } from './people';
import { ABU_BAKR, ALI, BADR, BIG, CAROL, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const people = (eventId: string, life?: string) =>
  getEventPeople(scenario.deps, scenario.release, eventId, life);

describe('everyone in an event', () => {
  it('has the event, how its cast is made up, and the first page of everyone in it', async () => {
    const found = await people(BADR);
    expect(found.event).toEqual({ id: BADR, title: 'The Battle of Badr' });
    expect(found.life).toBeNull();
    expect(found.participants.total).toBe(3);
    expect(found.composition.roles.map((role) => role.role)).toEqual([
      'companion',
      'witness',
      'combatant',
    ]);
    expect(found.participants.entities.map((entity) => entity.name).sort()).toEqual([
      'Abu Bakr',
      'Ali',
    ]);
  });

  it('lists everyone, the life in view included, a page at a time', async () => {
    const found = await people(BIG, ALI);
    expect(found.participants.total).toBe(301);
    expect(found.participants.items).toHaveLength(PARTICIPANT_PAGE_SIZE);
    expect(found.participants.nextCursor).not.toBeNull();
    expect(found.composition).toMatchObject({ people: 300, groups: 1 });
  });

  it('puts the life in view when it takes part in the event', async () => {
    expect((await people(BADR, ALI)).life).toMatchObject({ id: ALI, name: 'Ali' });
    expect((await people(BADR, ABU_BAKR)).life).toMatchObject({ id: ABU_BAKR });
  });

  it('puts no life in view when it takes no part in the event', async () => {
    expect((await people(BADR, CAROL)).life).toBeNull();
  });

  it('has the years of the event, in both calendars', async () => {
    expect((await people(BADR)).dates).not.toBeNull();
  });

  it('is not found when the release does not pin the event', async () => {
    await expect(people(CAROL)).rejects.toMatchObject({ code: 'not_found' });
  });
});
