import { describe, expect, it } from 'vitest';

import type { Doc } from '@/shared/editor';
import type { SimilarEntityCandidate } from '@/shared/model';

import { countParts, countsOf, previewHtml } from './text-summary';
import type { TextWorld } from './text-summary';

const ALI = '00000000-0000-4000-8000-000000000001';
const BADR = '00000000-0000-4000-8000-0000000000d1';
const SOURCE = '00000000-0000-4000-8000-0000000000b1';

const ali: SimilarEntityCandidate = {
  id: ALI,
  entityType: 'person',
  readiness: 'ready',
  displayName: 'Ali',
  aliases: [],
  names: { version: 1, english: 'Ali', transliteration: 'ʿAlī', arabic: 'علي' },
  summary: null,
  honorificKey: 'companion',
  imageryPolicy: 'default',
};

const world: TextWorld = {
  people: [ali],
  events: [
    {
      id: BADR,
      title: 'Battle of Badr',
      titleAr: null,
      kind: 'momentary',
      displayClass: 'event',
      readiness: 'ready',
      lifespanOf: null,
      participantIds: [],
    },
  ],
  sources: [{ id: SOURCE, title: 'Al-Ṭabarī' }],
};

const doc: Doc = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'entityMention', attrs: { entityId: ALI } },
        { type: 'text', text: ' held the line at ' },
        { type: 'text', text: 'Badr', marks: [{ type: 'eventRef', attrs: { eventId: BADR } }] },
        { type: 'citation', attrs: { sourceId: SOURCE, locator: 'vol. 2' } },
      ],
    },
  ],
};

describe('the preview of a draft', () => {
  it('is the public renderer’s own output, with names from the draft and links that lead nowhere', () => {
    const html = previewHtml(doc, world);
    expect(html).toContain('ʿAlī');
    expect(html).toContain('علي');
    expect(html).toContain('held the line at');
    expect(html).toContain('Al-Ṭabarī');
    expect(html).toContain('vol. 2');
    expect(html).not.toMatch(/href="\/r\//u);
    expect(html).toContain('href="#"');
  });
});

describe('the preview of an image and a video', () => {
  const ASSET = '00000000-0000-4000-8000-0000000000a1';
  const media: Doc = {
    type: 'doc',
    content: [
      {
        type: 'image',
        attrs: { assetId: ASSET, caption: 'The route', classification: 'map', width: 'column' },
      },
      {
        type: 'video',
        attrs: { provider: 'youtube', videoId: 'abcdefghijk', start: 90, end: 120 },
      },
    ],
  };

  it('reads an image through the author’s own asset route', () => {
    expect(previewHtml(media, world)).toContain(`src="/author/assets/${ASSET}"`);
  });

  it('keeps a video’s start and end in the page the reader gets', () => {
    const html = previewHtml(media, world);
    expect(html).toContain('abcdefghijk');
    expect(html).toContain('90');
    expect(html).toContain('120');
  });
});

describe('what the status line counts', () => {
  it('counts words, and each person or group mentioned once', () => {
    const counts = countsOf(doc, world.people);
    expect(counts.mentioned).toBe(1);
    expect(counts.words).toBeGreaterThanOrEqual(5);
    expect(counts.images).toBe(0);
  });

  it('words the counts, leaving out media there is none of', () => {
    expect(countParts({ words: 1, mentioned: 1, images: 0, videos: 0 })).toEqual([
      '1 word',
      '1 person or group mentioned',
    ]);
    expect(countParts({ words: 120, mentioned: 3, images: 2, videos: 1 })).toEqual([
      '120 words',
      '3 people and groups mentioned',
      '2 images',
      '1 video',
    ]);
  });
});
