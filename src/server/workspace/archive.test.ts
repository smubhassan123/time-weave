import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  ANY_TIME,
  beforeRule,
  createEntityOp,
  createEventOp,
  eventVersion,
  id,
  participationOp,
  saveRuleOp,
} from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';

const PERSON = id(1);
const LIFESPAN = id(2);
const OTHER_PERSON = id(3);
const OTHER_LIFESPAN = id(4);
const HIJRA = id(5);
const BADR = id(6);
const DUPLICATE = id(7);
const RULE = id(10);
const PARTICIPATION = id(11);
const PATH = id(12);

async function setup() {
  const ws = createMemoryWorkspace();
  const edit = (operations: Operation[]) => saveEdit(ws.deps, { summary: 'An edit', operations });
  const refusal = async (operations: Operation[]) => {
    const failure: unknown = await edit(operations).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    return failure as WorkspaceEditError;
  };
  await edit([
    createEntityOp(PERSON, LIFESPAN),
    createEntityOp(OTHER_PERSON, OTHER_LIFESPAN, 'umar', 'Umar'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
    createEventOp(DUPLICATE, 'the-emigration', 'The Emigration'),
  ]);
  const archivedAt = (table: 'entities' | 'events', rowId: string) =>
    ws.rows(table).find((row) => row.id === rowId)?.archived_at;
  return { ws, edit, refusal, archivedAt };
}

describe('archiving an event', () => {
  it('is refused, with a list, while a rule uses the event', async () => {
    const { ws, edit, refusal, archivedAt } = await setup();
    await edit([saveRuleOp(RULE, beforeRule(HIJRA, BADR))]);
    const applied = ws.applied.length;

    const asEventA = await refusal([{ op: 'archive', type: 'event', id: HIJRA }]);
    expect(asEventA.kind).toBe('refused');
    expect(asEventA.problems).toEqual([expect.objectContaining({ type: 'timing_rule', id: RULE })]);
    expect(asEventA.problems[0]?.reason).toContain('event A');

    const asEventB = await refusal([{ op: 'archive', type: 'event', id: BADR }]);
    expect(asEventB.problems[0]?.reason).toContain('event B');

    expect(ws.applied).toHaveLength(applied);
    expect(archivedAt('events', HIJRA)).toBeNull();
    expect(archivedAt('events', BADR)).toBeNull();
  });

  it('lists everything that stands in the way, and cascades nothing', async () => {
    const { ws, edit, refusal } = await setup();
    await edit([
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
      participationOp(PARTICIPATION, PERSON, HIJRA),
      {
        op: 'save_reading_path',
        pathId: PATH,
        slug: 'path',
        version: { title: 'Path', summary: null, perspectiveEntityId: null },
        items: [
          {
            itemId: id(20),
            position: 0,
            eventId: HIJRA,
            endpoint: null,
            narrative: null,
            perspectiveEntityId: null,
          },
        ],
      },
    ]);

    const failure = await refusal([{ op: 'archive', type: 'event', id: HIJRA }]);

    expect(failure.problems.map((problem) => [problem.type, problem.id])).toEqual([
      ['participation', PARTICIPATION],
      ['reading_path', PATH],
      ['timing_rule', RULE],
    ]);
    expect(ws.rows('participations')).toMatchObject([{ archived_at: null }]);
    expect(ws.rows('timing_rules')).toMatchObject([{ archived_at: null }]);
    expect(ws.rows('reading_paths')).toMatchObject([{ archived_at: null }]);
  });

  it('succeeds once the rule is removed, in an earlier edit or in the same one', async () => {
    const { ws, edit, archivedAt } = await setup();
    await edit([
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
      participationOp(PARTICIPATION, PERSON, HIJRA),
    ]);
    // The same edit removes the rule and the participation, and archives the event.
    const result = await edit([
      { op: 'archive', type: 'event', id: HIJRA },
      { op: 'remove_rule', ruleId: RULE },
      { op: 'remove_participation', participationId: PARTICIPATION },
    ]);

    expect(result.changedRecords).toEqual([
      { type: 'timing_rule', id: RULE, revision: 1, change: 'archived' },
      { type: 'participation', id: PARTICIPATION, revision: 1, change: 'archived' },
      { type: 'event', id: HIJRA, revision: 1, change: 'archived' },
    ]);
    expect(archivedAt('events', HIJRA)).toEqual(ANY_TIME);
    // Archived, not deleted: the versions stay, so the item stays resolvable.
    expect(ws.rows('event_versions').filter((row) => row.event_id === HIJRA)).toHaveLength(1);
  });

  it('is refused when the same edit points at the event', async () => {
    const { refusal } = await setup();
    const failure = await refusal([
      { op: 'archive', type: 'event', id: HIJRA },
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
    ]);
    expect(failure.problems).toEqual([expect.objectContaining({ type: 'event', id: HIJRA })]);
    expect(failure.problems[0]?.reason).toContain('another change in this edit');
  });

  it('ignores a rule that was replaced and no longer uses the event', async () => {
    const { edit, archivedAt } = await setup();
    await edit([saveRuleOp(RULE, beforeRule(HIJRA, BADR))]);
    await edit([saveRuleOp(RULE, beforeRule(BADR, DUPLICATE))]);
    await edit([{ op: 'archive', type: 'event', id: HIJRA }]);
    expect(archivedAt('events', HIJRA)).toEqual(ANY_TIME);
  });

  it('refuses to archive a lifespan event, and an event twice', async () => {
    const { edit, refusal } = await setup();
    const lifespan = await refusal([{ op: 'archive', type: 'event', id: LIFESPAN }]);
    expect(lifespan.problems[0]?.reason).toContain('archive the entity');
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const again = await refusal([{ op: 'archive', type: 'event', id: BADR }]);
    expect(again.problems).toEqual([{ type: 'event', id: BADR, reason: 'is already archived' }]);
  });
});

describe('archiving a duplicate', () => {
  it('a duplicate archive sets a redirect to the item it duplicates', async () => {
    const { ws, edit } = await setup();
    await edit([{ op: 'archive', type: 'event', id: DUPLICATE, redirectTo: HIJRA }]);
    expect(ws.rows('events').find((row) => row.id === DUPLICATE)).toMatchObject({
      archived_at: ANY_TIME,
      redirect_to_event_id: HIJRA,
    });
    expect(ws.rows('events').find((row) => row.id === HIJRA)).toMatchObject({
      archived_at: null,
      redirect_to_event_id: null,
    });
  });

  it('redirects an entity only to an entity of the same type that is not archived', async () => {
    const { ws, edit, refusal } = await setup();
    const group: Operation = {
      ...createEntityOp(id(30), id(31), 'a-tribe', 'A tribe'),
      entityType: 'group',
    };
    await edit([group]);

    const wrongType = await refusal([
      { op: 'archive', type: 'entity', id: id(30), redirectTo: PERSON },
    ]);
    expect(wrongType.problems[0]?.reason).toContain('another entity type');
    const self = await refusal([{ op: 'archive', type: 'entity', id: PERSON, redirectTo: PERSON }]);
    expect(self.problems[0]?.reason).toContain('not its own duplicate');
    const missing = await refusal([
      { op: 'archive', type: 'entity', id: PERSON, redirectTo: id(99) },
    ]);
    expect(missing.problems[0]?.reason).toContain('no such entity');
    const both = await refusal([
      { op: 'archive', type: 'entity', id: PERSON, redirectTo: OTHER_PERSON },
      { op: 'archive', type: 'entity', id: OTHER_PERSON },
    ]);
    expect(both.problems[0]?.reason).toContain('it is archived');

    await edit([{ op: 'archive', type: 'entity', id: PERSON, redirectTo: OTHER_PERSON }]);
    expect(ws.rows('entities').find((row) => row.id === PERSON)).toMatchObject({
      redirect_to_entity_id: OTHER_PERSON,
    });
  });
});

describe('archiving an entity', () => {
  it('archives its lifespan event in the same edit', async () => {
    const { ws, edit, archivedAt } = await setup();
    const result = await edit([{ op: 'archive', type: 'entity', id: PERSON }]);
    expect(result.changedRecords.map((change) => [change.type, change.id, change.change])).toEqual([
      ['entity', PERSON, 'archived'],
      ['event', LIFESPAN, 'archived'],
    ]);
    expect(archivedAt('entities', PERSON)).toEqual(ANY_TIME);
    expect(archivedAt('events', LIFESPAN)).toEqual(ANY_TIME);
    expect(archivedAt('events', OTHER_LIFESPAN)).toBeNull();
    expect(ws.rows('entity_versions')).toHaveLength(2);
  });

  it('is refused while it has participations, a path perspective, or rules on its lifespan', async () => {
    const { edit, refusal } = await setup();
    await edit([
      participationOp(PARTICIPATION, PERSON, HIJRA),
      saveRuleOp(RULE, beforeRule(LIFESPAN, HIJRA)),
      {
        op: 'save_reading_path',
        pathId: PATH,
        slug: 'path',
        version: { title: 'Path', summary: null, perspectiveEntityId: PERSON },
        items: [],
      },
    ]);

    const failure = await refusal([{ op: 'archive', type: 'entity', id: PERSON }]);

    expect(failure.kind).toBe('refused');
    expect(failure.problems.map((problem) => [problem.type, problem.id])).toEqual([
      ['participation', PARTICIPATION],
      ['reading_path', PATH],
      ['timing_rule', RULE],
    ]);
  });

  it('can be archived once the rules and participations are removed', async () => {
    const { edit, archivedAt } = await setup();
    await edit([
      participationOp(PARTICIPATION, PERSON, HIJRA),
      saveRuleOp(RULE, beforeRule(LIFESPAN, HIJRA)),
    ]);
    await edit([
      { op: 'remove_participation', participationId: PARTICIPATION },
      { op: 'remove_rule', ruleId: RULE },
      { op: 'archive', type: 'entity', id: PERSON },
    ]);
    expect(archivedAt('entities', PERSON)).toEqual(ANY_TIME);
  });
});

describe('editing around archived items', () => {
  it('does not let an edit give an archived event a new lifespan class or participant', async () => {
    const { edit, refusal } = await setup();
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const failure = await refusal([
      participationOp(PARTICIPATION, PERSON, BADR),
      { op: 'save_event', version: eventVersion(BADR, 'Badr'), citations: [] },
    ]);
    expect(failure.problems.map((problem) => problem.type)).toEqual(['event', 'event']);
  });
});

describe('archiving a source', () => {
  const SOURCE = id(40);
  const version = {
    kind: 'book' as const,
    title: 'Sira',
    author: null,
    locator: null,
    assetId: null,
    url: null,
    note: null,
  };
  const cite = (citations: { sourceId: string }[]): Operation => ({
    op: 'save_event',
    version: eventVersion(BADR, 'Badr'),
    citations,
  });

  it('keeps every citation of it, so the check reports them and nothing is dropped silently', async () => {
    const { ws, edit } = await setup();
    await edit([{ op: 'save_source', sourceId: SOURCE, version }, cite([{ sourceId: SOURCE }])]);
    const links = ws.rows('source_links').length;

    await edit([{ op: 'archive', type: 'source', id: SOURCE }]);

    expect(ws.rows('sources').find((row) => row.id === SOURCE)?.archived_at).toEqual(ANY_TIME);
    expect(ws.rows('source_links')).toHaveLength(links);
  });

  it('is not cited again once archived, until the citation is taken out', async () => {
    const { edit, refusal } = await setup();
    await edit([{ op: 'save_source', sourceId: SOURCE, version }, cite([{ sourceId: SOURCE }])]);
    await edit([{ op: 'archive', type: 'source', id: SOURCE }]);

    const failure = await refusal([cite([{ sourceId: SOURCE }])]);
    expect(failure.problems).toEqual([expect.objectContaining({ type: 'source', id: SOURCE })]);
    await edit([cite([])]);
  });
});
