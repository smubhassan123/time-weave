import { describe, expect, it } from 'vitest';

import { checkResponseSchema } from '@/shared/model';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { buildRelease } from './build';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';
import { instant, occurrenceDateAt, pendingDate } from './testing/rules';
import { checkWorkspace } from './workspace-check';

const [ABU_BAKR, ABU_BAKR_LIFE, ALI, ALI_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, DRAFT_EVENT] = [id(10), id(11), id(12)] as const;

/** Two people and two events with one rule: the smallest workspace with something to check. */
function smallWorld(): MemoryRelease {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(id(20), beforeRule(HIJRA, BADR));
  return world;
}

async function check(world: MemoryRelease) {
  const result = await checkWorkspace(world.deps.repos);
  // Whatever the status, the answer is what the author API promises.
  expect(checkResponseSchema.parse(result)).toEqual(result);
  return result;
}

describe('the workspace check', () => {
  it('is consistent when everything can hold', async () => {
    expect(await check(smallWorld())).toEqual({
      status: 'consistent',
      problems: [],
      contradictions: [],
      pendingRuleIds: [],
    });
  });

  it('reports a contradiction with the rules in it, and still lists the pending rules', async () => {
    const world = smallWorld();
    world.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    world.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    world.rule(id(23), pendingDate({ eventId: BADR, endpoint: 'start' }));
    const result = await check(world);

    expect(result.status).toBe('contradiction');
    expect(result.problems).toEqual([]);
    expect(result.contradictions).toHaveLength(1);
    expect(result.contradictions[0]?.rules.map((rule) => rule.id)).toEqual(
      expect.arrayContaining([id(21), id(22)]),
    );
    expect(result.contradictions[0]?.chain.steps.length).toBeGreaterThan(0);
    expect(result.pendingRuleIds).toEqual([id(23)]);
  });

  it('is invalid when the data stops a release before the engine can run, listing every problem', async () => {
    const world = smallWorld();
    world.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    world.rule(id(24), beforeRule(HIJRA, DRAFT_EVENT));
    const result = await check(world);

    expect(result.status).toBe('invalid');
    expect(result.contradictions).toEqual([]);
    expect(result.pendingRuleIds).toEqual([]);
    expect(result.problems).toEqual([
      expect.objectContaining({
        code: 'draft',
        item: { type: 'timing_rule', id: id(24) },
        refers: { type: 'event', id: DRAFT_EVENT },
      }),
    ]);
  });

  it('reports a cited source that was archived, and does not drop the citation', async () => {
    const world = smallWorld();
    world.source(id(30), 'Ibn Hisham', { archived: true });
    world.link(id(30), 'event', HIJRA);
    const result = await check(world);

    expect(result.status).toBe('invalid');
    expect(result.problems).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'event', id: HIJRA },
        refers: { type: 'source', id: id(30) },
      }),
    ]);
  });

  it('lists a pending date and calls the workspace consistent: it adds no bound and blocks nothing', async () => {
    const world = smallWorld();
    world.rule(id(23), pendingDate({ eventId: BADR, endpoint: 'start' }));
    expect(await check(world)).toMatchObject({ status: 'consistent', pendingRuleIds: [id(23)] });
  });

  it('checks what a publish would hold: a draft event and the rules on it are left out', async () => {
    const world = smallWorld();
    world.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'Unfinished'), { readiness: 'draft' });
    world.rule(id(25), occurrenceDateAt(DRAFT_EVENT, instant('0')));
    world.rule(id(26), occurrenceDateAt(DRAFT_EVENT, instant('100')));
    expect((await check(world)).status).toBe('consistent');
  });

  it('writes nothing', async () => {
    const world = smallWorld();
    await check(world);
    expect(world.log).toEqual([]);
    expect(world.releases).toEqual([]);
    expect(world.artifacts.size).toBe(0);
    expect(world.operations).toEqual([]);
  });

  it('finds what a build of the same data finds: one implementation', async () => {
    const world = smallWorld();
    world.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    world.rule(id(24), beforeRule(HIJRA, DRAFT_EVENT));
    const built = await buildRelease(world.deps, { parentReleaseId: null, notes: null });
    expect(built).toMatchObject({ status: 'blocked', reason: 'validation' });
    expect((await check(world)).problems).toEqual(built.status === 'blocked' ? built.problems : []);

    const contradictory = smallWorld();
    contradictory.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    contradictory.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    const stopped = await buildRelease(contradictory.deps, { parentReleaseId: null, notes: null });
    expect((await check(contradictory)).contradictions).toEqual(
      stopped.status === 'blocked' ? stopped.problems : [],
    );
  });
});
