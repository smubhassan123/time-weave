import { describe, expect, it } from 'vitest';

import {
  accountDocSchema,
  accountFieldSchema,
  pathNoteFieldSchema,
  RICH_TEXT_FIELDS,
  RICH_TEXT_SCHEMA_VERSION,
  storyDocSchema,
  storyFieldSchema,
} from './rich-text';
import { uuid } from './testing/ids';

const text = (value: string, marks?: unknown[]) => ({
  type: 'text',
  text: value,
  ...(marks === undefined ? {} : { marks }),
});
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const doc = (...content: unknown[]) => ({ type: 'doc', content });

const mention = { type: 'entityMention', attrs: { entityId: uuid(1) } };
const honorific = { type: 'honorific', attrs: { key: 'salawat' } };
const eventRef = { type: 'eventRef', attrs: { eventId: uuid(2) } };

/** One valid example of every node a story allows, by node name. */
const STORY_EXAMPLES = {
  doc: doc(paragraph(text('Hello'))),
  text: doc(paragraph(text('Hello', [{ type: 'bold' }, { type: 'italic' }, eventRef]))),
  paragraph: doc({ type: 'paragraph' }),
  heading: doc({ type: 'heading', attrs: { level: 2 }, content: [text('Section')] }),
  bulletList: doc({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph(text('one'))] }],
  }),
  orderedList: doc({
    type: 'orderedList',
    content: [{ type: 'listItem', content: [paragraph(text('one'))] }],
  }),
  listItem: doc({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph(text('one'))] }],
  }),
  entityMention: doc(paragraph(mention)),
  honorific: doc(paragraph(mention, honorific)),
  quotation: doc({
    type: 'quotation',
    attrs: { translation: 'Indeed', original: 'إن', reference: { text: "Qur'an 33:10" } },
  }),
  image: doc({
    type: 'image',
    attrs: { assetId: uuid(3), caption: 'A map', classification: 'map', width: 'column' },
  }),
  video: doc({
    type: 'video',
    attrs: { provider: 'youtube', videoId: 'dQw4w9WgXcQ', start: 10, end: 20 },
  }),
  citation: doc(paragraph(text('Claim'), { type: 'citation', attrs: { sourceId: uuid(4) } })),
};

const ACCOUNT_EXAMPLES = {
  doc: STORY_EXAMPLES.doc,
  text: STORY_EXAMPLES.text,
  paragraph: STORY_EXAMPLES.paragraph,
  entityMention: STORY_EXAMPLES.entityMention,
  honorific: STORY_EXAMPLES.honorific,
};

describe('story document', () => {
  it('accepts every allowed node, and the examples cover the exported list', () => {
    expect(Object.keys(STORY_EXAMPLES).sort()).toEqual([...RICH_TEXT_FIELDS.story.nodes].sort());
    for (const example of Object.values(STORY_EXAMPLES)) {
      expect(storyDocSchema.safeParse(example).success).toBe(true);
    }
  });

  it('accepts a section heading, a subheading, a reference by source id, and null optional attrs', () => {
    expect(
      storyDocSchema.safeParse(doc({ type: 'heading', attrs: { level: 3 }, content: [text('x')] }))
        .success,
    ).toBe(true);
    expect(
      storyDocSchema.safeParse(
        doc({
          type: 'quotation',
          attrs: { translation: 'Indeed', original: null, reference: { sourceId: uuid(5) } },
        }),
      ).success,
    ).toBe(true);
    expect(
      storyDocSchema.safeParse(
        doc({
          type: 'image',
          attrs: { assetId: uuid(3), caption: null, classification: null, width: 'full' },
        }),
      ).success,
    ).toBe(true);
  });

  it('rejects unknown nodes, unknown marks, and a link mark', () => {
    expect(storyDocSchema.safeParse(doc({ type: 'html', content: '<b>x</b>' })).success).toBe(
      false,
    );
    expect(storyDocSchema.safeParse(doc({ type: 'codeBlock' })).success).toBe(false);
    expect(
      storyDocSchema.safeParse(doc(paragraph(text('x', [{ type: 'underline' }])))).success,
    ).toBe(false);
    expect(
      storyDocSchema.safeParse(
        doc(paragraph(text('x', [{ type: 'link', attrs: { href: 'https://example.com' } }]))),
      ).success,
    ).toBe(false);
  });

  it('rejects unknown attributes, heading levels outside 2 and 3, and bad video spans', () => {
    expect(
      storyDocSchema.safeParse(doc({ ...paragraph(text('x')), attrs: { class: 'x' } })).success,
    ).toBe(false);
    expect(
      storyDocSchema.safeParse(doc({ type: 'heading', attrs: { level: 1 }, content: [text('x')] }))
        .success,
    ).toBe(false);
    expect(
      storyDocSchema.safeParse(
        doc({ type: 'video', attrs: { provider: 'youtube', videoId: 'abc', start: 20, end: 10 } }),
      ).success,
    ).toBe(false);
    expect(
      storyDocSchema.safeParse(
        doc({ type: 'video', attrs: { provider: 'vimeo', videoId: 'abc', start: 0 } }),
      ).success,
    ).toBe(false);
  });

  it('keeps names and ids as ids: a mention needs a uuid, not a name', () => {
    expect(
      storyDocSchema.safeParse(
        doc(paragraph({ type: 'entityMention', attrs: { entityId: 'Abu Bakr' } })),
      ).success,
    ).toBe(false);
  });

  it('rejects an empty document and empty text', () => {
    expect(storyDocSchema.safeParse({ type: 'doc', content: [] }).success).toBe(false);
    expect(storyDocSchema.safeParse(doc(paragraph(text('')))).success).toBe(false);
  });
});

describe('account and path note fields', () => {
  it('accept bold, italic, mention, event link, and honorific only', () => {
    expect(Object.keys(ACCOUNT_EXAMPLES).sort()).toEqual(
      [...RICH_TEXT_FIELDS.account.nodes].sort(),
    );
    for (const example of Object.values(ACCOUNT_EXAMPLES)) {
      expect(accountDocSchema.safeParse(example).success).toBe(true);
    }
    expect(RICH_TEXT_FIELDS.pathNote).toEqual(RICH_TEXT_FIELDS.account);
    expect(RICH_TEXT_FIELDS.passage).toEqual(RICH_TEXT_FIELDS.account);
  });

  it.each([
    ['a heading', STORY_EXAMPLES.heading],
    ['a list', STORY_EXAMPLES.bulletList],
    ['an image', STORY_EXAMPLES.image],
    ['a video', STORY_EXAMPLES.video],
    ['a quotation', STORY_EXAMPLES.quotation],
    ['a citation', STORY_EXAMPLES.citation],
  ])('rejects %s', (_name, example) => {
    expect(accountDocSchema.safeParse(example).success).toBe(false);
  });

  it('rejects unknown nodes and a link mark', () => {
    expect(accountDocSchema.safeParse(doc({ type: 'html' })).success).toBe(false);
    expect(
      accountDocSchema.safeParse(doc(paragraph(text('x', [{ type: 'link', attrs: {} }])))).success,
    ).toBe(false);
  });
});

describe('field wrapper', () => {
  it('carries the schema version', () => {
    const field = { schemaVersion: RICH_TEXT_SCHEMA_VERSION, doc: STORY_EXAMPLES.doc };
    expect(storyFieldSchema.safeParse(field).success).toBe(true);
    expect(storyFieldSchema.safeParse({ doc: STORY_EXAMPLES.doc }).success).toBe(false);
    expect(storyFieldSchema.safeParse({ ...field, schemaVersion: 99 }).success).toBe(false);
  });

  it('reads every schema version it has had: version 1 stories stay valid', () => {
    const quotation = STORY_EXAMPLES.quotation;
    expect(storyFieldSchema.safeParse({ schemaVersion: 1, doc: quotation }).success).toBe(true);
    expect(storyFieldSchema.safeParse({ schemaVersion: 2, doc: quotation }).success).toBe(true);
    expect(
      accountFieldSchema.safeParse({ schemaVersion: 1, doc: STORY_EXAMPLES.doc }).success,
    ).toBe(true);
  });

  it('lets only version 2 quote a passage', () => {
    const pointing = doc({
      type: 'quotation',
      attrs: { translation: 'Indeed', passageId: uuid(7) },
    });
    expect(storyFieldSchema.safeParse({ schemaVersion: 2, doc: pointing }).success).toBe(true);
    expect(storyFieldSchema.safeParse({ schemaVersion: 1, doc: pointing }).success).toBe(false);
    expect(storyDocSchema.safeParse(pointing).success).toBe(true);
    const notAnId = doc({ type: 'quotation', attrs: { translation: 'Indeed', passageId: 'x' } });
    expect(storyFieldSchema.safeParse({ schemaVersion: 2, doc: notAnId }).success).toBe(false);
  });

  it('checks the document against the field it belongs to', () => {
    const story = { schemaVersion: RICH_TEXT_SCHEMA_VERSION, doc: STORY_EXAMPLES.heading };
    expect(storyFieldSchema.safeParse(story).success).toBe(true);
    expect(accountFieldSchema.safeParse(story).success).toBe(false);
    expect(pathNoteFieldSchema.safeParse(story).success).toBe(false);
  });
});

/** Every `type` in a document, nodes and marks together. */
function typesIn(value: unknown): Set<string> {
  const found = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (typeof node === 'object' && node !== null) {
      for (const [key, child] of Object.entries(node)) {
        if (key === 'type' && typeof child === 'string') {
          found.add(child);
        } else {
          walk(child);
        }
      }
    }
  };
  walk(value);
  return found;
}

const FIELD_DOC_SCHEMAS = {
  story: storyDocSchema,
  about: storyDocSchema,
  account: accountDocSchema,
  pathNote: accountDocSchema,
  passage: accountDocSchema,
};

const MARK_EXAMPLES: Record<string, unknown> = {
  bold: { type: 'bold' },
  italic: { type: 'italic' },
  eventRef,
  link: { type: 'link', attrs: { href: 'https://example.com' } },
  underline: { type: 'underline' },
  code: { type: 'code' },
};

describe('RICH_TEXT_FIELDS agrees with the schemas', () => {
  const allNodes = Object.keys(STORY_EXAMPLES);

  it('has an example for every node a story lists, and each example uses that node', () => {
    expect(allNodes.sort()).toEqual([...RICH_TEXT_FIELDS.story.nodes].sort());
    for (const [name, example] of Object.entries(STORY_EXAMPLES)) {
      expect(typesIn(example).has(name)).toBe(true);
    }
  });

  describe.each(Object.entries(RICH_TEXT_FIELDS))('%s', (field, { nodes, marks }) => {
    const schema = FIELD_DOC_SCHEMAS[field as keyof typeof FIELD_DOC_SCHEMAS];

    it('accepts a document with each listed node', () => {
      for (const name of nodes) {
        expect(schema.safeParse(STORY_EXAMPLES[name]).success).toBe(true);
      }
    });

    it('rejects a document with each node that is not listed', () => {
      for (const name of allNodes.filter(
        (candidate) => !(nodes as readonly string[]).includes(candidate),
      )) {
        expect(schema.safeParse(STORY_EXAMPLES[name as keyof typeof STORY_EXAMPLES]).success).toBe(
          false,
        );
      }
      for (const unknown of ['html', 'codeBlock', 'table', 'hardBreak']) {
        expect(schema.safeParse(doc({ type: unknown })).success).toBe(false);
      }
    });

    it('accepts each listed mark and rejects each mark that is not listed', () => {
      for (const name of marks) {
        expect(MARK_EXAMPLES).toHaveProperty(name);
      }
      for (const [name, mark] of Object.entries(MARK_EXAMPLES)) {
        const accepted = schema.safeParse(doc(paragraph(text('x', [mark])))).success;
        expect(accepted).toBe((marks as readonly string[]).includes(name));
      }
    });
  });
});
