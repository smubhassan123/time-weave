import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from '@/shared/helpers';
import { RICH_TEXT_SCHEMA_VERSION, workspaceEditSchema } from '@/shared/model';
import type { Operation } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  accountOf,
  ANY_TIME,
  beforeRule,
  createEntityOp,
  createEventOp,
  entityVersion,
  eventVersion,
  honorificNode,
  id,
  mentionNode,
  participationOp,
  saveComparisonOp,
  saveRuleOp,
  storyOf,
  textNode,
} from './testing/builders';
import { ARCHIVED_ROLE, createMemoryWorkspace } from './testing/memory-workspace';

const PERSON = id(1);
const LIFESPAN = id(2);
const HIJRA = id(3);
const BADR = id(4);
const RULE = id(5);
const SOURCE = id(6);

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
  return { ws, edit, refusal };
}

/** A person with a lifespan and two events, all saved. */
async function withHistory() {
  const context = setup();
  await context.edit([
    createEntityOp(PERSON, LIFESPAN),
    createEventOp(HIJRA),
    createEventOp(BADR, 'the-battle-of-badr', 'The Battle of Badr'),
  ]);
  return context;
}

describe('saving an edit', () => {
  it('creates an entity with its lifespan event, revision 1 of each, in one transaction', async () => {
    const { ws, edit } = setup();
    const result = await edit([createEntityOp(PERSON, LIFESPAN)], 'Add Abu Bakr');

    expect(ws.applied).toHaveLength(1);
    expect(result.changedRecords).toEqual([
      { type: 'entity', id: PERSON, revision: 1, change: 'created' },
      { type: 'event', id: LIFESPAN, revision: 1, change: 'created' },
    ]);
    expect(ws.rows('entities')).toMatchObject([
      { id: PERSON, entity_type: 'person', lifespan_event_id: LIFESPAN, readiness: 'draft' },
    ]);
    expect(ws.rows('events')).toMatchObject([
      { id: LIFESPAN, owner_entity_id: PERSON, readiness: 'draft' },
    ]);
    expect(ws.rows('entity_versions')).toMatchObject([{ entity_id: PERSON, revision: 1 }]);
    expect(ws.rows('event_versions')).toMatchObject([
      { event_id: LIFESPAN, revision: 1, display_class: 'lifespan', kind: 'duration' },
    ]);
    expect(ws.rows('workspace_edits')).toMatchObject([
      { id: result.editId, summary: 'Add Abu Bakr', undoes_edit_id: null },
    ]);
  });

  it('sets current_revision with a first revision, and moves it with each save', async () => {
    const { ws, edit } = setup();
    await edit([createEntityOp(PERSON, LIFESPAN)]);
    const current = (table: 'entities' | 'events', rowId: string) =>
      ws.rows(table).find((row) => row.id === rowId)?.current_revision;
    expect([current('entities', PERSON), current('events', LIFESPAN)]).toEqual([1, 1]);

    await edit([
      { op: 'save_entity', version: entityVersion(PERSON, 'Abu Bakr 2'), citations: [] },
    ]);
    await edit([
      { op: 'save_entity', version: entityVersion(PERSON, 'Abu Bakr 3'), citations: [] },
    ]);

    expect(current('entities', PERSON)).toBe(3);
    expect(current('events', LIFESPAN)).toBe(1);
  });

  it('a contradictory edit still saves', async () => {
    const { ws, edit } = await withHistory();
    // A ends before B starts, and B ends before A starts: no timeline satisfies both.
    const result = await edit([
      saveRuleOp(id(10), beforeRule(HIJRA, BADR)),
      saveRuleOp(id(11), beforeRule(BADR, HIJRA)),
    ]);

    expect(result.changedRecords).toEqual([
      { type: 'timing_rule', id: id(10), revision: 1, change: 'created' },
      { type: 'timing_rule', id: id(11), revision: 1, change: 'created' },
    ]);
    expect(ws.rows('timing_rule_versions')).toHaveLength(2);
    expect(ws.rows('timing_rules')).toMatchObject([
      { id: id(10), archived_at: null },
      { id: id(11), archived_at: null },
    ]);
  });

  it('replacing a rule deactivates the old version: only the highest revision is active', async () => {
    const { ws, edit } = await withHistory();
    await edit([saveRuleOp(RULE, beforeRule(HIJRA, BADR, true))]);
    const result = await edit([saveRuleOp(RULE, beforeRule(HIJRA, BADR, false))]);

    expect(result.changedRecords).toEqual([
      { type: 'timing_rule', id: RULE, revision: 2, change: 'revised' },
    ]);
    const current = await ws.deps.repos.timingRules.getCurrent(RULE);
    expect(current).toMatchObject({ revision: 2, definition: { strict: false } });
    // The old version is kept, unchanged, as history; it is just no longer the current one.
    expect(await ws.deps.repos.timingRules.getVersion(RULE, 1)).toMatchObject({
      definition: { strict: true },
    });
    expect(ws.rows('timing_rule_versions')).toHaveLength(2);
    expect(ws.rows('timing_rules')).toHaveLength(1);
  });

  it('writes one new revision per save, citing the sources it was given', async () => {
    const { ws, edit } = await withHistory();
    await edit([{ op: 'save_source', sourceId: SOURCE, version: sourceVersion() }]);
    await edit([{ op: 'save_entity', version: entityVersion(PERSON, 'Abu Bakr'), citations: [] }]);
    const result = await edit([
      {
        op: 'save_entity',
        version: entityVersion(PERSON, 'Abu Bakr as-Siddiq'),
        citations: [{ sourceId: SOURCE }],
      },
    ]);

    expect(result.changedRecords).toEqual([
      { type: 'entity', id: PERSON, revision: 3, change: 'revised' },
    ]);
    expect(ws.rows('entity_versions').map((row) => row.revision)).toEqual([1, 2, 3]);
    expect(ws.rows('source_links')).toEqual([
      expect.objectContaining({
        source_id: SOURCE,
        target_type: 'entity',
        target_id: PERSON,
        target_revision: 3,
      }),
    ]);
  });

  it('saves a new source and cites it, where in it, in the one edit, and on a date rule too', async () => {
    const { ws, edit } = await withHistory();
    const result = await edit([
      { op: 'save_source', sourceId: SOURCE, version: sourceVersion() },
      {
        op: 'save_entity',
        version: entityVersion(PERSON, 'Abu Bakr'),
        citations: [{ sourceId: SOURCE, locator: 'vol. 2, p. 12' }],
      },
      {
        ...saveRuleOp(id(60), beforeRule(HIJRA, BADR)),
        citations: [{ sourceId: SOURCE }],
      },
    ]);

    expect(result.changedRecords.map((change) => [change.type, change.change])).toEqual(
      expect.arrayContaining([
        ['source', 'created'],
        ['entity', 'revised'],
        ['timing_rule', 'created'],
      ]),
    );
    expect(
      ws.rows('source_links').map((row) => [row.target_type, row.source_id, row.locator]),
    ).toEqual(
      expect.arrayContaining([
        ['entity', SOURCE, 'vol. 2, p. 12'],
        ['timing_rule', SOURCE, null],
      ]),
    );
  });

  it('refuses a citation of a source that does not exist, and a locator that is only blanks', async () => {
    const { edit } = await withHistory();
    await expect(
      edit([
        {
          op: 'save_entity',
          version: entityVersion(PERSON, 'Abu Bakr'),
          citations: [{ sourceId: id(99) }],
        },
      ]),
    ).rejects.toBeInstanceOf(WorkspaceEditError);
    expect(
      workspaceEditSchema.safeParse({
        summary: 'x',
        operations: [
          {
            op: 'save_entity',
            version: entityVersion(PERSON, 'Abu Bakr'),
            citations: [{ sourceId: SOURCE, locator: '   ' }],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('copies an event attachment into the new revision, and drops the autosaved copy', async () => {
    const { ws, edit } = await withHistory();
    ws.seed('event_assets', { event_id: HIJRA, revision: 1, asset_id: id(20), ordering: 0 });
    ws.seed('rich_text_working_copies', { target_type: 'event', target_id: HIJRA, field: 'body' });
    ws.seed('rich_text_working_copies', { target_type: 'event', target_id: BADR, field: 'body' });

    await edit([
      { op: 'save_event', version: eventVersion(HIJRA, 'The Hijra (622)'), citations: [] },
    ]);

    expect(ws.rows('event_assets')).toMatchObject([
      { event_id: HIJRA, revision: 1, asset_id: id(20) },
      { event_id: HIJRA, revision: 2, asset_id: id(20) },
    ]);
    expect(ws.rows('rich_text_working_copies')).toMatchObject([{ target_id: BADR }]);
  });

  it('derives the rich-text and search columns with the shared editor functions', async () => {
    const { ws, edit } = setup();
    const entity = {
      ...entityVersion(PERSON),
      aliases: ['Atiq'],
      names: { version: 1 as const, english: 'Abu Bakr', transliteration: 'Abū Bakr' },
      about: storyOf(
        textNode('Here is '),
        mentionNode(PERSON),
        honorificNode('companion'),
        textNode(' of Mecca.'),
      ),
    };
    await edit([{ ...createEntityOp(PERSON, LIFESPAN), version: entity }]);

    expect(ws.rows('entity_versions')).toMatchObject([
      {
        name_search: normalizeSearchText('Abu Bakr Atiq Abū Bakr'),
        about_schema_version: RICH_TEXT_SCHEMA_VERSION,
        about_refs: { entities: [PERSON], events: [], sources: [], assets: [] },
      },
    ]);
    expect(ws.rows('event_versions')).toMatchObject([
      { body: null, body_refs: null, title_search: normalizeSearchText("Abu Bakr's life") },
    ]);
  });

  it('stores the chosen avatar key on the entity version, and null when there is none', async () => {
    const { ws, edit } = await withHistory();
    await edit([
      {
        op: 'save_entity',
        version: { ...entityVersion(PERSON), honorificKey: 'companion', avatarKey: 'star-badr' },
        citations: [],
      },
    ]);
    await edit([
      {
        op: 'save_entity',
        version: { ...entityVersion(PERSON), honorificKey: null },
        citations: [],
      },
    ]);
    expect(ws.rows('entity_versions').map((row) => row.avatar_key)).toEqual([
      null,
      'star-badr',
      null,
    ]);
  });

  it('indexes the title in both scripts, and derives an account and a path note', async () => {
    const { ws, edit } = await withHistory();
    await edit([
      { op: 'save_event', version: { ...eventVersion(HIJRA), titleAr: 'الهجرة' }, citations: [] },
      {
        ...participationOp(id(70), PERSON, HIJRA),
        version: {
          ...participationOp(id(70), PERSON, HIJRA).version,
          narrative: accountOf(textNode('With '), mentionNode(PERSON)),
        },
      },
      {
        op: 'save_reading_path',
        pathId: id(50),
        slug: 'early',
        version: { title: 'Early', summary: null, perspectiveEntityId: null },
        items: [
          {
            itemId: id(60),
            position: 0,
            eventId: HIJRA,
            endpoint: null,
            narrative: accountOf(mentionNode(PERSON)),
            perspectiveEntityId: null,
          },
        ],
      },
    ]);

    expect(ws.rows('event_versions').find((row) => row.revision === 2)).toMatchObject({
      title_search: normalizeSearchText('The Hijra الهجرة'),
    });
    expect(ws.rows('participation_versions')).toMatchObject([
      { narrative_text: 'With Abu Bakr', narrative_refs: { entities: [PERSON] } },
    ]);
    expect(ws.rows('reading_path_items')).toMatchObject([
      {
        narrative_schema_version: RICH_TEXT_SCHEMA_VERSION,
        narrative_refs: { entities: [PERSON] },
      },
    ]);
  });

  it('writes no derived text or search column that nothing reads', async () => {
    const { ws, edit } = await withHistory();
    await edit([
      {
        op: 'save_event',
        version: { ...eventVersion(HIJRA), body: storyOf(textNode('The story')) },
        citations: [],
      },
      {
        ...participationOp(id(70), PERSON, HIJRA),
        version: {
          ...participationOp(id(70), PERSON, HIJRA).version,
          narrative: accountOf(textNode('An account')),
        },
      },
      {
        op: 'save_reading_path',
        pathId: id(50),
        slug: 'early',
        version: { title: 'Early', summary: null, perspectiveEntityId: null },
        items: [
          {
            itemId: id(60),
            position: 0,
            eventId: HIJRA,
            endpoint: null,
            narrative: accountOf(textNode('A note')),
            perspectiveEntityId: null,
          },
        ],
      },
    ]);
    const entity = { ...entityVersion(PERSON), about: storyOf(textNode('About')) };
    await edit([{ op: 'save_entity', version: entity, citations: [] }]);

    const written = [
      ...ws.rows('entity_versions'),
      ...ws.rows('event_versions'),
      ...ws.rows('participation_versions'),
      ...ws.rows('reading_path_items'),
    ];
    for (const row of written) {
      for (const dropped of [
        'about_text',
        'about_search',
        'body_text',
        'body_search',
        'narrative_search',
        'note_text',
        'note_search',
      ]) {
        expect(row).not.toHaveProperty(dropped);
      }
    }
    expect(
      ws.rows('event_versions').find((row) => row.event_id === HIJRA && row.revision === 2),
    ).toMatchObject({
      body_schema_version: RICH_TEXT_SCHEMA_VERSION,
      body_refs: { entities: [] },
    });
    expect(ws.rows('participation_versions').at(-1)).toMatchObject({
      narrative_text: 'An account',
    });
    expect(ws.rows('reading_path_items')).not.toContainEqual(
      expect.objectContaining({ narrative_text: expect.anything() as unknown }),
    );
    expect(ws.rows('entity_versions').at(-1)).toMatchObject({
      about_schema_version: RICH_TEXT_SCHEMA_VERSION,
    });
  });

  it('reads a mention of a duplicate as the entity it redirects to', async () => {
    const { ws, edit, refusal } = await withHistory();
    const other = id(80);
    await edit([createEntityOp(other, id(81), 'abu-bakr-2', 'Abu Bakr (duplicate)')]);
    await edit([{ op: 'archive', type: 'entity', id: other, redirectTo: PERSON }]);
    await edit([
      {
        op: 'save_event',
        version: { ...eventVersion(HIJRA), body: storyOf(mentionNode(other)) },
        citations: [],
      },
    ]);
    expect(ws.rows('event_versions').at(-1)).toMatchObject({ body_refs: { entities: [other] } });

    await edit([{ op: 'archive', type: 'entity', id: PERSON }]);
    const archived = await refusal([
      {
        op: 'save_event',
        version: { ...eventVersion(BADR), body: storyOf(mentionNode(PERSON)) },
        citations: [],
      },
    ]);
    expect(archived.kind).toBe('invalid');
    expect(archived.problems).toEqual([
      { type: 'entity', id: PERSON, reason: 'a mentioned entity is archived' },
    ]);
  });

  it('refuses a text that mentions something unknown, or is not a valid rich text', async () => {
    const { ws, refusal } = await withHistory();
    const applied = ws.applied.length;
    const event = (body: ReturnType<typeof storyOf>): Operation => ({
      op: 'save_event',
      version: { ...eventVersion(HIJRA), body },
      citations: [],
    });

    const unknownEntity = await refusal([event(storyOf(mentionNode(id(99))))]);
    expect(unknownEntity.kind).toBe('invalid');
    expect(unknownEntity.problems).toEqual([
      { type: 'entity', id: id(99), reason: 'a mentioned entity does not exist' },
    ]);
    const unknownHonorific = await refusal([event(storyOf(honorificNode('salawat')))]);
    expect(unknownHonorific.problems[0]?.reason).toContain('unknown honorific "salawat"');
    const missingSource = await refusal([
      event(storyOf({ type: 'citation', attrs: { sourceId: id(98), locator: null } })),
    ]);
    expect(missingSource.problems).toEqual([
      { type: 'source', id: id(98), reason: 'a source the story text cites does not exist' },
    ]);
    expect(ws.applied).toHaveLength(applied);
  });

  it('lets a text mention an entity created earlier in the same edit', async () => {
    const { ws, edit } = setup();
    await edit([
      createEntityOp(PERSON, LIFESPAN),
      {
        ...createEventOp(HIJRA),
        version: { ...eventVersion(HIJRA), body: storyOf(mentionNode(PERSON)) },
      },
    ]);
    expect(ws.rows('event_versions').at(-1)).toMatchObject({ body_refs: { entities: [PERSON] } });
  });

  it('checks every entity write against the conventions', async () => {
    const { ws, refusal } = setup();
    const create = (version: ReturnType<typeof entityVersion>): Operation => ({
      ...createEntityOp(PERSON, LIFESPAN),
      version,
    });
    const base = entityVersion(PERSON);

    const noEnglish = await refusal([create({ ...base, names: { version: 1 } })]);
    expect(noEnglish.kind).toBe('invalid');
    expect(noEnglish.problems).toEqual([
      { type: 'entity', id: PERSON, reason: expect.stringContaining('names english') as string },
    ]);
    const unknownKey = await refusal([
      create({ ...base, names: { version: 1, english: 'A', nickname: 'B' } }),
    ]);
    expect(unknownKey.problems[0]?.reason).toContain('names');
    const honorificInName = await refusal([
      create({ ...base, names: { version: 1, english: 'Abu Bakr (ra)' } }),
    ]);
    expect(honorificInName.problems[0]?.reason).toContain('honorific');
    const badKey = await refusal([create({ ...base, honorificKey: 'salawat' })]);
    expect(badKey.problems[0]?.reason).toContain('honorific key "salawat"');
    const badPolicy = await refusal([create({ ...base, imageryPolicy: 'sometimes' })]);
    expect(badPolicy.problems[0]?.reason).toContain('imagery policy "sometimes"');
    const prophet = await refusal([
      create({ ...base, honorificKey: 'the-prophet', imageryPolicy: 'allowed' }),
    ]);
    expect(prophet.problems).toEqual([
      {
        type: 'entity',
        id: PERSON,
        reason: 'Figurative images of a prophet can never be allowed',
      },
    ]);
    expect(ws.applied).toHaveLength(0);
  });

  it('refuses an ongoing life for a type that cannot be ongoing, new or saved again', async () => {
    const { edit, refusal } = await withHistory();
    const ongoing = { ...entityVersion(PERSON), isOngoing: true };
    const created = await refusal([
      {
        ...createEntityOp(id(60), id(61), 'omar', 'Omar'),
        version: { ...ongoing, entityId: id(60) },
      },
    ]);
    expect(created.problems).toEqual([
      { type: 'entity', id: id(60), reason: 'a person cannot be ongoing' },
    ]);
    const saved = await refusal([{ op: 'save_entity', version: ongoing, citations: [] }]);
    expect(saved.problems).toEqual([
      { type: 'entity', id: PERSON, reason: 'a person cannot be ongoing' },
    ]);
    // A type that can be ongoing may be.
    await edit([
      {
        ...createEntityOp(id(62), id(63), 'quraysh', 'Quraysh'),
        entityType: 'polity',
        version: { ...ongoing, entityId: id(62) },
      },
    ]);
  });

  it('checks an entity that is saved again, too', async () => {
    const { edit, refusal } = await withHistory();
    await edit([
      {
        op: 'save_entity',
        version: {
          ...entityVersion(PERSON),
          honorificKey: 'the-prophet',
          imageryPolicy: 'default',
        },
        citations: [],
      },
    ]);
    const failure = await refusal([
      {
        op: 'save_entity',
        version: {
          ...entityVersion(PERSON),
          honorificKey: 'the-prophet',
          imageryPolicy: 'allowed',
        },
        citations: [],
      },
    ]);
    expect(failure.kind).toBe('invalid');
  });

  it('lets a rule point at an event created earlier in the same edit', async () => {
    const { ws, edit } = setup();
    await edit([
      createEventOp(HIJRA),
      createEventOp(BADR, 'badr', 'Badr'),
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
    ]);
    expect(ws.rows('timing_rule_versions')).toMatchObject([{ rule_id: RULE, event_a_id: HIJRA }]);
  });

  it('never writes to a release, result, site-state, or operations table', async () => {
    const { ws, edit } = await withHistory();
    await edit([createEventOp(id(70), 'spare', 'Spare')]);
    await edit([
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
      participationOp(id(30), PERSON, HIJRA),
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'ready' },
      { op: 'archive', type: 'event', id: id(70) },
    ]);
    const tables = ws.applied.flatMap((plan) =>
      plan.steps.flatMap((step) => (step.op === 'delete_working_copies' ? [] : [step.table])),
    );
    expect(tables).toEqual(expect.arrayContaining(['timing_rules', 'participations', 'events']));
    expect(tables.filter((table) => /release|result|site_state|operation/.test(table))).toEqual([]);
  });
});

describe('refusing an edit', () => {
  it('refuses a reference to a missing or archived item, lists every problem, and writes nothing', async () => {
    const { ws, edit, refusal } = await withHistory();
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const applied = ws.applied.length;

    const failure = await refusal([
      saveRuleOp(RULE, beforeRule(HIJRA, BADR)),
      saveRuleOp(id(11), beforeRule(HIJRA, id(99))),
      participationOp(id(30), PERSON, HIJRA, ARCHIVED_ROLE),
    ]);

    expect(failure.kind).toBe('invalid');
    expect(failure.problems).toEqual([
      { type: 'event', id: BADR, reason: 'an event of rule ' + RULE + ' is archived' },
      { type: 'event', id: id(99), reason: `an event of rule ${id(11)} does not exist` },
      expect.objectContaining({ type: 'role', id: ARCHIVED_ROLE }),
    ]);
    expect(ws.applied).toHaveLength(applied);
    expect(ws.rows('timing_rules')).toEqual([]);
  });

  it('refuses to edit an archived item, and a record changed twice in one edit', async () => {
    const { edit, refusal } = await withHistory();
    await edit([{ op: 'archive', type: 'event', id: BADR }]);

    const archived = await refusal([
      { op: 'save_event', version: eventVersion(BADR, 'Badr'), citations: [] },
    ]);
    expect(archived.kind).toBe('refused');

    const twice = await refusal([
      { op: 'save_entity', version: entityVersion(PERSON), citations: [] },
      { op: 'save_entity', version: entityVersion(PERSON, 'Again'), citations: [] },
    ]);
    expect(twice.problems).toEqual([
      { type: 'entity', id: PERSON, reason: 'is changed twice in one edit' },
    ]);
  });

  it('refuses a taken id or slug, and a save of something that does not exist', async () => {
    const { refusal } = await withHistory();
    const taken = await refusal([
      createEventOp(HIJRA, 'another-slug'),
      createEventOp(id(40), 'the-hijra'),
      createEventOp(id(41), 'new-slug'),
      createEventOp(id(42), 'new-slug'),
    ]);
    expect(taken.kind).toBe('conflict');
    expect(taken.problems.map((problem) => problem.id)).toEqual([HIJRA, id(40), id(42)]);

    const missing = await refusal([
      { op: 'save_event', version: eventVersion(id(99)), citations: [] },
    ]);
    expect(missing.kind).toBe('not_found');
  });

  it('refuses a lifespan event that is not a lifespan, and the reverse', async () => {
    const { refusal } = await withHistory();
    const plain = await refusal([
      {
        op: 'create_event',
        slug: 'x',
        version: eventVersion(id(40), 'X', 'lifespan'),
        citations: [],
      },
      { op: 'save_event', version: eventVersion(HIJRA, 'The Hijra', 'lifespan'), citations: [] },
      { op: 'save_event', version: eventVersion(LIFESPAN, 'Life', 'period'), citations: [] },
    ]);
    expect(plain.problems.map((problem) => problem.id)).toEqual([id(40), HIJRA, LIFESPAN]);
  });

  it('refuses input that does not parse, with the reason for each field', async () => {
    const { ws } = setup();
    const failure: unknown = await saveEdit(ws.deps, { summary: ' ', operations: [] }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    expect((failure as WorkspaceEditError).kind).toBe('invalid');
    expect((failure as WorkspaceEditError).problems.map((problem) => problem.reason)).toEqual([
      expect.stringContaining('summary'),
      expect.stringContaining('operations'),
    ]);
  });

  it('refuses an edit that changes nothing', async () => {
    const { refusal } = await withHistory();
    const failure = await refusal([
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'draft' },
    ]);
    expect(failure.problems).toEqual([{ type: 'edit', id: '', reason: 'changes nothing' }]);
  });
});

describe('participations', () => {
  it('creates a participation, then writes its next revision', async () => {
    const { ws, edit } = await withHistory();
    await edit([participationOp(id(30), PERSON, HIJRA, 'leader')]);
    const result = await edit([participationOp(id(30), PERSON, HIJRA, 'leader')]);

    expect(result.changedRecords).toEqual([
      { type: 'participation', id: id(30), revision: 2, change: 'revised' },
    ]);
    expect(ws.rows('participations')).toHaveLength(1);
    expect(ws.rows('participation_versions').map((row) => row.revision)).toEqual([1, 2]);
  });

  it('keeps the entity, event, and role of a participation, and gives a role once', async () => {
    const { edit, refusal } = await withHistory();
    await edit([participationOp(id(30), PERSON, HIJRA, 'leader')]);

    const changed = await refusal([participationOp(id(30), PERSON, HIJRA, 'participant')]);
    expect(changed.problems).toEqual([
      expect.objectContaining({ type: 'participation', id: id(30) }),
    ]);
    expect(changed.problems[0]?.reason).toContain('change_participation_role');

    const duplicate = await refusal([participationOp(id(31), PERSON, HIJRA, 'leader')]);
    expect(duplicate.kind).toBe('conflict');
  });

  it('changing a role archives the old participation and copies its content and sources', async () => {
    const { ws, edit } = await withHistory();
    await edit([{ op: 'save_source', sourceId: SOURCE, version: sourceVersion() }]);
    await edit([
      {
        ...participationOp(id(30), PERSON, HIJRA, 'participant'),
        version: {
          ...participationOp(id(30), PERSON, HIJRA, 'participant').version,
          headline: 'He went',
        },
        citations: [{ sourceId: SOURCE }],
      },
    ]);

    const result = await edit([
      {
        op: 'change_participation_role',
        participationId: id(30),
        newParticipationId: id(31),
        roleKey: 'leader',
      },
    ]);

    expect(result.changedRecords).toEqual([
      { type: 'participation', id: id(30), revision: 1, change: 'archived' },
      { type: 'participation', id: id(31), revision: 1, change: 'created' },
    ]);
    expect(ws.rows('participations')).toMatchObject([
      { id: id(30), role_key: 'participant', archived_at: ANY_TIME },
      { id: id(31), role_key: 'leader', archived_at: null },
    ]);
    expect(ws.rows('participation_versions')).toMatchObject([
      { participation_id: id(30), revision: 1 },
      { participation_id: id(31), revision: 1, role_key: 'leader', headline: 'He went' },
    ]);
    expect(ws.rows('source_links').map((row) => [row.target_id, row.source_id])).toEqual([
      [id(30), SOURCE],
      [id(31), SOURCE],
    ]);
  });

  it('removing a participation removes only that participation', async () => {
    const { ws, edit } = await withHistory();
    await edit([
      participationOp(id(30), PERSON, HIJRA, 'leader'),
      participationOp(id(31), PERSON, HIJRA, 'participant'),
    ]);
    await edit([{ op: 'remove_participation', participationId: id(30) }]);

    expect(ws.rows('participations')).toMatchObject([
      { id: id(30), archived_at: ANY_TIME },
      { id: id(31), archived_at: null },
    ]);
    expect(ws.rows('entities')).toMatchObject([{ archived_at: null }]);
    expect(ws.rows('events')).toMatchObject([
      { archived_at: null },
      { archived_at: null },
      { archived_at: null },
    ]);
    expect(ws.rows('participation_versions')).toHaveLength(2);
  });
});

describe('readiness', () => {
  it('setting an entity ready sets its lifespan event too, and logs both', async () => {
    const { ws, edit } = await withHistory();
    const result = await edit([
      { op: 'set_readiness', type: 'entity', id: PERSON, readiness: 'ready' },
    ]);

    expect(result.readinessChanges).toEqual([
      { type: 'entity', id: PERSON, from: 'draft', to: 'ready' },
      { type: 'event', id: LIFESPAN, from: 'draft', to: 'ready' },
    ]);
    expect(ws.rows('entities')).toMatchObject([{ readiness: 'ready' }]);
    expect(ws.rows('events')).toMatchObject([
      { id: LIFESPAN, readiness: 'ready' },
      { id: HIJRA, readiness: 'draft' },
      { id: BADR, readiness: 'draft' },
    ]);
    expect(ws.rows('workspace_edits').at(-1)).toMatchObject({ changed_records: [] });
  });

  it('refuses to set a lifespan event directly', async () => {
    const { refusal } = await withHistory();
    const failure = await refusal([
      { op: 'set_readiness', type: 'event', id: LIFESPAN, readiness: 'ready' },
    ]);
    expect(failure.kind).toBe('refused');
    expect(failure.problems[0]?.reason).toContain("entity's");
  });

  it('marks a plain event and a reading path ready', async () => {
    const { ws, edit } = await withHistory();
    await edit([
      {
        op: 'save_reading_path',
        pathId: id(50),
        slug: 'the-early-years',
        version: { title: 'The early years', summary: null, perspectiveEntityId: PERSON },
        items: [],
      },
    ]);
    const result = await edit([
      { op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'ready' },
      { op: 'set_readiness', type: 'reading_path', id: id(50), readiness: 'ready' },
    ]);
    expect(result.readinessChanges.map((change) => change.type)).toEqual(['event', 'reading_path']);
    expect(ws.rows('reading_paths')).toMatchObject([{ readiness: 'ready' }]);
  });
});

describe('reading paths', () => {
  it('writes the items of each revision, and needs a slug only when it is new', async () => {
    const { ws, edit, refusal } = await withHistory();
    const item = (n: number, eventId: string) => ({
      itemId: id(60 + n),
      position: n,
      eventId,
      endpoint: null,
      narrative: null,
      perspectiveEntityId: null,
    });
    const path = (slug: string | undefined, items: ReturnType<typeof item>[]): Operation => ({
      op: 'save_reading_path',
      pathId: id(50),
      ...(slug === undefined ? {} : { slug }),
      version: { title: 'The early years', summary: null, perspectiveEntityId: null },
      items,
    });

    const missingSlug = await refusal([path(undefined, [])]);
    expect(missingSlug.problems[0]?.reason).toContain('slug');

    await edit([path('early', [item(0, HIJRA)])]);
    await edit([path(undefined, [item(0, HIJRA), item(1, BADR)])]);

    expect(ws.rows('reading_path_versions').map((row) => row.revision)).toEqual([1, 2]);
    expect(ws.rows('reading_path_items').map((row) => [row.revision, row.position])).toEqual([
      [1, 0],
      [2, 0],
      [2, 1],
    ]);
    const renamed = await refusal([path('another', [])]);
    expect(renamed.problems[0]?.reason).toContain('keeps its slug');
  });
});

describe('reordering a reading path', () => {
  const step = (n: number, eventId: string, position: number) => ({
    itemId: id(60 + n),
    position,
    eventId,
    endpoint: null,
    narrative: null,
    perspectiveEntityId: null,
  });
  const path = (items: ReturnType<typeof step>[], slug?: string): Operation => ({
    op: 'save_reading_path',
    pathId: id(50),
    ...(slug === undefined ? {} : { slug }),
    version: { title: 'The early years', summary: null, perspectiveEntityId: null },
    items,
  });

  it('keeps the id of each step and only rewrites the positions', async () => {
    const { ws, edit } = await withHistory();
    await edit([path([step(0, HIJRA, 0), step(1, BADR, 1)], 'early')]);
    await edit([path([step(1, BADR, 0), step(0, HIJRA, 1)])]);

    const positionsOf = (revision: number) =>
      Object.fromEntries(
        ws
          .rows('reading_path_items')
          .filter((row) => row.revision === revision)
          .map((row): [string, unknown] => [String(row.item_id), row.position]),
      );
    expect(positionsOf(1)).toEqual({ [id(60)]: 0, [id(61)]: 1 });
    expect(positionsOf(2)).toEqual({ [id(61)]: 0, [id(60)]: 1 });
  });

  it('adds no timing rule: the order of a path is editorial', async () => {
    const { ws, edit } = await withHistory();
    await edit([path([step(0, HIJRA, 0), step(1, BADR, 1)], 'early')]);
    await edit([path([step(1, BADR, 0), step(0, HIJRA, 1)])]);

    expect(ws.rows('timing_rules')).toEqual([]);
    expect(ws.rows('timing_rule_versions')).toEqual([]);
    const tables = new Set(
      ws.applied.flatMap((plan) =>
        plan.steps.flatMap((planned) => ('table' in planned ? [planned.table] : [])),
      ),
    );
    expect([...tables].filter((table) => table.startsWith('timing_rule'))).toEqual([]);
  });
});

describe('featured comparisons', () => {
  const OTHER = id(10);
  const COMPARISON = id(90);

  async function withTwoLives() {
    const context = await withHistory();
    await context.edit([createEntityOp(OTHER, id(11), 'umar', 'Umar')]);
    return context;
  }

  it('is created as a draft with its first revision, and a window is stored as range text', async () => {
    const { ws, edit } = await withTwoLives();
    const op = saveComparisonOp(COMPARISON, [PERSON, OTHER]);
    const window = {
      lower: '-42521587200',
      lowerInclusive: true,
      upper: '-42400000000',
      upperInclusive: false,
    };
    const result = await edit([{ ...op, version: { ...op.version, viewWindow: window } }]);

    expect(result.changedRecords).toEqual([
      { type: 'featured_comparison', id: COMPARISON, revision: 1, change: 'created' },
    ]);
    expect(ws.rows('featured_comparisons')).toMatchObject([
      { id: COMPARISON, slug: 'two-lives', readiness: 'draft', archived_at: null },
    ]);
    expect(ws.rows('featured_comparison_versions')).toMatchObject([
      {
        featured_comparison_id: COMPARISON,
        revision: 1,
        entity_ids: [PERSON, OTHER],
        view_window: '[-42521587200,-42400000000)',
        display_calendars: ['hijri', 'ce'],
      },
    ]);
  });

  it('needs a slug when new, keeps it afterwards, and refuses a taken one', async () => {
    const { edit, refusal } = await withTwoLives();
    expect(
      (await refusal([saveComparisonOp(COMPARISON, [PERSON], null)])).problems[0]?.reason,
    ).toContain('slug');
    await edit([saveComparisonOp(COMPARISON, [PERSON])]);
    await edit([saveComparisonOp(COMPARISON, [OTHER], null)]);
    expect(
      (await refusal([saveComparisonOp(COMPARISON, [OTHER], 'renamed')])).problems[0]?.reason,
    ).toContain('keeps its slug');
    expect(
      (await refusal([saveComparisonOp(id(91), [OTHER], 'two-lives')])).problems[0]?.reason,
    ).toContain('taken');
  });

  it('refuses a life that does not exist or is archived', async () => {
    const { edit, refusal } = await withTwoLives();
    const missing = await refusal([saveComparisonOp(COMPARISON, [id(99)])]);
    expect(missing.problems[0]).toMatchObject({ type: 'entity', id: id(99) });
    await edit([{ op: 'archive', type: 'entity', id: OTHER }]);
    const archived = await refusal([saveComparisonOp(COMPARISON, [PERSON, OTHER])]);
    expect(archived.problems[0]).toMatchObject({ type: 'entity', id: OTHER });
  });

  it('is marked ready and archived like a reading path', async () => {
    const { ws, edit, refusal } = await withTwoLives();
    await edit([saveComparisonOp(COMPARISON, [PERSON])]);
    const ready = await edit([
      { op: 'set_readiness', type: 'featured_comparison', id: COMPARISON, readiness: 'ready' },
    ]);
    expect(ready.readinessChanges).toEqual([
      { type: 'featured_comparison', id: COMPARISON, from: 'draft', to: 'ready' },
    ]);
    const archived = await edit([{ op: 'archive', type: 'featured_comparison', id: COMPARISON }]);
    expect(archived.changedRecords).toEqual([
      { type: 'featured_comparison', id: COMPARISON, revision: 1, change: 'archived' },
    ]);
    expect(ws.rows('featured_comparisons')).toMatchObject([
      { readiness: 'ready', archived_at: ANY_TIME },
    ]);
    const again = await refusal([saveComparisonOp(COMPARISON, [PERSON], null)]);
    expect(again.problems[0]?.reason).toContain('archived');
  });

  it('blocks archiving a life of a comparison that is not archived, until the comparison lets go of it', async () => {
    const { edit, refusal } = await withTwoLives();
    await edit([saveComparisonOp(COMPARISON, [PERSON, OTHER])]);
    const blocked = await refusal([{ op: 'archive', type: 'entity', id: OTHER }]);
    expect(blocked.problems).toEqual([
      expect.objectContaining({
        type: 'featured_comparison',
        id: COMPARISON,
        reason: expect.stringContaining('has this entity as one of its lives') as string,
      }),
    ]);

    // The same edit may drop the life from the comparison, or archive the comparison.
    await edit([
      saveComparisonOp(COMPARISON, [PERSON], null),
      { op: 'archive', type: 'entity', id: OTHER },
    ]);
    const again = await withTwoLives();
    await again.edit([saveComparisonOp(COMPARISON, [OTHER])]);
    await again.edit([
      { op: 'archive', type: 'featured_comparison', id: COMPARISON },
      { op: 'archive', type: 'entity', id: OTHER },
    ]);
  });

  it('archives a reading path, and refuses a redirect for either', async () => {
    const { ws, edit, refusal } = await withTwoLives();
    await edit([
      {
        op: 'save_reading_path',
        pathId: id(50),
        slug: 'early',
        version: { title: 'Early', summary: null, perspectiveEntityId: null },
        items: [],
      },
    ]);
    const refused = await refusal([
      { op: 'archive', type: 'reading_path', id: id(50), redirectTo: id(51) },
    ]);
    expect(refused.kind).toBe('invalid');
    await edit([{ op: 'archive', type: 'reading_path', id: id(50) }]);
    expect(ws.rows('reading_paths')).toMatchObject([{ archived_at: ANY_TIME }]);
  });
});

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
