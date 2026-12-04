import { describe, expect, it } from 'vitest';

import type { Repositories } from '@/server/repo';
import { saveEdit } from '@/server/workspace';
import {
  accountOf,
  createEntityOp,
  createEventOp,
  id,
  participationOp,
  saveComparisonOp,
  textNode,
} from '@/server/workspace/testing/builders';
import type { Operation } from '@/shared/model';

import { createImportWorld } from './import/testing/import-world';
import { listPathsFrom, loadComparisonEditor, loadPathEditor } from './paths';
import type { PathPageRepos } from './paths';

const [ALI, ALI_LIFE, HIJRA, BADR] = [id(1), id(2), id(3), id(4)] as const;
const PATH = id(50);
const [STEP_A, STEP_B] = [id(60), id(61)] as const;
const COMPARISON = id(90);

const step = (
  itemId: string,
  eventId: string,
  position: number,
  endpoint: 'start' | 'end' | null,
) => ({
  itemId,
  position,
  eventId,
  endpoint,
  narrative: null,
  perspectiveEntityId: null,
});

const savePath = (title = 'The road to Badr', slug?: string): Operation => ({
  op: 'save_reading_path',
  pathId: PATH,
  ...(slug === undefined ? {} : { slug }),
  version: { title, summary: 'How it came to Badr', perspectiveEntityId: ALI },
  items: [step(STEP_B, BADR, 1, null), step(STEP_A, HIJRA, 0, null)],
});

/** The workspace's repositories (read and write), with the editor's working copies taken from its rows. */
async function setup() {
  const { workspace, repos, world } = createImportWorld();
  const edit = (operations: Operation[]) =>
    saveEdit(workspace.deps, { summary: 'Edit', operations });
  await edit([
    createEntityOp(ALI, ALI_LIFE, 'ali', 'ʿAlī'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
    {
      ...participationOp(id(70), ALI, BADR, 'leader'),
      version: {
        ...participationOp(id(70), ALI, BADR, 'leader').version,
        headline: 'Opened the fighting',
        narrative: accountOf(textNode('He stood in the front line.')),
      },
    },
  ]);
  const paths = {
    ...repos,
    workingCopies: {
      get: (targetType: string, targetId: string, field: string) =>
        Promise.resolve(
          (world.tables.rich_text_working_copies ?? []).find(
            (row) =>
              row.target_type === targetType && row.target_id === targetId && row.field === field,
          ) ?? null,
        ),
    },
  } as unknown as PathPageRepos & Repositories;
  return { workspace, world, edit, repos: paths };
}

describe('the list of paths and featured comparisons', () => {
  it('lists each that is not archived by title, with its steps and lives', async () => {
    const { edit, repos } = await setup();
    await edit([
      savePath('The road to Badr', 'the-road-to-badr'),
      saveComparisonOp(COMPARISON, [ALI], 'one-life'),
      saveComparisonOp(id(91), [ALI], 'gone'),
    ]);
    await edit([{ op: 'archive', type: 'featured_comparison', id: id(91) }]);

    expect(await listPathsFrom(repos)).toEqual({
      paths: [{ id: PATH, title: 'The road to Badr', readiness: 'draft', steps: 2 }],
      comparisons: [{ id: COMPARISON, title: 'Two lives', readiness: 'draft', lives: 1 }],
    });
  });
});

describe('the reading path editor', () => {
  it('offers every event, lifespans included, and what each entity does in them', async () => {
    const { repos } = await setup();
    const page = await loadPathEditor(repos, null);

    expect(page?.data).toBeNull();
    expect(
      page?.options.events.map((event) => [event.title, event.lifespanOf?.name ?? null]).sort(),
    ).toEqual(
      [
        ['Badr', null],
        ["ʿAlī's life", 'ʿAlī'],
        ['The Hijra', null],
      ].sort(),
    );
    expect(page?.options.entities.map((entity) => entity.displayName)).toEqual(['ʿAlī']);
    const lifespan = page?.options.events.find((event) => event.lifespanOf !== null);
    expect(page?.options.lifespans).toEqual([{ entityId: ALI, eventId: lifespan?.id }]);
    expect(page?.options.parts).toEqual([
      {
        eventId: BADR,
        entityId: ALI,
        roleLabel: 'leader',
        headline: 'Opened the fighting',
        text: 'He stood in the front line.',
      },
    ]);
  });

  it('loads the steps in reading order, with the note a working copy kept for one', async () => {
    const { world, edit, repos } = await setup();
    await edit([savePath('The road to Badr', 'the-road-to-badr')]);
    world.tables.rich_text_working_copies = [
      {
        target_type: 'reading_path_item',
        target_id: STEP_B,
        field: 'narrative',
        doc: accountOf(textNode('Unsaved')).doc,
        schema_version: 1,
        base_revision: 1,
      },
    ];

    const page = await loadPathEditor(repos, PATH);

    expect(page?.data).toMatchObject({
      id: PATH,
      slug: 'the-road-to-badr',
      readiness: 'draft',
      revision: 1,
      version: { title: 'The road to Badr', perspectiveEntityId: ALI },
    });
    expect(page?.data?.steps.map((entry) => entry.item.itemId)).toEqual([STEP_A, STEP_B]);
    expect(page?.data?.steps.map((entry) => entry.noteDraft !== null)).toEqual([false, true]);
  });

  it('ignores a working copy that began at another revision', async () => {
    const { world, edit, repos } = await setup();
    await edit([savePath('The road to Badr', 'the-road-to-badr')]);
    world.tables.rich_text_working_copies = [
      {
        target_type: 'reading_path_item',
        target_id: STEP_B,
        field: 'narrative',
        doc: accountOf(textNode('Old')).doc,
        schema_version: 1,
        base_revision: 7,
      },
    ];
    const page = await loadPathEditor(repos, PATH);
    expect(page?.data?.steps.every((entry) => entry.noteDraft === null)).toBe(true);
  });

  it('has no editor for a path that does not exist or is archived', async () => {
    const { edit, repos } = await setup();
    expect(await loadPathEditor(repos, id(99))).toBeNull();
    await edit([savePath('The road to Badr', 'the-road-to-badr')]);
    await edit([{ op: 'archive', type: 'reading_path', id: PATH }]);
    expect(await loadPathEditor(repos, PATH)).toBeNull();
  });
});

describe('the featured comparison editor', () => {
  it('offers the lives, and loads a comparison with its window as bounds', async () => {
    const { edit, repos } = await setup();
    const window = {
      lower: '-42521587200',
      lowerInclusive: true,
      upper: '-42400000000',
      upperInclusive: false,
    };
    const op = saveComparisonOp(COMPARISON, [ALI]);
    await edit([{ ...op, version: { ...op.version, viewWindow: window, mode: 'merged' } }]);

    const fresh = await loadComparisonEditor(repos, null);
    expect(fresh?.data).toBeNull();
    expect(fresh?.entities.map((entity) => entity.displayName)).toEqual(['ʿAlī']);

    const page = await loadComparisonEditor(repos, COMPARISON);
    expect(page?.data).toMatchObject({
      id: COMPARISON,
      slug: 'two-lives',
      revision: 1,
      version: { entityIds: [ALI], mode: 'merged', viewWindow: window },
    });
  });

  it('has no editor for one that does not exist or is archived', async () => {
    const { edit, repos } = await setup();
    expect(await loadComparisonEditor(repos, id(99))).toBeNull();
    await edit([saveComparisonOp(COMPARISON, [ALI])]);
    await edit([{ op: 'archive', type: 'featured_comparison', id: COMPARISON }]);
    expect(await loadComparisonEditor(repos, COMPARISON)).toBeNull();
  });
});
