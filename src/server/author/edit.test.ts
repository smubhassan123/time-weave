import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStageTimer } from '@/server/helpers/stage-timer';
import { checkWorkspace } from '@/server/release';
import type * as Release from '@/server/release';
import { endpointDateAt, span } from '@/server/release/testing/rules';
import {
  beforeRule,
  createEntityOp,
  createEventOp,
  id,
  participationOp,
  saveRuleOp,
} from '@/server/workspace/testing/builders';
import type { Operation } from '@/shared/model';

import { boundsFrom } from './bounds';
import { saveEditFrom, saveEditWithoutCheck } from './edit';
import { eventOrderFrom } from './event-order';
import { createImportWorld } from './import/testing/import-world';

// Every whole-workspace plan that runs, counted, so a test can say how many a save made.
const plans = vi.hoisted(() => ({ made: 0 }));
vi.mock('@/server/release', async (importOriginal) => {
  const release = await importOriginal<typeof Release>();
  return {
    ...release,
    planRelease: (...args: Parameters<typeof release.planRelease>) => {
      plans.made += 1;
      return release.planRelease(...args);
    },
  };
});

const [ALI, ALI_LIFE] = [id(1), id(2)] as const;
const [HIJRA, BADR, RULE] = [id(10), id(11), id(20)] as const;
const YEAR = 365 * 86_400;

/** Ali, the Hijra and Badr, all ready, with the Hijra dated. */
async function setup() {
  const world = createImportWorld();
  const ready: Operation[] = [
    { op: 'set_readiness', type: 'entity', id: ALI, readiness: 'ready' },
    { op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'ready' },
    { op: 'set_readiness', type: 'event', id: BADR, readiness: 'ready' },
  ];
  await saveEditWithoutCheck(world.repos, {
    summary: 'Create',
    operations: [
      createEntityOp(ALI, ALI_LIFE, 'ali', 'Ali'),
      createEventOp(HIJRA),
      createEventOp(BADR, 'badr', 'Badr'),
    ],
  });
  await saveEditWithoutCheck(world.repos, {
    summary: 'Relate and mark ready',
    operations: [
      participationOp(id(30), ALI, HIJRA),
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
      ...ready,
    ],
  });
  return world;
}

beforeEach(() => {
  plans.made = 0;
});

describe('saving an edit without the check', () => {
  it('writes the edit and runs no plan', async () => {
    const { repos, workspace } = await setup();
    const saved = await saveEditWithoutCheck(repos, {
      summary: 'Back to draft',
      operations: [{ op: 'set_readiness', type: 'event', id: BADR, readiness: 'draft' }],
    });

    expect(saved).not.toHaveProperty('check');
    expect(saved.edit.readinessChanges).toEqual([
      { type: 'event', id: BADR, from: 'ready', to: 'draft' },
    ]);
    expect(workspace.rows('events').find((row) => row.id === BADR)?.readiness).toBe('draft');
    expect(plans.made).toBe(0);
  });
});

describe('saving an edit with the check', () => {
  const dateTheHijra: Operation[] = [
    saveRuleOp(
      id(21),
      endpointDateAt(
        { eventId: HIJRA, endpoint: 'start' },
        span(String(622 * YEAR), String(623 * YEAR)),
      ),
    ),
  ];

  it('answers with the check from one plan', async () => {
    const { repos } = await setup();
    const response = await saveEditFrom(repos, { summary: 'Date it', operations: dateTheHijra });

    expect(plans.made).toBe(1);
    expect(response.check).toEqual(await checkWorkspace(repos));
    expect(response).not.toHaveProperty('bounds');
    expect(response).not.toHaveProperty('order');
  });

  it("answers with the open event's order too, from the same plan, equal to what eventOrderFrom says", async () => {
    const { repos } = await setup();
    const response = await saveEditFrom(
      repos,
      { summary: 'Date it', operations: dateTheHijra },
      { order: { eventId: HIJRA } },
    );

    // One plan made the check and the order.
    expect(plans.made).toBe(1);
    expect(response.check.status).toBe('consistent');
    expect(response).not.toHaveProperty('bounds');
    expect(response.order).toMatchObject({ status: 'available' });
    expect(response.order).toEqual(await eventOrderFrom(repos, { eventId: HIJRA }));
  });

  it('says so when the saved data stops the plan: the order is unavailable, the save stands', async () => {
    const { repos } = await setup();
    const response = await saveEditFrom(
      repos,
      {
        summary: 'Draft the Badr',
        operations: [{ op: 'set_readiness', type: 'event', id: BADR, readiness: 'draft' }],
      },
      { order: { eventId: HIJRA } },
    );
    expect(plans.made).toBe(1);
    expect(response.order).toEqual({ status: 'unavailable', reason: 'validation' });
  });

  it("answers with the open event's bounds too, from the same plan, equal to what boundsFrom says", async () => {
    const { repos } = await setup();
    const response = await saveEditFrom(
      repos,
      { summary: 'Date it', operations: dateTheHijra },
      { bounds: { eventId: HIJRA } },
    );

    // One plan made the check and the bounds.
    expect(plans.made).toBe(1);
    expect(response.check.status).toBe('consistent');
    expect(response.bounds).toMatchObject({ status: 'available' });
    expect(response.bounds).toEqual(await boundsFrom(repos, { eventId: HIJRA }));
    expect(response.bounds).not.toEqual({ status: 'available', dates: null, age: null });
  });

  it('words the age of the named entity at the event, as boundsFrom does', async () => {
    const { repos } = await setup();
    const born = saveRuleOp(
      id(22),
      endpointDateAt(
        { eventId: ALI_LIFE, endpoint: 'start' },
        span(String(600 * YEAR), String(601 * YEAR)),
      ),
    );
    const response = await saveEditFrom(
      repos,
      { summary: 'Born', operations: [...dateTheHijra, born] },
      { bounds: { eventId: HIJRA, entityId: ALI } },
    );
    expect(plans.made).toBe(1);
    expect(response.bounds).toEqual(await boundsFrom(repos, { eventId: HIJRA, entityId: ALI }));
    expect(response.bounds).toMatchObject({
      status: 'available',
      age: { lunar: expect.any(String) as string },
    });
  });

  it('says so when the saved data stops the plan: the bounds are unavailable, the save stands', async () => {
    const { repos, workspace } = await setup();
    const response = await saveEditFrom(
      repos,
      {
        summary: 'Draft the Badr',
        operations: [{ op: 'set_readiness', type: 'event', id: BADR, readiness: 'draft' }],
      },
      { bounds: { eventId: HIJRA } },
    );
    expect(plans.made).toBe(1);
    expect(response.check.status).toBe('invalid');
    expect(response.bounds).toEqual({ status: 'unavailable', reason: 'validation' });
    expect(workspace.rows('events').find((row) => row.id === BADR)?.readiness).toBe('draft');
  });

  it('records the save and the plan stages on the timer it is given', async () => {
    const { repos } = await setup();
    const timer = createStageTimer();
    await saveEditFrom(repos, { summary: 'Date it', operations: dateTheHijra }, { timer });
    expect(Object.keys(timer.timings().stages)).toEqual(
      expect.arrayContaining(['save', 'manifest', 'solve']),
    );
  });
});
