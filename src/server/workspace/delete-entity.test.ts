import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import { deleteEntity } from './delete-entity';
import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  beforeRule,
  createEntityOp,
  createEventOp,
  createPassageOp,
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
const OTHER_PERSON = id(3);
const OTHER_LIFESPAN = id(4);
const HIJRA = id(5);
const BADR = id(6);
const OWN_RULE = id(10);
const TIED_RULE = id(11);
const PARTICIPATION = id(12);
const PATH = id(13);
const COMPARISON = id(14);
const PASSAGE = id(15);
const RELEASE = id(40);
const RESULT = id(41);

async function setup() {
  const ws = createMemoryWorkspace();
  const edit = (operations: Operation[], summary = 'An edit') =>
    saveEdit(ws.deps, { summary, operations });
  const remove = () => deleteEntity(ws.deleteDeps, PERSON);
  const refusal = async () => {
    const failure: unknown = await remove().then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    return failure as WorkspaceEditError;
  };
  const created = await edit([
    createEntityOp(PERSON, LIFESPAN),
    createEntityOp(OTHER_PERSON, OTHER_LIFESPAN, 'umar', 'Umar'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
  ]);
  const ids = (table: Parameters<typeof ws.rows>[0], key: string) =>
    ws.rows(table).map((row) => row[key]);
  return { ws, edit, remove, refusal, created, ids };
}

const pathOn = (eventId: string, perspective: string | null = null): Operation => ({
  op: 'save_reading_path',
  pathId: PATH,
  slug: 'path',
  version: { title: 'Path', summary: null, perspectiveEntityId: perspective },
  items: [
    {
      itemId: id(20),
      position: 0,
      eventId,
      endpoint: null,
      narrative: null,
      perspectiveEntityId: null,
    },
  ],
});

describe('deleting an entity for good', () => {
  it('removes the entity, its lifespan, its own rules, and its archived history, and nothing else', async () => {
    const { ws, edit, remove, ids } = await setup();
    await edit([
      saveRuleOp(OWN_RULE, beforeRule(LIFESPAN, LIFESPAN, false)),
      saveRuleOp(TIED_RULE, beforeRule(LIFESPAN, BADR)),
      participationOp(PARTICIPATION, PERSON, HIJRA),
    ]);
    // The tied rule and the participation are removed first: both are archived, so they are history.
    await edit([
      { op: 'remove_rule', ruleId: TIED_RULE },
      { op: 'remove_participation', participationId: PARTICIPATION },
    ]);
    ws.seed('source_links', {
      source_id: id(60),
      target_type: 'entity',
      target_id: PERSON,
      target_revision: 1,
    });
    ws.seed('source_links', {
      source_id: id(60),
      target_type: 'entity',
      target_id: OTHER_PERSON,
      target_revision: 1,
    });
    ws.seed('rich_text_working_copies', {
      target_type: 'event',
      target_id: LIFESPAN,
      field: 'body',
    });

    await remove();

    expect(ids('entities', 'id')).toEqual([OTHER_PERSON]);
    expect(ids('events', 'id')).toEqual(expect.not.arrayContaining([LIFESPAN]));
    expect(ids('events', 'id')).toEqual(expect.arrayContaining([OTHER_LIFESPAN, HIJRA, BADR]));
    expect(ids('entity_versions', 'entity_id')).toEqual([OTHER_PERSON]);
    expect(ids('event_versions', 'event_id')).not.toContain(LIFESPAN);
    expect(ws.rows('timing_rules')).toEqual([]);
    expect(ws.rows('timing_rule_versions')).toEqual([]);
    expect(ws.rows('participations')).toEqual([]);
    expect(ws.rows('participation_versions')).toEqual([]);
    expect(ids('source_links', 'target_id')).toEqual([OTHER_PERSON]);
    expect(ws.rows('rich_text_working_copies')).toEqual([]);
  });

  it('keeps the edit log, whose records it no longer finds', async () => {
    const { ws, remove } = await setup();
    const before = ws.rows('workspace_edits').length;
    await remove();
    expect(ws.rows('workspace_edits')).toHaveLength(before);
    expect(ws.applied).toHaveLength(1);
  });

  it('removes the cached results that hold the lifespan', async () => {
    const { ws, remove } = await setup();
    ws.seed('component_results', { id: RESULT });
    ws.seed('component_results', { id: id(42) });
    ws.seed('resolved_events', { component_result_id: RESULT, event_id: LIFESPAN });
    ws.seed('resolved_events', { component_result_id: id(42), event_id: HIJRA });
    await remove();
    expect(ws.rows('component_results')).toEqual([{ id: id(42) }]);
    expect(ws.rows('resolved_events')).toEqual([{ component_result_id: id(42), event_id: HIJRA }]);
  });

  it('is refused for an entity that does not exist', async () => {
    const { ws } = await setup();
    await expect(deleteEntity(ws.deleteDeps, id(99))).rejects.toMatchObject({
      kind: 'not_found',
      problems: [{ type: 'entity', id: id(99) }],
    });
  });

  it('works on an entity that is archived as well as one that is not', async () => {
    const { ws, edit, remove } = await setup();
    await edit([{ op: 'archive', type: 'entity', id: PERSON }]);
    await remove();
    expect(ws.rows('entities').map((row) => row.id)).toEqual([OTHER_PERSON]);
  });
});

describe('what stops a delete', () => {
  it('lists everything that still depends on the entity, and deletes nothing', async () => {
    const { ws, edit, refusal } = await setup();
    await edit([
      saveRuleOp(TIED_RULE, beforeRule(LIFESPAN, BADR)),
      participationOp(PARTICIPATION, PERSON, HIJRA),
      pathOn(HIJRA, PERSON),
      saveComparisonOp(COMPARISON, [PERSON, OTHER_PERSON]),
      createPassageOp(PASSAGE, [{ eventId: LIFESPAN, relation: 'about', note: 'why' }]),
    ]);

    const failure = await refusal();

    expect(failure.kind).toBe('refused');
    expect(failure.problems.map((problem) => `${problem.type}:${problem.id}`).sort()).toEqual(
      [
        `participation:${PARTICIPATION}`,
        `reading_path:${PATH}`,
        `featured_comparison:${COMPARISON}`,
        `passage:${PASSAGE}`,
        `timing_rule:${TIED_RULE}`,
      ].sort(),
    );
    expect(failure.problems.every((problem) => problem.reason.includes(PERSON))).toBe(true);
    expect(ws.rows('entities')).toHaveLength(2);
  });

  it('is refused while an older revision of another item still points at the entity', async () => {
    const { edit, refusal } = await setup();
    await edit([pathOn(HIJRA, PERSON)]);
    await edit([pathOn(HIJRA, null)]);
    await edit([saveComparisonOp(COMPARISON, [PERSON, OTHER_PERSON])]);
    await edit([saveComparisonOp(COMPARISON, [OTHER_PERSON])]);

    const failure = await refusal();

    expect(failure.problems).toEqual([
      expect.objectContaining({ type: 'reading_path', id: PATH }),
      expect.objectContaining({ type: 'featured_comparison', id: COMPARISON }),
    ]);
    expect(failure.problems[0]?.reason).toContain('no longer its current one');
  });

  it('is refused while an archived path still points at the entity: its history is not rewritten', async () => {
    const { edit, refusal } = await setup();
    await edit([pathOn(HIJRA, PERSON)]);
    await edit([{ op: 'archive', type: 'reading_path', id: PATH }]);
    expect((await refusal()).problems).toEqual([
      expect.objectContaining({ type: 'reading_path', id: PATH }),
    ]);
  });

  it('is refused while an active rule ties the lifespan to another event, and once it is removed the rule goes with it', async () => {
    const { ws, edit, refusal, remove } = await setup();
    await edit([saveRuleOp(TIED_RULE, beforeRule(BADR, LIFESPAN))]);
    const failure = await refusal();
    expect(failure.problems).toEqual([
      expect.objectContaining({ type: 'timing_rule', id: TIED_RULE }),
    ]);
    expect(failure.problems[0]?.reason).toContain('event B');

    await edit([{ op: 'remove_rule', ruleId: TIED_RULE }]);
    await remove();
    expect(ws.rows('timing_rules')).toEqual([]);
  });

  it('is refused when an older revision of a rule that no longer names the lifespan did', async () => {
    const { edit, refusal } = await setup();
    await edit([saveRuleOp(TIED_RULE, beforeRule(BADR, LIFESPAN))]);
    await edit([saveRuleOp(TIED_RULE, beforeRule(BADR, HIJRA))]);
    expect((await refusal()).problems).toEqual([
      expect.objectContaining({ type: 'timing_rule', id: TIED_RULE }),
    ]);
  });

  it('is refused while another entity was archived as its duplicate', async () => {
    const { edit, refusal, remove, ws } = await setup();
    await edit([{ op: 'archive', type: 'entity', id: OTHER_PERSON, redirectTo: PERSON }]);
    const failure = await refusal();
    expect(failure.problems).toEqual([
      expect.objectContaining({ type: 'entity', id: OTHER_PERSON }),
    ]);
    expect(failure.problems[0]?.reason).toContain('redirects here');

    await deleteEntity(ws.deleteDeps, OTHER_PERSON);
    await remove();
    expect(ws.rows('entities')).toEqual([]);
  });

  it('is refused while a kept release holds the entity, and says what to do', async () => {
    const { ws, refusal } = await setup();
    ws.seed('releases', { id: RELEASE, number: 3 });
    ws.seed('release_items', { release_id: RELEASE, item_type: 'entity', item_id: PERSON });

    const failure = await refusal();

    expect(failure.problems).toHaveLength(1);
    expect(failure.problems[0]).toMatchObject({ type: 'release', id: RELEASE });
    expect(failure.problems[0]?.reason).toContain('is release 3');
    expect(failure.problems[0]?.reason).toContain(
      'archive the entity and publish, then delete it once the older releases are pruned',
    );
    expect(ws.rows('entities')).toHaveLength(2);
  });

  it('is refused while a kept release holds the lifespan event, or a participation that would go', async () => {
    const { ws, edit, refusal } = await setup();
    await edit([participationOp(PARTICIPATION, PERSON, HIJRA)]);
    await edit([{ op: 'remove_participation', participationId: PARTICIPATION }]);
    ws.seed('releases', { id: RELEASE, number: 1 });
    ws.seed('release_items', { release_id: RELEASE, item_type: 'event', item_id: LIFESPAN });
    expect((await refusal()).problems).toEqual([expect.objectContaining({ type: 'release' })]);

    ws.seed('release_items', {
      release_id: id(41),
      item_type: 'participation',
      item_id: PARTICIPATION,
    });
    ws.seed('releases', { id: id(41), number: 2 });
    expect((await refusal()).problems.map((problem) => problem.id)).toEqual([RELEASE, id(41)]);
  });
});

describe('undo after a delete', () => {
  it('refuses cleanly, with not_found, an edit that touched a deleted record', async () => {
    const { ws, edit, remove, created } = await setup();
    const renamed = await edit([
      { op: 'save_entity', version: entityVersion(PERSON, 'Abu Bakr as-Siddiq'), citations: [] },
    ]);
    await remove();

    for (const target of [renamed.editId, created.editId]) {
      const failure: unknown = await undoEdit(ws.deps, { editId: target }).then(
        () => null,
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(WorkspaceEditError);
      expect((failure as WorkspaceEditError).kind).toBe('not_found');
      expect((failure as WorkspaceEditError).problems).toContainEqual({
        type: 'entity',
        id: PERSON,
        reason: 'no longer exists',
      });
    }
  });
});
