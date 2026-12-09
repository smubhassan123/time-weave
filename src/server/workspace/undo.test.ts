import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  ANY_TIME,
  beforeRule,
  createEntityOp,
  createEventOp,
  entityVersion,
  id,
  participationOp,
  saveComparisonOp,
  saveRuleOp,
} from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';
import { undoEdit } from './undo';

const PERSON = id(1);
const LIFESPAN = id(2);
const HIJRA = id(3);
const BADR = id(4);
const RULE = id(5);
const PARTICIPATION = id(6);

async function setup() {
  const ws = createMemoryWorkspace();
  const edit = (operations: Operation[], summary = 'An edit') =>
    saveEdit(ws.deps, { summary, operations });
  const undo = (editId: string, summary?: string) =>
    undoEdit(ws.deps, summary === undefined ? { editId } : { editId, summary });
  const refusal = async (editId: string) => {
    const failure: unknown = await undo(editId).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    return failure as WorkspaceEditError;
  };
  await edit([
    createEntityOp(PERSON, LIFESPAN),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
  ]);
  const names = () => ws.rows('entity_versions').map((row) => [row.revision, row.display_name]);
  return { ws, edit, undo, refusal, names };
}

const rename = (displayName: string): Operation => ({
  op: 'save_entity',
  version: entityVersion(PERSON, displayName),
  citations: [],
});

describe('undo', () => {
  it('restores the prior content as a new revision and keeps the history', async () => {
    const { ws, edit, undo, names } = await setup();
    const renamed = await edit([rename('Abu Bakr as-Siddiq')]);

    const result = await undo(renamed.editId);

    expect(names()).toEqual([
      [1, 'Abu Bakr'],
      [2, 'Abu Bakr as-Siddiq'],
      [3, 'Abu Bakr'],
    ]);
    expect(result.changedRecords).toEqual([
      { type: 'entity', id: PERSON, revision: 3, change: 'restored' },
    ]);
    expect(ws.rows('workspace_edits').at(-1)).toMatchObject({
      id: result.editId,
      undoes_edit_id: renamed.editId,
      summary: 'Undo: An edit',
    });
  });

  it('moves current_revision to the revision the undo wrote', async () => {
    const { ws, edit, undo } = await setup();
    const current = () => ws.rows('entities').find((row) => row.id === PERSON)?.current_revision;
    const renamed = await edit([rename('Abu Bakr as-Siddiq')]);
    expect(current()).toBe(2);

    await undo(renamed.editId);

    expect(current()).toBe(3);
  });

  it('copies the sources and attachments of the restored revision', async () => {
    const { ws, edit, undo } = await setup();
    await edit([
      {
        op: 'save_source',
        sourceId: id(40),
        version: {
          kind: 'book',
          title: 'Sira',
          author: null,
          locator: null,
          assetId: null,
          url: null,
          note: null,
        },
      },
    ]);
    await edit([
      {
        op: 'save_event',
        version: { ...eventOf(HIJRA), title: 'Hijra' },
        citations: [{ sourceId: id(40) }],
      },
    ]);
    ws.seed('event_assets', { event_id: HIJRA, revision: 2, asset_id: id(41), ordering: 0 });
    const changed = await edit([
      { op: 'save_event', version: { ...eventOf(HIJRA), title: 'Hijra!' }, citations: [] },
    ]);
    await undo(changed.editId);

    expect(
      ws
        .rows('source_links')
        .filter((row) => row.target_id === HIJRA)
        .map((row) => row.target_revision),
    ).toEqual([2, 4]);
    expect(ws.rows('event_assets').map((row) => row.revision)).toEqual([2, 3, 4]);
  });

  it('archives what the edit created, and deletes nothing', async () => {
    const { ws, edit, undo } = await setup();
    const created = await edit([
      createEventOp(id(30), 'new-event', 'New'),
      saveRuleOp(RULE, beforeRule(id(30), HIJRA)),
    ]);

    await undo(created.editId);

    expect(ws.rows('events').find((row) => row.id === id(30))).toMatchObject({
      archived_at: ANY_TIME,
    });
    expect(ws.rows('timing_rules')).toMatchObject([{ id: RULE, archived_at: ANY_TIME }]);
    expect(ws.rows('event_versions')).toHaveLength(4);
    expect(ws.rows('timing_rule_versions')).toHaveLength(1);
  });

  it('unarchives what the edit archived, and clears the redirect', async () => {
    const { ws, edit, undo } = await setup();
    const archived = await edit([{ op: 'archive', type: 'event', id: BADR, redirectTo: HIJRA }]);

    const result = await undo(archived.editId);

    expect(result.changedRecords).toEqual([
      { type: 'event', id: BADR, revision: 1, change: 'unarchived', redirectTo: HIJRA },
    ]);
    expect(ws.rows('events').find((row) => row.id === BADR)).toMatchObject({
      archived_at: null,
      redirect_to_event_id: null,
    });
  });

  it('undoes an entity creation and its lifespan together', async () => {
    const { ws, edit, undo } = await setup();
    const created = await edit([createEntityOp(id(30), id(31), 'umar', 'Umar')]);
    await undo(created.editId);
    expect(ws.rows('entities').find((row) => row.id === id(30))?.archived_at).toEqual(ANY_TIME);
    expect(ws.rows('events').find((row) => row.id === id(31))?.archived_at).toEqual(ANY_TIME);
  });

  it('undoes a role change: the old participation returns and the new one is archived', async () => {
    const { ws, edit, undo } = await setup();
    await edit([participationOp(PARTICIPATION, PERSON, HIJRA, 'participant')]);
    const changed = await edit([
      {
        op: 'change_participation_role',
        participationId: PARTICIPATION,
        newParticipationId: id(7),
        roleKey: 'leader',
      },
    ]);

    await undo(changed.editId);

    expect(ws.rows('participations')).toMatchObject([
      { id: PARTICIPATION, archived_at: null },
      { id: id(7), archived_at: ANY_TIME },
    ]);
  });

  it('puts readiness flags back', async () => {
    const { ws, edit, undo } = await setup();
    const marked = await edit([
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'ready' },
    ]);

    const result = await undo(marked.editId);

    expect(result.readinessChanges).toEqual([
      { type: 'event', id: LIFESPAN, from: 'ready', to: 'draft' },
      { type: 'entity', id: PERSON, from: 'ready', to: 'draft' },
    ]);
    expect(ws.rows('entities')).toMatchObject([{ readiness: 'draft' }]);
    expect(ws.rows('events').find((row) => row.id === LIFESPAN)).toMatchObject({
      readiness: 'draft',
    });
  });
});

describe('undoing a featured comparison edit', () => {
  const COMPARISON = id(90);
  const window = {
    lower: '-42521587200',
    lowerInclusive: true,
    upper: '-42400000000',
    upperInclusive: false,
  };

  it('restores the earlier revision with its window as range text, and puts readiness back', async () => {
    const { ws, edit, undo } = await setup();
    await edit([saveComparisonOp(COMPARISON, [PERSON])]);
    const first = saveComparisonOp(COMPARISON, [PERSON], null);
    const changed = await edit([
      {
        ...first,
        version: { ...first.version, title: 'Changed', viewWindow: window, mode: 'merged' },
      },
      { op: 'set_readiness', type: 'featured_comparison', id: COMPARISON, readiness: 'ready' },
    ]);
    // A window written by the edit is read back as bounds, so undoing the next edit restores it.
    const clear = await edit([{ ...first, version: { ...first.version, viewWindow: null } }]);
    await undo(clear.editId);
    await undo(changed.editId);

    expect(
      ws.rows('featured_comparison_versions').map((row) => [row.revision, row.view_window]),
    ).toEqual([
      [1, null],
      [2, '[-42521587200,-42400000000)'],
      [3, null],
      [4, '[-42521587200,-42400000000)'],
      [5, null],
    ]);
    expect(ws.rows('featured_comparisons')).toMatchObject([{ readiness: 'draft' }]);
  });
});

describe('undoing a duplicate archive', () => {
  it('restores the redirect when the undo is undone', async () => {
    const { ws, edit, undo } = await setup();
    const duplicate = id(90);
    await edit([createEventOp(duplicate, 'hijra-again', 'Hijra again')]);
    const archived = await edit([
      { op: 'archive', type: 'event', id: duplicate, redirectTo: HIJRA },
    ]);
    expect(archived.changedRecords).toEqual([
      { type: 'event', id: duplicate, revision: 1, change: 'archived', redirectTo: HIJRA },
    ]);
    const event = () => ws.rows('events').find((row) => row.id === duplicate);

    const undone = await undo(archived.editId);
    expect(undone.changedRecords).toEqual([
      { type: 'event', id: duplicate, revision: 1, change: 'unarchived', redirectTo: HIJRA },
    ]);
    expect(event()).toMatchObject({ archived_at: null, redirect_to_event_id: null });

    const redone = await undo(undone.editId);
    expect(event()).toMatchObject({ archived_at: ANY_TIME, redirect_to_event_id: HIJRA });
    expect(redone.changedRecords).toEqual([
      { type: 'event', id: duplicate, revision: 1, change: 'archived', redirectTo: HIJRA },
    ]);
  });

  it('restores an entity redirect the same way', async () => {
    const { ws, edit, undo } = await setup();
    const other = id(91);
    await edit([createEntityOp(other, id(92), 'abu-bakr-2', 'Abu Bakr 2')]);
    const archived = await edit([{ op: 'archive', type: 'entity', id: other, redirectTo: PERSON }]);
    const undone = await undo(archived.editId);
    await undo(undone.editId);
    expect(ws.rows('entities').find((row) => row.id === other)).toMatchObject({
      archived_at: ANY_TIME,
      redirect_to_entity_id: PERSON,
    });
  });
});

describe('what undo refuses', () => {
  it('refuses, with the record, when a later edit changed it', async () => {
    const { ws, edit, refusal } = await setup();
    const first = await edit([rename('Second name')]);
    await edit([rename('Third name')]);
    const applied = ws.applied.length;

    const failure = await refusal(first.editId);

    expect(failure.kind).toBe('refused');
    expect(failure.problems).toEqual([expect.objectContaining({ type: 'entity', id: PERSON })]);
    expect(failure.problems[0]?.reason).toContain('undo the later edit first');
    expect(ws.applied).toHaveLength(applied);
  });

  it('allows the older edit once the later one is undone', async () => {
    const { edit, undo, names } = await setup();
    const first = await edit([rename('Second name')]);
    const second = await edit([rename('Third name')]);

    await undo(second.editId);
    await undo(first.editId);

    expect(names().map(([, name]) => name)).toEqual([
      'Abu Bakr',
      'Second name',
      'Third name',
      'Second name',
      'Abu Bakr',
    ]);
  });

  it('refuses an edit that was already undone, and allows undoing the undo', async () => {
    const { edit, undo, refusal, names } = await setup();
    const renamed = await edit([rename('Second name')]);
    const undone = await undo(renamed.editId);

    const again = await refusal(renamed.editId);
    expect(again.problems[0]?.reason).toContain(`already undone by edit ${undone.editId}`);

    await undo(undone.editId);
    expect(names().map(([, name]) => name)).toEqual([
      'Abu Bakr',
      'Second name',
      'Abu Bakr',
      'Second name',
    ]);
  });

  it('refuses an edit that does not exist', async () => {
    const { refusal } = await setup();
    const failure = await refusal(id(99));
    expect(failure.kind).toBe('not_found');
  });

  it('refuses to archive what the edit created while something depends on it', async () => {
    const { ws, edit, refusal } = await setup();
    const created = await edit([createEventOp(id(30), 'new-event', 'New')]);
    await edit([participationOp(PARTICIPATION, PERSON, id(30))]);

    const failure = await refusal(created.editId);

    expect(failure.problems).toEqual([
      expect.objectContaining({ type: 'participation', id: PARTICIPATION }),
    ]);
    expect(ws.rows('events').find((row) => row.id === id(30))?.archived_at).toBeNull();
  });

  it('refuses to restore a participation whose event was archived since', async () => {
    const { edit, refusal } = await setup();
    await edit([participationOp(PARTICIPATION, PERSON, id(3))]);
    const removed = await edit([{ op: 'remove_participation', participationId: PARTICIPATION }]);
    await edit([{ op: 'archive', type: 'event', id: HIJRA }]);

    const failure = await refusal(removed.editId);

    expect(failure.problems).toEqual([expect.objectContaining({ type: 'event', id: HIJRA })]);
  });

  it('refuses when readiness changed after the edit', async () => {
    const { edit, refusal } = await setup();
    const marked = await edit([
      { op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'ready' },
    ]);
    await edit([{ op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'draft' }]);
    const failure = await refusal(marked.editId);
    expect(failure.problems[0]?.reason).toContain('readiness');
  });
});

function eventOf(eventId: string) {
  return {
    eventId,
    title: 'The Hijra',
    titleAr: null,
    summary: null,
    body: null,
    kind: 'momentary' as const,
    displayClass: 'event' as const,
    placeId: null,
    look: 'default',
  };
}
