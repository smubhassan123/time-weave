import { describe, expect, it } from 'vitest';

import { readLivePins } from '@/server/repo';
import type { Operation, PassageLink } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { previewDiscard, readReleasePin, unchangedSincePin } from './revert';
import { saveEdit } from './save';
import {
  beforeRule,
  createEntityOp,
  createEventOp,
  createPassageOp,
  entityVersion,
  eventVersion,
  id,
  participationOp,
  passageVersion,
  saveComparisonOp,
  saveRuleOp,
} from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';
import { undoEdit } from './undo';

const [PERSON, LIFESPAN, OTHER, OTHER_LIFESPAN] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR] = [id(10), id(11)] as const;
const [BIRTH_RULE, DEATH_RULE, NEW_RULE] = [id(20), id(21), id(22)] as const;
const [IN_BADR, IN_HIJRA, OTHER_IN_HIJRA, NEW_IN_HIJRA] = [id(30), id(31), id(32), id(33)] as const;
const [SOURCE, PASSAGE, PATH, COMPARISON] = [id(40), id(41), id(50), id(60)] as const;
const STEP = id(51);

const link = (eventId: string): PassageLink => ({ eventId, relation: 'revealed_during' });
const ready = (
  type: 'entity' | 'event' | 'passage' | 'reading_path' | 'featured_comparison',
  target: string,
): Operation => ({
  op: 'set_readiness',
  type,
  id: target,
  readiness: 'ready',
});
const revert = (
  type: 'entity' | 'event' | 'passage' | 'reading_path' | 'featured_comparison',
  target: string,
): Operation => ({ op: 'revert_to_release', type, id: target });

function setup() {
  const ws = createMemoryWorkspace();
  const edit = (operations: Operation[], summary = 'An edit') =>
    saveEdit(ws.deps, { summary, operations });
  const refusal = async (operations: Operation[]) => {
    const failure: unknown = await edit(operations).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    return failure as WorkspaceEditError;
  };
  const versions = (table: Parameters<typeof ws.rows>[0], key: string, target: string) =>
    ws.rows(table).filter((row) => row[key] === target);
  const readiness = (table: Parameters<typeof ws.rows>[0], target: string) =>
    ws.rows(table).find((row) => row.id === target)?.readiness;
  const archived = (table: Parameters<typeof ws.rows>[0], target: string) =>
    ws.rows(table).find((row) => row.id === target)?.archived_at !== null;
  return { ws, edit, refusal, versions, readiness, archived };
}

/** Two people and two events, everything ready, and release 1 published as it stands. */
async function published() {
  const world = setup();
  const { ws, edit } = world;
  await edit([
    createEntityOp(PERSON, LIFESPAN),
    createEntityOp(OTHER, OTHER_LIFESPAN, 'umar', 'Umar'),
    createEventOp(HIJRA),
    createEventOp(BADR, 'badr', 'Badr'),
    { op: 'save_source', sourceId: SOURCE, version: sourceVersion() },
  ]);
  await edit([
    saveRuleOp(BIRTH_RULE, beforeRule(LIFESPAN, HIJRA)),
    saveRuleOp(DEATH_RULE, beforeRule(LIFESPAN, BADR)),
    participationOp(IN_BADR, PERSON, BADR),
    participationOp(IN_HIJRA, PERSON, HIJRA),
    participationOp(OTHER_IN_HIJRA, OTHER, HIJRA, 'leader'),
    ready('entity', PERSON),
    ready('entity', OTHER),
    ready('event', HIJRA),
    ready('event', BADR),
  ]);
  ws.publishPins(1);
  return world;
}

function sourceVersion() {
  return {
    kind: 'book' as const,
    title: 'Sira',
    author: null,
    locator: null,
    assetId: null,
    url: null,
    note: null,
  };
}

const rename = (displayName: string): Operation => ({
  op: 'save_entity',
  version: entityVersion(PERSON, displayName),
  citations: [],
});
const retitle = (
  eventId: string,
  title: string,
  displayClass: 'event' | 'lifespan' = 'event',
): Operation => ({
  op: 'save_event',
  version: eventVersion(eventId, title, displayClass),
  citations: [],
});
const changedParticipation = (): Operation => {
  const base = participationOp(IN_HIJRA, PERSON, HIJRA);
  return { ...base, version: { ...base.version, headline: 'Changed' } };
};
const preview = (
  ws: { deps: Parameters<typeof previewDiscard>[0] },
  type: 'entity' | 'event' | 'passage' | 'reading_path' | 'featured_comparison',
  target: string,
) => previewDiscard(ws.deps, { type, id: target });

describe('revert_to_release on a person', () => {
  it('copies the pinned person, lifespan and lifespan rules, and takes out what was made since', async () => {
    const { ws, edit, versions, readiness, archived } = await published();
    await edit([
      rename('Abu Bakr as-Siddiq'),
      retitle(LIFESPAN, 'A longer life', 'lifespan'),
      saveRuleOp(BIRTH_RULE, beforeRule(LIFESPAN, BADR)),
      { op: 'remove_rule', ruleId: DEATH_RULE },
      saveRuleOp(NEW_RULE, beforeRule(LIFESPAN, BADR)),
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'draft' },
    ]);

    const saved = await edit([revert('entity', PERSON)], 'Discard');

    expect(
      versions('entity_versions', 'entity_id', PERSON).map((row) => [
        row.revision,
        row.display_name,
      ]),
    ).toEqual([
      [1, 'Abu Bakr'],
      [2, 'Abu Bakr as-Siddiq'],
      [3, 'Abu Bakr'],
    ]);
    expect(versions('event_versions', 'event_id', LIFESPAN).map((row) => row.title)).toEqual([
      "Abu Bakr's life",
      'A longer life',
      "Abu Bakr's life",
    ]);
    // The rule that changed has its pinned content back as a new revision.
    const [first, , third] = versions('timing_rule_versions', 'rule_id', BIRTH_RULE);
    expect(third).toMatchObject({ revision: 3, event_b_id: HIJRA });
    expect(first).toMatchObject({ revision: 1, event_b_id: HIJRA });
    // The rule removed since is back, and the one added since is gone.
    expect(archived('timing_rules', DEATH_RULE)).toBe(false);
    expect(archived('timing_rules', NEW_RULE)).toBe(true);
    // Everything pinned was ready, so the person and the lifespan are ready again.
    expect(readiness('entities', PERSON)).toBe('ready');
    expect(readiness('events', LIFESPAN)).toBe('ready');
    expect(
      saved.changedRecords.map((record) => [record.type, record.id, record.change]).sort(),
    ).toEqual(
      [
        ['entity', PERSON, 'restored'],
        ['event', LIFESPAN, 'restored'],
        ['timing_rule', BIRTH_RULE, 'restored'],
        ['timing_rule', DEATH_RULE, 'unarchived'],
        ['timing_rule', NEW_RULE, 'archived'],
      ].sort(),
    );
    expect(ws.rows('workspace_edits').at(-1)).toMatchObject({ summary: 'Discard' });
  });

  it("leaves the person's participations in other events and the rules of other events alone", async () => {
    const { ws, edit, versions } = await published();
    await edit([
      rename('Abu Bakr as-Siddiq'),
      { op: 'remove_participation', participationId: IN_BADR },
      participationOp(NEW_IN_HIJRA, OTHER, BADR),
      saveRuleOp(id(23), beforeRule(HIJRA, LIFESPAN)),
      retitle(BADR, 'Badr, 624'),
    ]);
    const before = JSON.stringify([
      ws.rows('participations'),
      ws.rows('participation_versions'),
      ws.rows('event_versions').filter((row) => row.event_id !== LIFESPAN),
      ws.rows('timing_rule_versions').filter((row) => row.rule_id === id(23)),
      ws.rows('timing_rules').filter((row) => row.id === id(23)),
    ]);

    await edit([revert('entity', PERSON)]);

    expect(
      JSON.stringify([
        ws.rows('participations'),
        ws.rows('participation_versions'),
        ws.rows('event_versions').filter((row) => row.event_id !== LIFESPAN),
        ws.rows('timing_rule_versions').filter((row) => row.rule_id === id(23)),
        ws.rows('timing_rules').filter((row) => row.id === id(23)),
      ]),
    ).toBe(before);
    expect(versions('entity_versions', 'entity_id', PERSON)).toHaveLength(3);
  });
});

describe('revert_to_release on an event', () => {
  it('copies the pinned event with its attachments and citations, and puts the participations back', async () => {
    const { ws, edit, versions, archived } = await published();
    // The release holds the event with a citation and an attachment.
    ws.seed('source_links', {
      source_id: SOURCE,
      target_type: 'event',
      target_id: HIJRA,
      target_revision: 1,
      locator: 'p. 4',
    });
    ws.seed('event_assets', {
      event_id: HIJRA,
      revision: 1,
      asset_id: id(70),
      ordering: 0,
      caption: 'A map',
    });
    ws.publishPins(2);
    await edit([
      { op: 'save_event', version: eventVersion(HIJRA, 'The Hijra, 622'), citations: [] },
      { op: 'remove_participation', participationId: OTHER_IN_HIJRA },
      changedParticipation(),
    ]);
    // A new participation takes the place of the removed one: the same person, event and role.
    await edit([participationOp(NEW_IN_HIJRA, OTHER, HIJRA, 'leader')]);

    const saved = await edit([revert('event', HIJRA)]);

    expect(versions('event_versions', 'event_id', HIJRA).map((row) => row.title)).toEqual([
      'The Hijra',
      'The Hijra, 622',
      'The Hijra',
    ]);
    expect(
      ws
        .rows('source_links')
        .filter((row) => row.target_id === HIJRA)
        .map((row) => [row.target_revision, row.locator]),
    ).toEqual([
      [1, 'p. 4'],
      [3, 'p. 4'],
    ]);
    expect(ws.rows('event_assets').filter((row) => row.revision === 3)).toMatchObject([
      { event_id: HIJRA, asset_id: id(70), caption: 'A map' },
    ]);
    // The changed participation has its pinned content, the removed one is back, the new one is gone.
    expect(
      versions('participation_versions', 'participation_id', IN_HIJRA).map((row) => row.headline),
    ).toEqual([null, 'Changed', null]);
    expect(archived('participations', OTHER_IN_HIJRA)).toBe(false);
    expect(archived('participations', NEW_IN_HIJRA)).toBe(true);
    expect(saved.changedRecords.map((record) => [record.id, record.change]).sort()).toEqual(
      [
        [HIJRA, 'restored'],
        [IN_HIJRA, 'restored'],
        [OTHER_IN_HIJRA, 'unarchived'],
        [NEW_IN_HIJRA, 'archived'],
      ].sort(),
    );
  });

  it('leaves the passages linked to the event, and a participation of a person who is not in the release, alone', async () => {
    const { ws, edit } = await published();
    await edit([
      createPassageOp(PASSAGE, [link(HIJRA)]),
      createEntityOp(id(5), id(6), 'new-person', 'New'),
    ]);
    await edit([participationOp(id(34), id(5), HIJRA), retitle(HIJRA, 'The Hijra, 622')]);
    const passages = JSON.stringify([ws.rows('passage_versions'), ws.rows('passage_links')]);

    await edit([revert('event', HIJRA)]);

    expect(JSON.stringify([ws.rows('passage_versions'), ws.rows('passage_links')])).toBe(passages);
    // The new person is not in the release, so their part in the event is not one "made since".
    expect(ws.rows('participations').find((row) => row.id === id(34))?.archived_at).toBeNull();
  });

  it('refuses the lifespan of a person: it follows the person', async () => {
    const { refusal } = await published();
    const failure = await refusal([revert('event', LIFESPAN)]);
    expect(failure.kind).toBe('refused');
    expect(failure.problems[0]?.reason).toContain('discard the entity');
  });
});

describe('revert_to_release on a passage, a reading path and a comparison', () => {
  it('puts a passage back with the links of the pinned revision', async () => {
    const { ws, edit, versions } = await published();
    await edit([createPassageOp(PASSAGE, [link(HIJRA)])]);
    await edit([ready('passage', PASSAGE)]);
    ws.publishPins(2);
    await edit([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion({ translation: 'Changed words' }),
        links: [link(BADR)],
      },
    ]);

    await edit([revert('passage', PASSAGE)]);

    expect(
      versions('passage_versions', 'passage_id', PASSAGE).map((row) => row.translation),
    ).toEqual(['O you who believe', 'Changed words', 'O you who believe']);
    const linksAt = (revision: number) =>
      ws
        .rows('passage_links')
        .filter((row) => row.passage_revision === revision)
        .map((row) => row.event_id);
    expect(linksAt(3)).toEqual([HIJRA]);
    expect(linksAt(2)).toEqual([BADR]);
  });

  it('puts a reading path back with the steps of the pinned revision', async () => {
    const { ws, edit, versions } = await published();
    const step = (itemId: string, position: number, eventId: string) => ({
      itemId,
      position,
      eventId,
      endpoint: null,
      narrative: null,
      perspectiveEntityId: null,
    });
    const path = (title: string, items: ReturnType<typeof step>[]): Operation => ({
      op: 'save_reading_path',
      pathId: PATH,
      slug: 'road',
      version: { title, summary: null, perspectiveEntityId: null },
      items,
    });
    await edit([path('The road', [step(STEP, 0, HIJRA)])]);
    await edit([ready('reading_path', PATH)]);
    ws.publishPins(2);
    await edit([path('A longer road', [step(STEP, 0, HIJRA), step(id(52), 1, BADR)])]);
    ws.seed('rich_text_working_copies', {
      target_type: 'reading_path_item',
      target_id: id(52),
      field: 'narrative',
    });

    await edit([revert('reading_path', PATH)]);

    expect(versions('reading_path_versions', 'path_id', PATH).map((row) => row.title)).toEqual([
      'The road',
      'A longer road',
      'The road',
    ]);
    const stepsAt = (revision: number) =>
      ws
        .rows('reading_path_items')
        .filter((row) => row.revision === revision)
        .map((row) => row.event_id);
    expect(stepsAt(3)).toEqual([HIJRA]);
    expect(ws.rows('rich_text_working_copies')).toEqual([]);
  });

  it('puts a featured comparison back with the lives of the pinned revision', async () => {
    const { ws, edit, versions } = await published();
    await edit([saveComparisonOp(COMPARISON, [PERSON, OTHER])]);
    await edit([ready('featured_comparison', COMPARISON)]);
    ws.publishPins(2);
    await edit([saveComparisonOp(COMPARISON, [OTHER])]);

    await edit([revert('featured_comparison', COMPARISON)]);

    expect(
      versions('featured_comparison_versions', 'featured_comparison_id', COMPARISON).map(
        (row) => row.entity_ids,
      ),
    ).toEqual([[PERSON, OTHER], [OTHER], [PERSON, OTHER]]);
  });
});

describe('what a discard refuses', () => {
  /** Nothing is written when an edit is refused: no new plan, no new row. */
  async function refusedWithNothingWritten(
    world: Awaited<ReturnType<typeof published>>,
    operation: Operation,
  ) {
    const plans = world.ws.applied.length;
    const failure = await world.refusal([operation]);
    expect(world.ws.applied).toHaveLength(plans);
    return failure;
  }

  it('refuses an item that was never published', async () => {
    const world = await published();
    await world.edit([createEventOp(id(12), 'new-event', 'New')]);
    const failure = await refusedWithNothingWritten(world, revert('event', id(12)));
    expect(failure).toMatchObject({ kind: 'invalid' });
    expect(failure.problems[0]?.reason).toContain('never been published');
  });

  it('refuses everything while no release is live', async () => {
    const { edit, refusal } = setup();
    await edit([createEventOp(HIJRA)]);
    const failure = await refusal([revert('event', HIJRA)]);
    expect(failure.problems[0]?.reason).toContain('never been published');
  });

  it('refuses an archived item', async () => {
    const world = await published();
    await world.edit([
      { op: 'remove_participation', participationId: IN_BADR },
      { op: 'remove_rule', ruleId: DEATH_RULE },
      { op: 'archive', type: 'event', id: BADR },
    ]);
    const failure = await refusedWithNothingWritten(world, revert('event', BADR));
    expect(failure).toMatchObject({ kind: 'refused' });
    expect(failure.problems[0]?.reason).toContain('archived');
  });

  it('refuses an item that has no changes since the release, and one that does not exist', async () => {
    const world = await published();
    const failure = await refusedWithNothingWritten(world, revert('event', HIJRA));
    expect(failure).toMatchObject({ kind: 'invalid' });
    expect(failure.problems[0]?.reason).toBe('has no changes since release 1');
    const missing = await world.refusal([revert('event', id(99))]);
    expect(missing.kind).toBe('not_found');
  });

  it('refuses a discard that a second one has just made, as there is nothing left to discard', async () => {
    const world = await published();
    await world.edit([retitle(HIJRA, 'The Hijra, 622')]);
    await world.edit([revert('event', HIJRA)]);
    // The item is at a newer revision, but holds what the release holds.
    const failure = await refusedWithNothingWritten(world, revert('event', HIJRA));
    expect(failure.problems[0]?.reason).toBe('has no changes since release 1');
  });

  it('refuses, with every reason, when what the pinned revision points at is gone', async () => {
    const world = await published();
    const { ws, edit } = world;
    // The release holds the Hijra citing a source and placed at a place; the source is archived since.
    ws.seed('source_links', {
      source_id: SOURCE,
      target_type: 'event',
      target_id: HIJRA,
      target_revision: 1,
      locator: null,
    });
    ws.publishPins(2);
    await edit([retitle(HIJRA, 'The Hijra, 622'), { op: 'archive', type: 'source', id: SOURCE }]);
    const failure = await refusedWithNothingWritten(world, revert('event', HIJRA));
    expect(failure.kind).toBe('invalid');
    expect(failure.problems).toEqual([
      { type: 'source', id: SOURCE, reason: 'a cited source is archived' },
    ]);
  });

  it('refuses a rule that points at an event archived since, with the rule as the reason', async () => {
    const world = await published();
    const { edit } = world;
    // The death rule now points at the Hijra, and the Battle of Badr, which it pointed at when the release was made, is archived.
    await edit([saveRuleOp(DEATH_RULE, beforeRule(LIFESPAN, HIJRA))]);
    await edit([{ op: 'remove_participation', participationId: IN_BADR }]);
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const failure = await refusedWithNothingWritten(world, revert('entity', PERSON));
    expect(failure.kind).toBe('invalid');
    expect(failure.problems).toEqual([
      { type: 'event', id: BADR, reason: `an event of rule ${DEATH_RULE} is archived` },
    ]);
  });
});

describe('the way back from taking an item off the site', () => {
  it('puts a draft that holds what the release holds back on the site, writing only its readiness', async () => {
    const { ws, edit, versions, readiness } = await published();
    await edit([{ op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'draft' }]);

    const preview1 = await preview(ws, 'entity', PERSON);
    expect(preview1).toEqual({
      release: 1,
      fields: [],
      restored: [],
      removed: [],
      backOnSite: true,
    });
    const saved = await edit([revert('entity', PERSON)]);

    expect(saved.changedRecords).toEqual([]);
    expect(saved.readinessChanges).toEqual([
      { type: 'entity', id: PERSON, from: 'draft', to: 'ready' },
      { type: 'event', id: LIFESPAN, from: 'draft', to: 'ready' },
    ]);
    expect(readiness('entities', PERSON)).toBe('ready');
    expect(readiness('events', LIFESPAN)).toBe('ready');
    expect(versions('entity_versions', 'entity_id', PERSON)).toHaveLength(1);
  });
});

describe('undo of a discard', () => {
  it('puts the discarded changes back', async () => {
    const { ws, edit, versions, archived, readiness } = await published();
    await edit([
      rename('Abu Bakr as-Siddiq'),
      { op: 'remove_rule', ruleId: DEATH_RULE },
      saveRuleOp(NEW_RULE, beforeRule(LIFESPAN, BADR)),
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'draft' },
    ]);
    const discarded = await edit([revert('entity', PERSON)]);

    await undoEdit(ws.deps, { editId: discarded.editId });

    const names = versions('entity_versions', 'entity_id', PERSON);
    expect(names.at(-1)).toMatchObject({ revision: 4, display_name: 'Abu Bakr as-Siddiq' });
    expect(archived('timing_rules', DEATH_RULE)).toBe(true);
    expect(archived('timing_rules', NEW_RULE)).toBe(false);
    expect(readiness('entities', PERSON)).toBe('draft');
    expect(readiness('events', LIFESPAN)).toBe('draft');
  });

  it('puts back a part that was both changed and removed', async () => {
    const { ws, edit, versions, archived } = await published();
    await edit([changedParticipation()]);
    await edit([{ op: 'remove_participation', participationId: IN_HIJRA }]);
    const discarded = await edit([revert('event', HIJRA)]);
    expect(archived('participations', IN_HIJRA)).toBe(false);

    await undoEdit(ws.deps, { editId: discarded.editId });

    expect(archived('participations', IN_HIJRA)).toBe(true);
    expect(versions('participation_versions', 'participation_id', IN_HIJRA).at(-1)).toMatchObject({
      headline: 'Changed',
    });
  });
});

describe('the discard preview', () => {
  it('lists exactly what the save then changes', async () => {
    const { ws, edit } = await published();
    await edit([
      {
        op: 'save_event',
        version: { ...eventVersion(HIJRA, 'The Hijra, 622'), summary: 'A journey' },
        citations: [],
      },
      { op: 'remove_participation', participationId: OTHER_IN_HIJRA },
      participationOp(NEW_IN_HIJRA, OTHER, HIJRA),
      saveRuleOp(BIRTH_RULE, beforeRule(LIFESPAN, BADR)),
    ]);
    await edit([saveRuleOp(NEW_RULE, beforeRule(HIJRA, BADR))]);

    const listed = await preview(ws, 'event', HIJRA);
    const writes = ws.applied.length;
    const saved = await edit([revert('event', HIJRA)]);

    expect(ws.applied).toHaveLength(writes + 1);
    expect(listed).toEqual({
      release: 1,
      fields: ['Title', 'Summary'],
      restored: ['Umar as leader'],
      removed: ['Umar as participant', 'A timing rule'],
      backOnSite: false,
    });
    // What it lists is what the save changed: the parts put back and the parts taken out.
    const idsOf = (change: string) =>
      saved.changedRecords.filter((record) => record.change === change).map((record) => record.id);
    expect(idsOf('unarchived')).toEqual([OTHER_IN_HIJRA]);
    expect(idsOf('archived').sort()).toEqual([NEW_IN_HIJRA, NEW_RULE].sort());
    expect(idsOf('restored')).toEqual([HIJRA]);
  });

  it('writes nothing, and refuses as the edit would', async () => {
    const { ws, edit } = await published();
    await edit([retitle(HIJRA, 'The Hijra, 622')]);
    const writes = ws.applied.length;
    expect(await preview(ws, 'event', HIJRA)).toMatchObject({ release: 1, fields: ['Title'] });
    expect(ws.applied).toHaveLength(writes);

    await expect(preview(ws, 'event', BADR)).rejects.toMatchObject({
      kind: 'invalid',
      problems: [{ type: 'event', id: BADR, reason: 'has no changes since release 1' }],
    });
  });
});

describe('working copies', () => {
  it('are gone for the item and its parts after a discard', async () => {
    const { ws, edit } = await published();
    await edit([
      retitle(HIJRA, 'The Hijra, 622'),
      { op: 'remove_participation', participationId: OTHER_IN_HIJRA },
    ]);
    const copy = (targetType: string, target: string, field: string) => {
      ws.seed('rich_text_working_copies', { target_type: targetType, target_id: target, field });
    };
    copy('event', HIJRA, 'body');
    copy('participation', OTHER_IN_HIJRA, 'narrative');
    copy('participation', IN_HIJRA, 'narrative');
    copy('event', BADR, 'body');

    await edit([revert('event', HIJRA)]);

    // The copies of the discarded item and of its parts are gone; another event keeps its own.
    expect(ws.rows('rich_text_working_copies').map((row) => row.target_id)).toEqual([BADR]);
  });
});

describe('what an editor and the workspace ask of the release', () => {
  it('says whether an item or a part differs from what the release holds', async () => {
    const { ws, edit } = await published();
    const pin = async (type: 'entity' | 'event', target: string) =>
      readReleasePin(ws.deps, await readLivePins(ws.deps.repos), type, target);

    expect(await pin('event', HIJRA)).toEqual({ release: 1, changed: false });
    await edit([{ op: 'remove_participation', participationId: IN_HIJRA }]);
    expect(await pin('event', HIJRA)).toEqual({ release: 1, changed: true });
    await edit([revert('event', HIJRA)]);
    expect(await pin('event', HIJRA)).toEqual({ release: 1, changed: false });
    await edit([createEventOp(id(12), 'new-event', 'New')]);
    expect(await pin('event', id(12))).toBeNull();
  });

  it('finds the items whose newer revision holds what the release holds', async () => {
    const { ws, edit } = await published();
    await edit([retitle(HIJRA, 'The Hijra, 622'), retitle(BADR, 'Badr, 624')]);
    await edit([retitle(BADR, 'Badr, 625')]);
    await edit([revert('event', HIJRA)]);
    const pins = (await readLivePins(ws.deps.repos))?.revisions ?? new Map<string, number>();

    const same = await unchangedSincePin(
      ws.deps,
      [
        { type: 'event', id: HIJRA, revision: 3 },
        { type: 'event', id: BADR, revision: 3 },
      ],
      pins,
    );

    expect([...same]).toEqual([`event:${HIJRA}`]);
  });
});
