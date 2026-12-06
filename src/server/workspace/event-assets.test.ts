import { describe, expect, it } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION, storyFieldSchema } from '@/shared/model';
import type { EventAsset, Operation } from '@/shared/model';

import { WorkspaceEditError } from './errors';
import { saveEdit } from './save';
import { createEventOp, eventVersion, id } from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';

const [HIJRA, MAP, PHOTO, UPLOADING] = [id(3), id(20), id(21), id(22)] as const;

const attachment = (assetId: string, patch: Partial<EventAsset> = {}): EventAsset => ({
  assetId,
  caption: 'The route',
  classification: 'map',
  ordering: 0,
  ...patch,
});

const withImage = storyFieldSchema.parse({
  schemaVersion: RICH_TEXT_SCHEMA_VERSION,
  doc: {
    type: 'doc',
    content: [
      { type: 'paragraph' },
      {
        type: 'image',
        attrs: { assetId: MAP, caption: 'The route', classification: 'map', width: 'column' },
      },
    ],
  },
});

async function setup() {
  const ws = createMemoryWorkspace();
  ws.seed('assets', { id: MAP, status: 'verified', media_type: 'image/png' });
  ws.seed('assets', { id: PHOTO, status: 'verified', media_type: 'image/jpeg' });
  ws.seed('assets', { id: UPLOADING, status: 'pending', media_type: 'image/png' });
  const edit = (operations: Operation[]) => saveEdit(ws.deps, { summary: 'An edit', operations });
  await edit([createEventOp(HIJRA)]);
  return { ws, edit };
}

const saveWith = (assets?: EventAsset[], body = eventVersion(HIJRA).body): Operation => ({
  op: 'save_event',
  version: { ...eventVersion(HIJRA), body },
  citations: [],
  ...(assets === undefined ? {} : { assets }),
});

describe('attaching files to an event (FU-20)', () => {
  it('attaches the files an edit states, with their caption, classification, and order', async () => {
    const { ws, edit } = await setup();
    await edit([saveWith([attachment(MAP), attachment(PHOTO, { ordering: 1, caption: null })])]);
    expect(ws.rows('event_assets')).toMatchObject([
      { event_id: HIJRA, revision: 2, asset_id: MAP, caption: 'The route', classification: 'map' },
      { event_id: HIJRA, revision: 2, asset_id: PHOTO, caption: null, ordering: 1 },
    ]);
  });

  it('attaches files to a new event in the edit that creates it', async () => {
    const { ws, edit } = await setup();
    const NEW = id(4);
    await edit([{ ...createEventOp(NEW, 'badr', 'Badr'), assets: [attachment(MAP)] }]);
    expect(ws.rows('event_assets')).toMatchObject([{ event_id: NEW, revision: 1, asset_id: MAP }]);
  });

  it('keeps the attachments of the revision before when the edit states none', async () => {
    const { ws, edit } = await setup();
    await edit([saveWith([attachment(MAP)])]);
    await edit([saveWith()]);
    expect(ws.rows('event_assets').map((row) => [row.revision, row.asset_id])).toEqual([
      [2, MAP],
      [3, MAP],
    ]);
  });

  it('detaches a file by leaving it out of the next revision, and keeps the old revision as it was', async () => {
    const { ws, edit } = await setup();
    await edit([saveWith([attachment(MAP), attachment(PHOTO, { ordering: 1 })])]);
    await edit([saveWith([attachment(PHOTO)])]);
    expect(ws.rows('event_assets').map((row) => [row.revision, row.asset_id])).toEqual([
      [2, MAP],
      [2, PHOTO],
      [3, PHOTO],
    ]);
    expect(ws.rows('assets')).toHaveLength(3);
  });

  it('refuses a file that is not verified, or does not exist, and writes nothing', async () => {
    const { ws, edit } = await setup();
    const failure: unknown = await edit([
      saveWith([attachment(UPLOADING), attachment(id(99))]),
    ]).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(WorkspaceEditError);
    expect((failure as WorkspaceEditError).kind).toBe('invalid');
    expect((failure as WorkspaceEditError).problems).toEqual([
      { type: 'asset', id: UPLOADING, reason: 'is pending, so it cannot be attached' },
      {
        type: 'asset',
        id: id(99),
        reason: `an attachment of event ${HIJRA} does not exist`,
      },
    ]);
    expect(ws.rows('event_assets')).toEqual([]);
  });

  it('keeps the asset and its attachment when the image is removed from the text', async () => {
    const { ws, edit } = await setup();
    await edit([saveWith([attachment(MAP)], withImage)]);
    expect(ws.rows('event_versions').at(-1)).toMatchObject({
      body_refs: { assets: [MAP] },
    });

    await edit([saveWith(undefined, eventVersion(HIJRA).body)]);

    expect(ws.rows('event_versions').at(-1)).toMatchObject({ body_refs: null });
    expect(ws.rows('assets').map((row) => row.id)).toContain(MAP);
    expect(ws.rows('event_assets').at(-1)).toMatchObject({
      event_id: HIJRA,
      revision: 3,
      asset_id: MAP,
    });
  });
});
