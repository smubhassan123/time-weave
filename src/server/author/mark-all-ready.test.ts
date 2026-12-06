import { describe, expect, it } from 'vitest';

import { AppError } from '@/server/http';
import { saveEdit } from '@/server/workspace';
import {
  createEntityOp,
  createEventOp,
  createPassageOp,
  id,
  saveComparisonOp,
} from '@/server/workspace/testing/builders';
import type { Operation } from '@/shared/model';

import { createImportWorld } from './import/testing/import-world';
import { markAllReadyFrom } from './mark-all-ready';

const [ALI, ALI_LIFE, UMAR, UMAR_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, PASSAGE, PATH, COMPARISON] = [id(10), id(11), id(12), id(13), id(14)] as const;

/** Two people (with lifespans), two events, a passage, a path, and a comparison: all drafts. */
async function setup() {
  const { workspace, repos } = createImportWorld();
  const edit = (operations: Operation[], summary = 'An edit') =>
    saveEdit(workspace.deps, { summary, operations });
  await edit([
    createEntityOp(ALI, ALI_LIFE, 'ali', 'Ali'),
    createEntityOp(UMAR, UMAR_LIFE, 'umar', 'Umar'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
    createPassageOp(PASSAGE),
    {
      op: 'save_reading_path',
      pathId: PATH,
      slug: 'the-road',
      version: { title: 'The road', summary: null, perspectiveEntityId: null },
      items: [],
    },
    saveComparisonOp(COMPARISON, [ALI], 'one-life'),
  ]);
  const lastEdit = () => workspace.applied.at(-1)?.edit;
  return { workspace, repos, edit, lastEdit };
}

const flagsOf = (edit: { readiness_changes: unknown } | undefined) =>
  edit?.readiness_changes as { type: string; id: string; from: string; to: string }[];

describe('marking every draft ready', () => {
  it('saves one edit that sets each draft ready, the lifespan events following their entities', async () => {
    const { repos, lastEdit, workspace } = await setup();
    const response = await markAllReadyFrom(repos, {});

    expect(lastEdit()?.summary).toBe('Marked 7 items ready');
    // The workspace screen reads its own check when it refreshes, so none is made here.
    expect(response).not.toHaveProperty('check');
    expect(workspace.applied).toHaveLength(2);
    // One flag per item, plus the lifespan event of each entity that follows it.
    expect(
      flagsOf(lastEdit())
        .map((flag) => [flag.type, flag.id])
        .sort(),
    ).toEqual(
      [
        ['entity', ALI],
        ['event', ALI_LIFE],
        ['entity', UMAR],
        ['event', UMAR_LIFE],
        ['event', HIJRA],
        ['event', BADR],
        ['passage', PASSAGE],
        ['reading_path', PATH],
        ['featured_comparison', COMPARISON],
      ].sort(),
    );
    expect(response.edit.readinessChanges).toHaveLength(9);
    expect(workspace.rows('entities').map((row) => row.readiness)).toEqual(['ready', 'ready']);
    expect(workspace.rows('events').every((row) => row.readiness === 'ready')).toBe(true);
  });

  it('marks only the drafts of one type when it is given', async () => {
    const { repos, lastEdit, workspace } = await setup();
    await markAllReadyFrom(repos, { type: 'event' });

    expect(lastEdit()?.summary).toBe('Marked 2 events ready');
    expect(flagsOf(lastEdit()).map((flag) => flag.id)).toEqual(
      expect.arrayContaining([HIJRA, BADR]),
    );
    expect(flagsOf(lastEdit())).toHaveLength(2);
    expect(workspace.rows('entities').map((row) => row.readiness)).toEqual(['draft', 'draft']);
  });

  it('skips the items that are ready already', async () => {
    const { repos, lastEdit, edit } = await setup();
    await edit([{ op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'ready' }]);
    await markAllReadyFrom(repos, { type: 'event' });

    expect(lastEdit()?.summary).toBe('Marked 1 event ready');
    expect(flagsOf(lastEdit()).map((flag) => flag.id)).toEqual([BADR]);
  });

  it('refuses, saving nothing, when there is no draft to mark', async () => {
    const { repos, workspace } = await setup();
    await markAllReadyFrom(repos, {});
    const saved = workspace.applied.length;

    const none = await markAllReadyFrom(repos, {}).then(
      () => null,
      (error: unknown) => error,
    );
    expect(none).toBeInstanceOf(AppError);
    expect(none).toMatchObject({ code: 'unprocessable' });
    const noEvents = await markAllReadyFrom(repos, { type: 'event' }).then(
      () => null,
      (error: unknown) => error,
    );
    expect(noEvents).toMatchObject({ code: 'unprocessable' });
    expect(workspace.applied).toHaveLength(saved);
  });
});
