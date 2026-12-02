import { describe, expect, it } from 'vitest';

import { RICH_TEXT_FIELDS } from '@/shared/model';

import { extensionsFor, type RichTextField } from './extensions';
import { richTextSchemas } from './prosemirror-schemas';
import { RICH_TEXT_DOC_SCHEMAS } from './schema-versions';
import {
  ACCOUNT_DOC,
  ABU_BAKR,
  doc,
  honorific,
  mention,
  paragraph,
  STORY_DOC,
  text,
} from './testing/rich-text-docs';

const FIELDS = Object.keys(RICH_TEXT_FIELDS) as RichTextField[];
const SHORT_ONLY_REJECTED = ['heading', 'bulletList', 'orderedList', 'listItem', 'quotation'];

/** Whether ProseMirror builds and structurally checks the document. */
function accepts(field: RichTextField, value: unknown): boolean {
  try {
    richTextSchemas[field].nodeFromJSON(value).check();
    return true;
  } catch {
    return false;
  }
}

describe('ProseMirror schema per field', () => {
  it.each(FIELDS)('%s has exactly the nodes and marks of RICH_TEXT_FIELDS', (field) => {
    const { nodes, marks } = RICH_TEXT_FIELDS[field];
    expect(Object.keys(richTextSchemas[field].nodes).sort()).toEqual([...nodes].sort());
    expect(Object.keys(richTextSchemas[field].marks).sort()).toEqual([...marks].sort());
    expect(extensionsFor(field)).toHaveLength(nodes.length + marks.length);
  });

  it.each(FIELDS)('accepts the fixture that its Zod schema accepts (%s)', (field) => {
    const example = field === 'story' ? STORY_DOC : ACCOUNT_DOC;
    expect(RICH_TEXT_DOC_SCHEMAS[1][field].safeParse(example).success).toBe(true);
    expect(accepts(field, example)).toBe(true);
  });

  it('has no heading, list, quotation, image, video, citation, or link in an account or path note', () => {
    for (const field of ['account', 'pathNote'] as const) {
      const names = Object.keys(richTextSchemas[field].nodes);
      for (const tool of [...SHORT_ONLY_REJECTED, 'image', 'video', 'citation']) {
        expect(names).not.toContain(tool);
      }
      expect(Object.keys(richTextSchemas[field].marks)).not.toContain('link');
    }
  });

  it('rejects a document that uses a tool the field does not offer', () => {
    for (const block of STORY_DOC.content.filter((node) => node.type !== 'paragraph')) {
      expect(accepts('account', doc(block))).toBe(false);
      expect(accepts('pathNote', doc(block))).toBe(false);
      expect(accepts('story', doc(block))).toBe(true);
    }
    expect(
      accepts('account', doc(paragraph(text('x'), { type: 'citation', attrs: { sourceId: 'x' } }))),
    ).toBe(false);
  });

  it('rejects raw HTML, scripts, tables, and a link mark as unknown types', () => {
    const link = { type: 'link', attrs: { href: 'https://example.com' } };
    for (const field of FIELDS) {
      expect(accepts(field, doc({ type: 'html', content: '<b>x</b>' }))).toBe(false);
      expect(accepts(field, doc({ type: 'script', content: [text('alert(1)')] }))).toBe(false);
      expect(accepts(field, doc({ type: 'table', content: [] }))).toBe(false);
      expect(accepts(field, doc(paragraph(text('Abu Bakr', [link]))))).toBe(false);
    }
  });

  it('drops attributes it does not define, so an onclick or href never survives parsing', () => {
    const dirty = doc(
      paragraph({ ...mention(ABU_BAKR), attrs: { entityId: ABU_BAKR, onclick: 'x', href: 'y' } }),
    );
    for (const field of FIELDS) {
      const parsed = richTextSchemas[field].nodeFromJSON(dirty);
      expect(JSON.stringify(parsed.toJSON())).not.toMatch(/onclick|href/);
    }
  });

  it('requires the attributes the model requires', () => {
    expect(accepts('account', doc(paragraph({ type: 'entityMention', attrs: {} })))).toBe(false);
    expect(accepts('account', doc(paragraph({ type: 'honorific', attrs: {} })))).toBe(false);
    expect(
      accepts('account', doc(paragraph(text('Badr', [{ type: 'eventRef', attrs: {} }])))),
    ).toBe(false);
    expect(accepts('account', doc(paragraph(honorific('radi'), mention(ABU_BAKR))))).toBe(true);
  });

  it('loads without a DOM', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
    expect(Object.keys(richTextSchemas)).toEqual(FIELDS);
  });
});
