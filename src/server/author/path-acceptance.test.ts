import { describe, expect, it } from 'vitest';

import { publish } from '@/server/release/publish';
import { endpointDateAt, instant } from '@/server/release/testing/rules';
import type { TableRow } from '@/server/repo';
import { saveEdit } from '@/server/workspace';
import {
  accountOf,
  beforeRule,
  createEntityOp,
  createEventOp,
  id,
  participationOp,
  saveComparisonOp,
  saveRuleOp,
  textNode,
} from '@/server/workspace/testing/builders';
import type { Operation, ReadingPathItem } from '@/shared/model';

import { pathTimingFrom } from './bounds';
import { createImportWorld } from './import/testing/import-world';
import { loadOverviewFrom } from './overview';
import { readingPathItemOfRow } from './paths';

/**
 * M31's acceptance: "The author builds 'The road to Badr', marks it ready, and publishes a
 * release that pins the path and its items." The path is read as ʿAlī, one step is read as Abū
 * Bakr, and two steps have notes. The order of the steps adds no timing rule.
 */
const [ALI, ALI_LIFE, ABU_BAKR, ABU_BAKR_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR] = [id(10), id(11)] as const;
const PATH = id(50);
const [BIRTH, TO_MEDINA, AT_BADR] = [id(60), id(61), id(62)] as const;
const COMPARISON = id(90);

const note = (words: string) => accountOf(textNode(words));

/** One step of the road, by its id. */
const STEPS: Readonly<Record<string, Omit<ReadingPathItem, 'itemId' | 'position'>>> = {
  [BIRTH]: {
    eventId: ALI_LIFE,
    endpoint: 'start',
    narrative: note('Born in Mecca.'),
    perspectiveEntityId: null,
  },
  [TO_MEDINA]: { eventId: HIJRA, endpoint: null, narrative: null, perspectiveEntityId: null },
  [AT_BADR]: {
    eventId: BADR,
    endpoint: null,
    narrative: note('Where the two armies met.'),
    perspectiveEntityId: ABU_BAKR,
  },
};

function stepOf(itemId: string) {
  const step = STEPS[itemId];
  if (step === undefined) {
    throw new Error(`No step ${itemId}`);
  }
  return step;
}

/** The road to Badr, in the order given: ʿAlī's birth, the Hijra, and the battle. */
function road(order: readonly string[], summary = 'How it came to Badr'): Operation {
  return {
    op: 'save_reading_path',
    pathId: PATH,
    ...(order.includes(BIRTH) ? { slug: 'the-road-to-badr' } : {}),
    version: { title: 'The road to Badr', summary, perspectiveEntityId: ALI },
    items: order.map((itemId, position) => ({ ...stepOf(itemId), itemId, position })),
  };
}

const ready = (type: 'entity' | 'event' | 'reading_path' | 'featured_comparison', itemId: string) =>
  ({ op: 'set_readiness', type, id: itemId, readiness: 'ready' }) as const;

async function setup() {
  const { world, workspace, repos } = createImportWorld();
  const edit = (operations: Operation[]) =>
    saveEdit(workspace.deps, { summary: 'Edit', operations });
  await edit([
    createEntityOp(ALI, ALI_LIFE, 'ali', 'ʿAlī'),
    createEntityOp(ABU_BAKR, ABU_BAKR_LIFE, 'abu-bakr', 'Abū Bakr'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'The Battle of Badr'),
    participationOp(id(70), ALI, BADR, 'participant'),
    participationOp(id(71), ABU_BAKR, HIJRA, 'participant'),
    saveRuleOp(id(80), beforeRule(HIJRA, BADR)),
  ]);
  return { world, workspace, repos, edit };
}

describe('building “The road to Badr” and publishing it', () => {
  it('saves the path with its perspective, its override and its notes, as a draft', async () => {
    const { workspace, edit } = await setup();
    await edit([road([BIRTH, TO_MEDINA, AT_BADR]), saveComparisonOp(COMPARISON, [ALI, ABU_BAKR])]);

    expect(workspace.rows('reading_paths')).toMatchObject([
      { id: PATH, slug: 'the-road-to-badr', readiness: 'draft' },
    ]);
    expect(workspace.rows('reading_path_versions')[0]).toMatchObject({
      title: 'The road to Badr',
      perspective_entity_id: ALI,
    });
    const items = (
      workspace.rows('reading_path_items') as unknown as TableRow<'reading_path_items'>[]
    )
      .map(readingPathItemOfRow)
      .sort((a, b) => a.position - b.position);
    expect(items.map((item) => [item.itemId, item.position, item.endpoint])).toEqual([
      [BIRTH, 0, 'start'],
      [TO_MEDINA, 1, null],
      [AT_BADR, 2, null],
    ]);
    // One step is read as someone else; the others as the path's own.
    expect(items.map((item) => item.perspectiveEntityId)).toEqual([null, null, ABU_BAKR]);
    expect(items.map((item) => item.narrative !== null)).toEqual([true, false, true]);
  });

  it('refuses to publish a ready path that names an event that is not ready, then publishes it', async () => {
    const { world, repos, edit } = await setup();
    await edit([road([BIRTH, TO_MEDINA, AT_BADR]), saveComparisonOp(COMPARISON, [ALI, ABU_BAKR])]);
    await edit([ready('reading_path', PATH), ready('featured_comparison', COMPARISON)]);

    // The draft entities and events the ready path points at are on the attention list.
    const early = await loadOverviewFrom(repos);
    expect(
      early.attention.filter((item) => item.kind === 'draft_link').map((i) => i.title),
    ).toEqual(expect.arrayContaining(['The Hijra', 'The Battle of Badr']));
    expect(await publish(world.publishDeps, { notes: null })).toMatchObject({ status: 'blocked' });
    expect(world.siteState.current_release_id).toBeNull();

    await edit([
      ready('entity', ALI),
      ready('entity', ABU_BAKR),
      ready('event', HIJRA),
      ready('event', BADR),
    ]);
    const outcome = await publish(world.publishDeps, { notes: 'The road to Badr' });
    expect(outcome).toMatchObject({ status: 'published', number: 1 });

    // The release pins the path and the comparison at the revisions the author published.
    const pinned = world.items.filter((row) =>
      ['reading_path', 'featured_comparison'].includes(row.item_type),
    );
    expect(pinned.map((row) => [row.item_type, row.item_id, row.revision]).sort()).toEqual([
      ['featured_comparison', COMPARISON, 1],
      ['reading_path', PATH, 1],
    ]);
  });

  it('keeps the published steps as they were when the author reorders the path afterwards', async () => {
    const { world, workspace, repos, edit } = await setup();
    await edit([road([BIRTH, TO_MEDINA, AT_BADR])]);
    await edit([
      ready('reading_path', PATH),
      ready('entity', ALI),
      ready('entity', ABU_BAKR),
      ready('event', HIJRA),
      ready('event', BADR),
    ]);
    expect(await publish(world.publishDeps, { notes: null })).toMatchObject({
      status: 'published',
    });
    const rulesBefore = workspace.rows('timing_rules').length;

    // Badr first, then the Hijra: reordered, not re-created.
    await edit([road([AT_BADR, TO_MEDINA, BIRTH])]);
    expect(workspace.rows('timing_rules')).toHaveLength(rulesBefore);

    const stepsAt = (revision: number) =>
      workspace
        .rows('reading_path_items')
        .filter((row) => row.revision === revision)
        .sort((a, b) => Number(a.position) - Number(b.position));
    expect(stepsAt(2).map((row) => row.item_id)).toEqual([AT_BADR, TO_MEDINA, BIRTH]);
    expect(stepsAt(2).map((row) => row.position)).toEqual([0, 1, 2]);
    // The notes and the override moved with their steps.
    expect(stepsAt(2)[0]?.perspective_entity_id).toBe(ABU_BAKR);
    expect(stepsAt(2)[2]?.narrative).not.toBeNull();

    // The live release still pins revision 1, in its original order.
    const pin = world.items.find((row) => row.item_type === 'reading_path');
    expect(pin).toMatchObject({ item_id: PATH, revision: 1 });
    expect(stepsAt(pin?.revision ?? 0).map((row) => row.item_id)).toEqual([
      BIRTH,
      TO_MEDINA,
      AT_BADR,
    ]);

    // The overview says what changed since the release, in words.
    const overview = await loadOverviewFrom(repos);
    expect(overview.changes.items).toContainEqual(
      expect.objectContaining({
        type: 'reading_path',
        detail: expect.stringContaining('reordered') as string,
      }),
    );
  });

  it('dates the steps from the next release, and never from the order of the path', async () => {
    const { world, edit } = await setup();
    await edit([
      saveRuleOp(
        id(81),
        endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('-42538000000')),
      ),
      ready('entity', ALI),
      ready('event', HIJRA),
      ready('event', BADR),
      road([AT_BADR, TO_MEDINA, BIRTH]),
    ]);
    const timing = await pathTimingFrom(world.deps.repos);
    expect(timing.status).toBe('available');
    if (timing.status !== 'available') {
      return;
    }
    const windows = new Map(timing.events.map((event) => [event.eventId, event]));
    // The Hijra is dated by its own rule, and Badr only by the author's rule that it came after.
    expect(windows.get(HIJRA)?.start).toMatchObject({
      lower: '-42538000000',
      upper: '-42538000000',
    });
    expect(windows.get(BADR)?.start.lower).toBe('-42538000000');
    // The path is draft and puts Badr first; none of that is in the timing.
    expect(windows.has(ALI_LIFE)).toBe(true);
  });
});
