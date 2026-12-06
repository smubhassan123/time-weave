import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import { deleteEntity } from './delete-entity';
import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  beforeRule,
  createEntityOp,
  createEventOp,
  entityVersion,
  id,
  participationOp,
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
  const archive = () => edit([{ op: 'archive', type: 'entity', id: PERSON }]);
  const created = await edit([
    createEntityOp(PERSON, LIFESPAN),
    createEntityOp(OTHER_PERSON, OTHER_LIFESPAN, 'umar', 'Umar'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
  ]);
  const ids = (table: Parameters<typeof ws.rows>[0], key: string) =>
    ws.rows(table).map((row) => row[key]);
  return { ws, edit, archive, remove, refusal, created, ids };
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

describe('deleting an archived entity for good', () => {
  it('removes the entity, its lifespan, and its archived history, and nothing else', async () => {
    const { ws, edit, archive, remove, ids } = await setup();
    await edit([
      saveRuleOp(OWN_RULE, beforeRule(LIFESPAN, LIFESPAN, false)),
      saveRuleOp(TIED_RULE, beforeRule(LIFESPAN, BADR)),
      participationOp(PARTICIPATION, PERSON, HIJRA),
    ]);
    // Archiving asks for the rules and the participation to be removed (archived) first.
    await edit([
      { op: 'remove_rule', ruleId: OWN_RULE },
      { op: 'remove_rule', ruleId: TIED_RULE },
      { op: 'remove_participation', participationId: PARTICIPATION },
    ]);
    await archive();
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

  it('keeps the edit log', async () => {
    const { ws, archive, remove } = await setup();
    await archive();
    const before = ws.rows('workspace_edits').length;
    await remove();
    expect(ws.rows('workspace_edits')).toHaveLength(before);
  });

  it('removes the cached results that hold the lifespan', async () => {
    const { ws, archive, remove } = await setup();
    await archive();
    ws.seed('component_results', { id: RESULT });
    ws.seed('component_results', { id: id(42) });
    ws.seed('resolved_events', { component_result_id: RESULT, event_id: LIFESPAN });
    ws.seed('resolved_events', { component_result_id: id(42), event_id: HIJRA });
    await remove();
    expect(ws.rows('component_results')).toEqual([{ id: id(42) }]);
    expect(ws.rows('resolved_events')).toEqual([{ component_result_id: id(42), event_id: HIJRA }]);
  });
});

describe('what stops a delete', () => {
  it('is refused for an entity that does not exist', async () => {
    const { ws } = await setup();
    await expect(deleteEntity(ws.deleteDeps, id(99))).rejects.toMatchObject({
      kind: 'not_found',
      problems: [{ type: 'entity', id: id(99) }],
    });
  });

  it('is refused until the entity is archived: archiving checks what depends on it', async () => {
    const { ws, refusal } = await setup();
    const failure = await refusal();
    expect(failure.problems).toEqual([
      { type: 'entity', id: PERSON, reason: 'It is not archived. Archive it first.' },
    ]);
    expect(ws.rows('entities')).toHaveLength(2);
  });

  it('is refused while a kept release holds the entity or its lifespan, and says what to do', async () => {
    const { ws, archive, refusal } = await setup();
    await archive();
    ws.seed('releases', { id: RELEASE, number: 3 });
    ws.seed('release_items', { release_id: RELEASE, item_type: 'event', item_id: LIFESPAN });

    const failure = await refusal();

    expect(failure.problems).toEqual([expect.objectContaining({ type: 'release', id: RELEASE })]);
    expect(failure.problems[0]?.reason).toContain('once the older releases are pruned');
    expect(ws.rows('entities')).toHaveLength(2);
  });

  it('is refused while the history of another item still refers to it', async () => {
    const { ws, edit, archive, refusal } = await setup();
    await edit([pathOn(HIJRA, PERSON)]);
    await edit([pathOn(HIJRA, null)]);
    await archive();
    const failure = await refusal();
    expect(failure.problems).toEqual([expect.objectContaining({ type: 'entity', id: PERSON })]);
    expect(failure.problems[0]?.reason).toContain('The history of another item');
    expect(ws.rows('entities')).toHaveLength(2);
  });
});

describe('undo after a delete', () => {
  it('refuses cleanly, with not_found, an edit that touched a deleted record', async () => {
    const { ws, edit, archive, remove, created } = await setup();
    const renamed = await edit([
      { op: 'save_entity', version: entityVersion(PERSON, 'Abu Bakr as-Siddiq'), citations: [] },
    ]);
    await archive();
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
