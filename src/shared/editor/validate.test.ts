import { describe, expect, it } from 'vitest';

import { RICH_TEXT_FIELDS, RICH_TEXT_SCHEMA_VERSION, storyFieldSchema } from '@/shared/model';

import { RICH_TEXT_DOC_SCHEMAS } from './schema-versions';
import {
  ABU_BAKR,
  ACCOUNT_DOC,
  doc,
  honorific,
  MAP_ASSET,
  mention,
  paragraph,
  STORY_DOC,
  text,
} from './testing/rich-text-docs';
import { parseRichTextField, validateRichTextField } from './validate';

const field = (value: unknown, schemaVersion: number = RICH_TEXT_SCHEMA_VERSION) => ({
  schemaVersion,
  doc: value,
});
const PASSAGE = '00000000-0000-4000-8000-0000000000aa';
const link = { type: 'link', attrs: { href: 'https://example.com/abu-bakr' } };
const image = {
  type: 'image',
  attrs: { assetId: MAP_ASSET, caption: 'Badr', classification: 'map', width: 'column' },
};

describe('validateRichTextField', () => {
  it('accepts a story, an account, and a path note, and returns the parsed value', () => {
    expect(validateRichTextField('story', field(STORY_DOC))).toEqual({
      ok: true,
      value: field(STORY_DOC),
    });
    expect(validateRichTextField('account', field(ACCOUNT_DOC)).ok).toBe(true);
    expect(validateRichTextField('pathNote', field(ACCOUNT_DOC)).ok).toBe(true);
    expect(validateRichTextField('passage', field(ACCOUNT_DOC)).ok).toBe(true);
  });

  it('rejects, in an account and a path note, every tool only a story offers', () => {
    const tools = STORY_DOC.content.filter((node) => node.type !== 'paragraph');
    expect(tools.map((node) => node.type)).toEqual([
      'heading',
      'heading',
      'bulletList',
      'orderedList',
      'quotation',
      'image',
      'video',
    ]);
    for (const tool of tools) {
      expect(validateRichTextField('story', field(doc(tool))).ok).toBe(true);
      expect(validateRichTextField('account', field(doc(tool))).ok).toBe(false);
      expect(validateRichTextField('pathNote', field(doc(tool))).ok).toBe(false);
      expect(validateRichTextField('passage', field(doc(tool))).ok).toBe(false);
    }
    const citation = { type: 'citation', attrs: { sourceId: ABU_BAKR } };
    expect(validateRichTextField('account', field(doc(paragraph(citation)))).ok).toBe(false);
  });

  it('rejects scripts, raw HTML, and unknown nodes in every field', () => {
    for (const name of Object.keys(RICH_TEXT_FIELDS) as (keyof typeof RICH_TEXT_FIELDS)[]) {
      for (const node of [
        { type: 'html', content: '<b>Abu Bakr</b>' },
        { type: 'script', content: [text('alert(1)')] },
        { type: 'codeBlock', content: [text('x')] },
      ]) {
        expect(validateRichTextField(name, field(doc(node))).ok).toBe(false);
        expect(validateRichTextField(name, field(doc(paragraph(node)))).ok).toBe(false);
      }
      expect(
        validateRichTextField(name, field(doc(paragraph(text('<script>alert(1)</script>'))))),
      ).toMatchObject({
        ok: true,
      });
    }
  });

  it('rejects extra attributes such as onclick and href', () => {
    const onclick = { ...mention(ABU_BAKR), attrs: { entityId: ABU_BAKR, onclick: 'alert(1)' } };
    const href = { ...honorific('radi'), attrs: { key: 'radi', href: 'https://example.com' } };
    expect(validateRichTextField('account', field(doc(paragraph(onclick)))).ok).toBe(false);
    expect(validateRichTextField('account', field(doc(paragraph(href)))).ok).toBe(false);
    expect(
      validateRichTextField(
        'account',
        field(doc({ ...paragraph(text('x')), attrs: { onclick: 'x' } })),
      ).ok,
    ).toBe(false);
  });

  it('rejects an outside link in every field', () => {
    for (const name of Object.keys(RICH_TEXT_FIELDS) as (keyof typeof RICH_TEXT_FIELDS)[]) {
      expect(validateRichTextField(name, field(doc(paragraph(text('Abu Bakr', [link]))))).ok).toBe(
        false,
      );
    }
  });

  describe('paste cleanup, server side: an account document', () => {
    it.each([
      ['a link mark', doc(paragraph(text('Abu Bakr', [link])))],
      ['a table node', doc({ type: 'table', content: [{ type: 'tableRow', content: [] }] })],
      ['an image', doc(image)],
    ])('is rejected when it contains %s', (_name, pasted) => {
      const result = validateRichTextField('account', field(pasted));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues.length).toBeGreaterThan(0);
        expect(result.issues.every((issue) => issue.path[0] === 'doc')).toBe(true);
      }
    });

    it('accepts the same text once the link is plain text', () => {
      expect(
        validateRichTextField('account', field(doc(paragraph(text('Abu Bakr at Badr'))))).ok,
      ).toBe(true);
    });
  });

  describe('schema version', () => {
    it('rejects an unknown version, with the issue on schemaVersion', () => {
      for (const version of [0, 3, 99, -1]) {
        const result = validateRichTextField('story', field(STORY_DOC, version));
        expect(result).toEqual({
          ok: false,
          issues: [
            {
              path: ['schemaVersion'],
              message: `Unknown rich-text schema version ${String(version)}`,
            },
          ],
        });
      }
    });

    it('rejects a missing, fractional, or non-numeric version', () => {
      expect(validateRichTextField('story', { doc: STORY_DOC }).ok).toBe(false);
      expect(validateRichTextField('story', field(STORY_DOC, 1.5)).ok).toBe(false);
      expect(validateRichTextField('story', { schemaVersion: '1', doc: STORY_DOC }).ok).toBe(false);
    });

    it('rejects anything that is not exactly a version and a document', () => {
      expect(validateRichTextField('story', null).ok).toBe(false);
      expect(validateRichTextField('story', STORY_DOC).ok).toBe(false);
      expect(validateRichTextField('story', { ...field(STORY_DOC), html: '<b>x</b>' }).ok).toBe(
        false,
      );
    });

    it('registers the current version, and parseRichTextField reads registered versions only', () => {
      expect(Object.keys(RICH_TEXT_DOC_SCHEMAS).map(Number)).toContain(RICH_TEXT_SCHEMA_VERSION);
      expect(parseRichTextField('story', field(STORY_DOC, 1)).ok).toBe(true);
      expect(parseRichTextField('story', field(STORY_DOC, 2)).ok).toBe(true);
      expect(parseRichTextField('story', field(STORY_DOC, 3)).ok).toBe(false);
      expect(parseRichTextField('account', field(doc(image), 1)).ok).toBe(false);
    });

    it('reads a version 1 document for display, but new saves must be the current version', () => {
      expect(parseRichTextField('story', field(STORY_DOC, 1)).ok).toBe(true);
      expect(validateRichTextField('story', field(STORY_DOC, 1))).toEqual({
        ok: false,
        issues: [
          {
            path: ['schemaVersion'],
            message: `New saves use rich-text schema version ${String(RICH_TEXT_SCHEMA_VERSION)}`,
          },
        ],
      });
    });

    it('lets a quotation point at a passage in version 2 only', () => {
      const pointing = doc({
        type: 'quotation',
        attrs: { translation: 'Indeed', passageId: PASSAGE },
      });
      expect(validateRichTextField('story', field(pointing, 2)).ok).toBe(true);
      expect(parseRichTextField('story', field(pointing, 1)).ok).toBe(false);
    });

    it('is read by the model and the registry for the same versions', () => {
      for (const version of Object.keys(RICH_TEXT_DOC_SCHEMAS).map(Number)) {
        expect(storyFieldSchema.safeParse(field(STORY_DOC, version)).success).toBe(true);
      }
      expect(Object.keys(RICH_TEXT_DOC_SCHEMAS).map(Number)).toEqual([1, 2]);
    });
  });
});
