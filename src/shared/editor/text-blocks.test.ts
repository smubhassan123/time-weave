import { describe, expect, it } from 'vitest';

import type { Doc } from './doc-types';
import { ATOM, textBlocksOf } from './text-blocks';

const id = '6a2f0c1e-1111-4111-8111-111111111111';

describe('the text of a document by block', () => {
  it('reads paragraphs, headings, and list items, with an atom for a mention', () => {
    const doc: Doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Title' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Then ' },
            { type: 'entityMention', attrs: { entityId: id } },
            { type: 'text', text: ' went.' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }],
            },
          ],
        },
        { type: 'paragraph' },
      ],
    };
    expect(textBlocksOf(doc)).toEqual(['Title', `Then ${ATOM} went.`, 'one', '']);
  });

  it('reads the parts of a quotation and an image caption', () => {
    const doc: Doc = {
      type: 'doc',
      content: [
        {
          type: 'quotation',
          attrs: { translation: 'A saying', original: 'قول', reference: { text: 'Book 1' } },
        },
        { type: 'quotation', attrs: { translation: 'Cited', reference: { sourceId: id } } },
      ],
    };
    expect(textBlocksOf(doc)).toEqual(['A saying', 'قول', 'Book 1', 'Cited']);
  });
});
