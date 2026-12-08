import { describe, expect, it, vi } from 'vitest';

import type { TextDoc } from '@/server/release/rich-text';
import { id } from '@/server/workspace/testing/builders';

import { createPreviewFiles } from './files';

type Held = Parameters<typeof createPreviewFiles>[0];

const ATTACHED = id(1);
const IN_STORY = id(2);
const IN_ABOUT = id(3);
const IN_PATH_NOTE = id(4);
const UNVERIFIED = id(5);
const NOT_HELD = id(6);

const asset = (assetId: string, status = 'verified') =>
  [
    assetId,
    {
      id: assetId,
      status,
      storage_key: `key-${assetId}`,
      media_type: 'image/png',
      content_hash: 'h',
    },
  ] as const;

const textOf = (type: 'event' | 'entity' | 'reading_path', assetId: string) =>
  ({
    owner: { type, id: id(50) },
    where: 'story',
    derived: {},
    blocks: [],
    images: [{ assetId }],
  }) as unknown as TextDoc;

const HELD = {
  eventAssets: [{ asset_id: ATTACHED }, { asset_id: UNVERIFIED }],
  texts: [
    textOf('event', IN_STORY),
    textOf('entity', IN_ABOUT),
    textOf('reading_path', IN_PATH_NOTE),
  ],
  assets: new Map([
    asset(ATTACHED),
    asset(IN_STORY),
    asset(IN_ABOUT),
    asset(IN_PATH_NOTE),
    asset(UNVERIFIED, 'pending'),
    asset(NOT_HELD),
  ]),
} as unknown as Held;

describe('the files of the preview', () => {
  const download = vi.fn();
  const { assets, files } = createPreviewFiles(HELD, { download });

  it('serves an asset attached to an event, or shown in the story of an event or the About of a person', async () => {
    for (const assetId of [ATTACHED, IN_STORY, IN_ABOUT]) {
      expect(await assets.released('release', assetId)).toEqual({
        storage_key: `key-${assetId}`,
        media_type: 'image/png',
        content_hash: 'h',
      });
    }
  });

  it('serves nothing else: not a note of a reading path, not an unverified asset, not an unheld one', async () => {
    for (const assetId of [IN_PATH_NOTE, UNVERIFIED, NOT_HELD, id(99)]) {
      expect(await assets.released('release', assetId)).toBeNull();
    }
  });

  it('downloads through the same path as a published release', () => {
    expect(files.download).toBe(download);
  });
});
