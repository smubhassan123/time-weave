import { describe, expect, it } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';
import type { Operation, PassageLink } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import {
  accountOf,
  ANY_TIME,
  createEventOp,
  createPassageOp,
  id,
  mentionNode,
  passageVersion,
  textNode,
} from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';
import { undoEdit } from './undo';

const PASSAGE = id(20);
const HADITH = id(21);
const BADR = id(3);
const UHUD = id(4);
const SOURCE = id(6);

const link = (eventId: string, relation: PassageLink['relation'] = 'revealed_during') => ({
  eventId,
  relation,
});

async function setup() {
  const ws = createMemoryWorkspace();
  const edit = (operations: Operation[], summary = 'An edit') =>
    saveEdit(ws.deps, { summary, operations });
  const undo = (editId: string) => undoEdit(ws.deps, { editId });
  const refusal = async (operations: Operation[]) => {
    const failure: unknown = await edit(operations).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    return failure as WorkspaceEditError;
  };
  await edit([
    createEventOp(BADR, 'badr', 'Badr'),
    createEventOp(UHUD, 'uhud', 'Uhud'),
    { op: 'save_source', sourceId: SOURCE, version: sourceVersion() },
  ]);
  const links = (revision: number, passageId = PASSAGE) =>
    ws
      .rows('passage_links')
      .filter((row) => row.passage_id === passageId && row.passage_revision === revision)
      .map((row) => [row.event_id, row.relation]);
  return { ws, edit, undo, refusal, links };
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

describe('creating a passage', () => {
  it('writes the identity, revision 1 and its links in one transaction', async () => {
    const { ws, edit, links } = await setup();
    const applied = ws.applied.length;
    const result = await edit([createPassageOp(PASSAGE, [link(BADR), link(UHUD, 'about')])]);

    expect(ws.applied).toHaveLength(applied + 1);
    expect(result.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 1, change: 'created' },
    ]);
    expect(ws.rows('passages')).toMatchObject([
      { id: PASSAGE, slug: 'quran-33-9-10', kind: 'quran', archived_at: null },
    ]);
    expect(ws.rows('passage_versions')).toMatchObject([
      {
        passage_id: PASSAGE,
        revision: 1,
        kind: 'quran',
        surah: 33,
        first_ayah: 9,
        last_ayah: 10,
        collection_key: null,
        hadith_number: null,
        translation: 'O you who believe',
        era_key: null,
        note: null,
      },
    ]);
    expect(links(1)).toEqual([
      [BADR, 'revealed_during'],
      [UHUD, 'about'],
    ]);
  });

  it('writes a hadith with its collection and number, and a passage placed in an era', async () => {
    const { ws, edit } = await setup();
    await edit([
      createPassageOp(
        HADITH,
        [],
        {
          reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 },
          eraKey: 'medinan-phase',
        },
        'bukhari-3041',
      ),
    ]);
    expect(ws.rows('passage_versions')).toMatchObject([
      {
        kind: 'hadith',
        surah: null,
        first_ayah: null,
        collection_key: 'bukhari',
        hadith_number: 3041,
        era_key: 'medinan-phase',
      },
    ]);
    expect(ws.rows('passage_links')).toEqual([]);
  });

  it('writes a passage with neither links nor an era: it is unplaced', async () => {
    const { ws, edit } = await setup();
    await edit([createPassageOp(PASSAGE)]);
    expect(ws.rows('passage_versions')).toMatchObject([{ era_key: null }]);
  });

  it('derives the columns of the note and cites its source', async () => {
    const { ws, edit } = await setup();
    await edit([
      createPassageOp(PASSAGE, [], {
        sourceId: SOURCE,
        note: accountOf(textNode('Revealed about the Confederates')),
      }),
    ]);
    expect(ws.rows('passage_versions')).toMatchObject([
      {
        source_id: SOURCE,
        note_schema_version: RICH_TEXT_SCHEMA_VERSION,
        note_text: 'Revealed about the Confederates',
        note_refs: { entities: [], events: [], sources: [], assets: [] },
      },
    ]);
  });

  it('refuses a passage with both event links and an era, whichever way it is saved', async () => {
    const { ws, edit, refusal } = await setup();
    const both = createPassageOp(PASSAGE, [link(BADR)], { eraKey: 'meccan-phase' });
    // The schema refuses it before the service looks at it.
    const failure = await refusal([both]);
    expect(failure.kind).toBe('invalid');
    expect(failure.problems[0]?.reason).toContain('not both');

    // A save that states no links keeps the current ones, so the service has to catch it.
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const kept = await refusal([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion({ eraKey: 'meccan-phase' }),
      },
    ]);
    expect(kept.problems).toHaveLength(1);
    expect(kept.problems[0]).toMatchObject({ type: 'passage', id: PASSAGE });
    expect(kept.problems[0]?.reason).toContain('not both');
    expect(ws.rows('passage_versions')).toHaveLength(1);
  });

  it('refuses an ayah range past the end of the surah, in a quran reference that is not one', async () => {
    const { ws, refusal } = await setup();
    const past = await refusal([
      createPassageOp(PASSAGE, [], {
        reference: { kind: 'quran', surah: 33, firstAyah: 70, lastAyah: 74 },
      }),
    ]);
    expect(past.kind).toBe('invalid');
    expect(past.problems[0]?.reason).toContain('past the end of the surah');
    const missing = await refusal([
      createPassageOp(PASSAGE, [], {
        reference: { kind: 'quran', surah: 115, firstAyah: 1, lastAyah: 1 },
      }),
    ]);
    expect(missing.problems[0]?.reason).toContain('no such surah');
    expect(ws.rows('passages')).toEqual([]);
  });

  it('refuses a hadith of a collection that does not exist, and a transliteration of a hadith', async () => {
    const { refusal } = await setup();
    const unknown = await refusal([
      createPassageOp(PASSAGE, [], {
        reference: { kind: 'hadith', collectionKey: 'nobody', number: 1 },
      }),
    ]);
    expect(unknown.problems).toEqual([
      expect.objectContaining({ reason: 'the collection "nobody" does not exist' }),
    ]);
    const transliterated = await refusal([
      createPassageOp(PASSAGE, [], {
        reference: { kind: 'hadith', collectionKey: 'bukhari', number: 1 },
        transliteration: 'x',
      }),
    ]);
    expect(transliterated.problems[0]?.reason).toContain('transliteration');
  });

  it('refuses a link to an event that is archived or missing, a missing source, and lists them all', async () => {
    const { ws, edit, refusal } = await setup();
    await edit([{ op: 'archive', type: 'event', id: UHUD }]);
    const failure = await refusal([
      createPassageOp(PASSAGE, [link(UHUD), link(id(99))], { sourceId: id(98) }),
    ]);
    expect(failure.kind).toBe('invalid');
    expect(failure.problems).toEqual([
      { type: 'source', id: id(98), reason: 'the source of the passage does not exist' },
      {
        type: 'event',
        id: UHUD,
        reason: `an event linked to passage ${PASSAGE} is archived`,
      },
      {
        type: 'event',
        id: id(99),
        reason: `an event linked to passage ${PASSAGE} does not exist`,
      },
    ]);
    expect(ws.rows('passages')).toEqual([]);
  });

  it('lets a passage link an event created earlier in the same edit', async () => {
    const { ws, edit } = await setup();
    await edit([
      createEventOp(id(30), 'ditch', 'The Ditch'),
      createPassageOp(PASSAGE, [link(id(30))]),
    ]);
    expect(ws.rows('passage_links')).toMatchObject([{ event_id: id(30) }]);
  });

  it('refuses a relation that does not fit the kind, and a slug that is taken', async () => {
    const { edit, refusal } = await setup();
    const said = await refusal([createPassageOp(PASSAGE, [link(BADR, 'said_during')])]);
    expect(said.problems[0]?.reason).toContain('not said during');
    const revealed = await refusal([
      createPassageOp(HADITH, [link(BADR, 'revealed_during')], {
        reference: { kind: 'hadith', collectionKey: 'muslim', number: 1 },
      }),
    ]);
    expect(revealed.problems[0]?.reason).toContain('not revealed during');
    await edit([createPassageOp(PASSAGE)]);
    const taken = await refusal([createPassageOp(HADITH, [], {}, 'quran-33-9-10')]);
    expect(taken.kind).toBe('conflict');
  });

  it('refuses a note that mentions an entity that does not exist', async () => {
    const { refusal } = await setup();
    const failure = await refusal([
      createPassageOp(PASSAGE, [], { note: accountOf(mentionNode(id(97))) }),
    ]);
    expect(failure.problems[0]?.type).toBe('entity');
  });
});

describe('saving a passage', () => {
  it('writes the next revision and copies the links forward when it states none', async () => {
    const { ws, edit, links } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const result = await edit([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion({ translation: 'O believers' }),
      },
    ]);
    expect(result.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 2, change: 'revised' },
    ]);
    expect(ws.rows('passage_versions').map((row) => [row.revision, row.translation])).toEqual([
      [1, 'O you who believe'],
      [2, 'O believers'],
    ]);
    expect(links(2)).toEqual([[BADR, 'revealed_during']]);
    expect(links(1)).toEqual([[BADR, 'revealed_during']]);
  });

  it('writes exactly the links it states, and an era in place of them', async () => {
    const { edit, links } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    await edit([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion(),
        links: [link(UHUD, 'about')],
      },
    ]);
    expect(links(2)).toEqual([[UHUD, 'about']]);
    await edit([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion({ eraKey: 'meccan-phase' }),
        links: [],
      },
    ]);
    expect(links(3)).toEqual([]);
  });

  it('keeps its kind, and refuses a passage that is not there or is archived', async () => {
    const { edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE)]);
    const changed = await refusal([
      {
        op: 'save_passage',
        passageId: PASSAGE,
        version: passageVersion({
          reference: { kind: 'hadith', collectionKey: 'bukhari', number: 1 },
        }),
      },
    ]);
    expect(changed.problems[0]?.reason).toBe('is a quran passage and keeps its kind');
    const missing = await refusal([
      { op: 'save_passage', passageId: id(95), version: passageVersion() },
    ]);
    expect(missing.kind).toBe('not_found');
    await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    const archived = await refusal([
      { op: 'save_passage', passageId: PASSAGE, version: passageVersion() },
    ]);
    expect(archived.kind).toBe('refused');
  });
});

describe('the autosaved note of a passage (FU-188)', () => {
  it('is discarded when a revision is written, and only the passage own copy', async () => {
    const { ws, edit } = await setup();
    await edit([createPassageOp(PASSAGE)]);
    ws.seed('rich_text_working_copies', {
      target_type: 'passage',
      target_id: PASSAGE,
      field: 'note',
    });
    ws.seed('rich_text_working_copies', {
      target_type: 'passage',
      target_id: HADITH,
      field: 'note',
    });
    await edit([{ op: 'save_passage', passageId: PASSAGE, version: passageVersion() }]);
    expect(ws.rows('rich_text_working_copies')).toMatchObject([{ target_id: HADITH }]);
  });

  it('is discarded by the edit that creates the passage and by one that changes its links', async () => {
    const { ws, edit } = await setup();
    ws.seed('rich_text_working_copies', {
      target_type: 'passage',
      target_id: PASSAGE,
      field: 'note',
    });
    await edit([createPassageOp(PASSAGE)]);
    expect(ws.rows('rich_text_working_copies')).toEqual([]);
    ws.seed('rich_text_working_copies', {
      target_type: 'passage',
      target_id: PASSAGE,
      field: 'note',
    });
    await edit([{ op: 'save_passage_links', passageId: PASSAGE, links: [link(BADR)] }]);
    expect(ws.rows('rich_text_working_copies')).toEqual([]);
  });
});

describe('saving the links of a passage', () => {
  it('writes a new revision that is the current one with other links', async () => {
    const { ws, edit, links } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)], { sourceId: SOURCE })]);
    const result = await edit([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(UHUD), link(BADR, 'about')] },
    ]);
    expect(result.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 2, change: 'revised' },
    ]);
    expect(ws.rows('passage_versions')).toMatchObject([
      { revision: 1, source_id: SOURCE, translation: 'O you who believe' },
      { revision: 2, source_id: SOURCE, translation: 'O you who believe' },
    ]);
    expect(links(2)).toEqual([
      [UHUD, 'revealed_during'],
      [BADR, 'about'],
    ]);
  });

  it('refuses links on a passage that is placed in an era, and an archived event, and a duplicate', async () => {
    const { edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE, [], { eraKey: 'medinan-phase' })]);
    const placed = await refusal([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(BADR)] },
    ]);
    expect(placed.problems[0]?.reason).toContain('not both');
    await edit([{ op: 'save_passage', passageId: PASSAGE, version: passageVersion(), links: [] }]);
    await edit([{ op: 'archive', type: 'event', id: UHUD }]);
    const archived = await refusal([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(UHUD)] },
    ]);
    expect(archived.problems[0]?.reason).toBe(`an event linked to passage ${PASSAGE} is archived`);
    const twice = await refusal([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(BADR), link(BADR)] },
    ]);
    expect(twice.problems[0]?.reason).toContain('linked once for each relation');
  });
});

describe('undoing a passage edit', () => {
  it('restores the previous links as a new revision', async () => {
    const { ws, edit, undo, links } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const relinked = await edit([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(UHUD, 'about')] },
    ]);
    expect(links(2)).toEqual([[UHUD, 'about']]);

    const undone = await undo(relinked.editId);
    expect(undone.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 3, change: 'restored' },
    ]);
    expect(links(3)).toEqual([[BADR, 'revealed_during']]);
    expect(ws.rows('passage_versions').map((row) => row.revision)).toEqual([1, 2, 3]);
    expect(ws.rows('passage_links').filter((row) => row.passage_revision === 2)).toHaveLength(1);
    expect(ws.rows('workspace_edits').at(-1)).toMatchObject({ undoes_edit_id: relinked.editId });

    // Undoing the undo is how to redo: the links of revision 2 come back.
    await undo(ws.rows('workspace_edits').at(-1)?.id as string);
    expect(links(4)).toEqual([[UHUD, 'about']]);
  });

  it('archives a created passage, and brings it back when that is undone', async () => {
    const { ws, edit, undo } = await setup();
    const created = await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const archived = await undo(created.editId);
    expect(archived.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 1, change: 'archived' },
    ]);
    expect(ws.rows('passages')[0]?.archived_at).toEqual(ANY_TIME);
    await undo(archived.editId);
    expect(ws.rows('passages')[0]?.archived_at).toBeNull();
  });

  it('is refused when an event the earlier links named has been archived since', async () => {
    const { ws, edit, undo } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const relinked = await edit([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(UHUD)] },
    ]);
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const failure: unknown = await undo(relinked.editId).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    expect((failure as WorkspaceEditError).problems).toEqual([
      {
        type: 'event',
        id: BADR,
        reason: `an event linked to passage ${PASSAGE} is archived`,
      },
    ]);
    expect(ws.rows('passage_versions')).toHaveLength(2);
  });
});

describe('the readiness of a passage', () => {
  it('starts as a draft, is set ready and back, and is logged', async () => {
    const { ws, edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    expect(ws.rows('passages')).toMatchObject([{ readiness: 'draft' }]);

    const ready = await edit([
      { op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'ready' },
    ]);
    expect(ready.readinessChanges).toEqual([
      { type: 'passage', id: PASSAGE, from: 'draft', to: 'ready' },
    ]);
    expect(ws.rows('passages')).toMatchObject([{ readiness: 'ready' }]);
    expect(ws.rows('passage_versions')).toHaveLength(1);

    await edit([{ op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'draft' }]);
    expect(ws.rows('passages')).toMatchObject([{ readiness: 'draft' }]);

    await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    const archived = await refusal([
      { op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'ready' },
    ]);
    expect(archived.kind).toBe('refused');
  });

  it('is refused for a passage that is not there', async () => {
    const { refusal } = await setup();
    const missing = await refusal([
      { op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'ready' },
    ]);
    expect(missing.kind).toBe('not_found');
  });

  it('is put back by undoing the edit, and set again by undoing that', async () => {
    const { ws, edit, undo } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const ready = await edit([
      { op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'ready' },
    ]);

    const undone = await undo(ready.editId);
    expect(undone.readinessChanges).toEqual([
      { type: 'passage', id: PASSAGE, from: 'ready', to: 'draft' },
    ]);
    expect(ws.rows('passages')).toMatchObject([{ readiness: 'draft' }]);

    await undo(undone.editId);
    expect(ws.rows('passages')).toMatchObject([{ readiness: 'ready' }]);
  });

  it('cannot be undone after a later edit changed it', async () => {
    const { edit, undo } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const ready = await edit([
      { op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'ready' },
    ]);
    await edit([{ op: 'set_readiness', type: 'passage', id: PASSAGE, readiness: 'draft' }]);
    await expect(undo(ready.editId)).rejects.toBeInstanceOf(WorkspaceEditError);
  });
});

describe('undoing the archive of a passage', () => {
  it('is refused while an event it links is archived', async () => {
    const { edit, undo } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const archived = await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
    const failure: unknown = await undo(archived.editId).then(
      () => null,
      (error: unknown) => error,
    );
    expect((failure as WorkspaceEditError).problems).toEqual([
      {
        type: 'event',
        id: BADR,
        reason: `an event linked to passage ${PASSAGE} is archived`,
      },
    ]);
  });
});

describe('archiving and passages', () => {
  it('archives a passage, and nothing blocks it', async () => {
    const { ws, edit } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const result = await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    expect(result.changedRecords).toEqual([
      { type: 'passage', id: PASSAGE, revision: 1, change: 'archived' },
    ]);
    expect(ws.rows('passages')[0]?.archived_at).toEqual(ANY_TIME);
    expect(ws.rows('passage_versions')).toHaveLength(1);
  });

  it('refuses to archive a passage twice, or one that is not there, or with a redirect', async () => {
    const { edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE)]);
    await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    expect((await refusal([{ op: 'archive', type: 'passage', id: PASSAGE }])).kind).toBe('refused');
    expect((await refusal([{ op: 'archive', type: 'passage', id: id(94) }])).kind).toBe(
      'not_found',
    );
    expect(
      (await refusal([{ op: 'archive', type: 'passage', id: PASSAGE, redirectTo: id(93) }])).kind,
    ).toBe('invalid');
  });

  it('keeps an event from being archived while a passage links it, until the link is gone', async () => {
    const { edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    const blocked = await refusal([{ op: 'archive', type: 'event', id: BADR }]);
    expect(blocked.kind).toBe('refused');
    expect(blocked.problems).toEqual([
      {
        type: 'passage',
        id: PASSAGE,
        reason: `has this event as a link in its current revision; blocks archiving event ${BADR}`,
      },
    ]);
    await edit([{ op: 'save_passage_links', passageId: PASSAGE, links: [link(UHUD)] }]);
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
  });

  it('lets one edit unlink a passage and archive the event', async () => {
    const { edit } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    await edit([
      { op: 'save_passage_links', passageId: PASSAGE, links: [] },
      { op: 'archive', type: 'event', id: BADR },
    ]);
  });

  it('refuses an edit that links an event and archives it', async () => {
    const { edit, refusal } = await setup();
    await edit([createPassageOp(PASSAGE)]);
    const failure = await refusal([
      { op: 'save_passage_links', passageId: PASSAGE, links: [link(BADR)] },
      { op: 'archive', type: 'event', id: BADR },
    ]);
    expect(failure.kind).toBe('refused');
  });

  it('does not count a passage that is archived', async () => {
    const { edit } = await setup();
    await edit([createPassageOp(PASSAGE, [link(BADR)])]);
    await edit([{ op: 'archive', type: 'passage', id: PASSAGE }]);
    await edit([{ op: 'archive', type: 'event', id: BADR }]);
  });
});
