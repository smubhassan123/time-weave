import { describe, expect, it } from 'vitest';

import type { AssetSummary, EventAsset, StoryField } from '@/shared/model';

import {
  attachFile,
  attachmentsOf,
  describeFile,
  detachFile,
  inStoryIds,
  lookImageOf,
} from './event-media';

const [A, B, C] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${String(n)}`) as [
  string,
  string,
  string,
];
const file = (id: string, mediaType = 'image/png'): AssetSummary => ({
  id,
  mediaType,
  byteSize: 1,
  filename: null,
  status: 'verified',
});
const row = (assetId: string, patch: Partial<EventAsset> = {}): EventAsset => ({
  assetId,
  caption: null,
  classification: null,
  ordering: 0,
  ...patch,
});

describe('the files attached to an event', () => {
  it('attaches a file once, at the end of the list', () => {
    const once = attachFile([row(A)], file(B));
    expect(once.map((asset) => [asset.assetId, asset.ordering])).toEqual([
      [A, 0],
      [B, 1],
    ]);
    expect(attachFile(once, file(B))).toEqual(once);
  });

  it('starts an edited drawing with the caption and classification of the one it came from', () => {
    const from = row(A, { caption: 'The trench', classification: 'place' });
    expect(attachFile([from], file(B), A)[1]).toMatchObject({
      assetId: B,
      caption: 'The trench',
      classification: 'place',
    });
  });

  it('changes a caption or classification, and reads a blank caption as none', () => {
    const list = [row(A), row(B)];
    expect(describeFile(list, B, { classification: 'map', caption: 'A map' })[1]).toMatchObject({
      classification: 'map',
      caption: 'A map',
    });
    expect(describeFile([row(A, { caption: 'x' })], A, { caption: ' ' })[0]?.caption).toBeNull();
    expect(describeFile(list, A, {})).toEqual(list);
  });

  it('detaches a file and renumbers the list, and states the list in order', () => {
    const list = [row(A, { ordering: 0 }), row(B, { ordering: 1 }), row(C, { ordering: 2 })];
    expect(detachFile(list, B).map((asset) => [asset.assetId, asset.ordering])).toEqual([
      [A, 0],
      [C, 1],
    ]);
    expect(attachmentsOf([row(A, { ordering: 5, caption: ' hi ' })])).toEqual([
      row(A, { ordering: 0, caption: 'hi' }),
    ]);
  });

  it('knows which files the story holds, and the first image to use as a look', () => {
    const story = {
      schemaVersion: 1,
      doc: {
        type: 'doc',
        content: [
          { type: 'paragraph' },
          {
            type: 'image',
            attrs: { assetId: B, caption: null, classification: null, width: 'full' },
          },
        ],
      },
    } as StoryField;
    expect([...inStoryIds(story)]).toEqual([B]);
    expect(inStoryIds(null).size).toBe(0);
    const files = new Map([
      [A, file(A, 'application/pdf')],
      [B, file(B)],
    ]);
    expect(lookImageOf([row(A), row(B)], files)?.assetId).toBe(B);
    expect(lookImageOf([row(A)], files)).toBeNull();
  });
});
