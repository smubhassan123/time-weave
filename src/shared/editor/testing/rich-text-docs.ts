/** Small ids that are easy to tell apart: `id(7)` ends in 7. */
export const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const ABU_BAKR = id(1);
export const ALI = id(2);
export const BADR = id(3);
export const MAP_ASSET = id(4);
export const SOURCE = id(5);

export const text = (value: string, marks?: unknown[]) => ({
  type: 'text',
  text: value,
  ...(marks === undefined ? {} : { marks }),
});
export const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
export const doc = (...content: Record<string, unknown>[]) => ({ type: 'doc', content });

export const mention = (entityId: string) => ({ type: 'entityMention', attrs: { entityId } });
export const honorific = (key: string) => ({ type: 'honorific', attrs: { key } });
export const eventRef = (eventId: string) => ({ type: 'eventRef', attrs: { eventId } });

/** A short document (account or path note): bold, italic, event link, mention, honorific. */
export const ACCOUNT_DOC = doc(
  paragraph(
    mention(ABU_BAKR),
    honorific('radi'),
    text(' stayed beside the Prophet at '),
    text('Badr', [{ type: 'bold' }, eventRef(BADR)]),
    text(' while ', [{ type: 'italic' }]),
    mention(ALI),
    text(' held the line.'),
  ),
);

/** A story using every node and mark. */
export const STORY_DOC = doc(
  { type: 'heading', attrs: { level: 2 }, content: [text('Before Badr')] },
  paragraph(mention(ABU_BAKR), text(' marched with the Muslims.'), {
    type: 'citation',
    attrs: { sourceId: SOURCE, locator: 'vol. 2, p. 14' },
  }),
  { type: 'heading', attrs: { level: 3 }, content: [text('Those who marched')] },
  {
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph(mention(ALI))] }],
  },
  {
    type: 'orderedList',
    content: [{ type: 'listItem', content: [paragraph(text('Scouts'))] }],
  },
  {
    type: 'quotation',
    attrs: {
      translation: 'God had already given you victory at Badr.',
      original: 'وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ',
      reference: { text: "Qur'an 3:123" },
    },
  },
  {
    type: 'image',
    attrs: {
      assetId: MAP_ASSET,
      caption: 'The wells of Badr',
      classification: 'map',
      width: 'full',
    },
  },
  { type: 'video', attrs: { provider: 'youtube', videoId: 'dQw4w9WgXcQ', start: 10, end: 20 } },
);
