// @vitest-environment jsdom
import type { Editor, JSONContent } from '@tiptap/core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import { createTestEditor, jsonOf, TEST_HONORIFICS } from './testing/editor-harness';
import { validateRichTextField } from './validate';

const options = { honorifics: TEST_HONORIFICS, honorificOf: () => null, mentionIndex: () => null };
const ABU_BAKR = '00000000-0000-4000-8000-000000000001';
const BADR = '00000000-0000-4000-8000-000000000003';

let editor: Editor | undefined;
afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

function pasteInto(field: 'story' | 'account', html: string): JSONContent {
  editor = createTestEditor(field, options, { type: 'doc', content: [{ type: 'paragraph' }] });
  editor.commands.focus();
  editor.view.pasteHTML(html);
  return jsonOf(editor);
}

/** The node types and marks that remain in a document. */
function kinds(doc: JSONContent): Set<string> {
  const found = new Set<string>();
  const walk = (node: JSONContent) => {
    found.add(node.type ?? '');
    for (const mark of node.marks ?? []) {
      found.add(`mark:${mark.type}`);
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  return found;
}

const OUTSIDE_CONTENT =
  '<p>See <a href="https://example.com/page" onclick="alert(1)">this page</a> and <b>bold words</b>.</p>' +
  '<table><thead><tr><th>Year</th><th>Event</th></tr></thead>' +
  '<tbody><tr><td>624</td><td>Badr</td></tr></tbody></table>' +
  '<p><img src="https://example.com/a.png" alt="x"></p>' +
  '<script>alert(2)</script><style>p{color:red}</style>' +
  '<h1>A big heading</h1><ul><li>an item</li></ul><blockquote>quoted</blockquote>';

describe('pasting from outside into a narrative', () => {
  let pasted: JSONContent = { type: 'doc' };
  beforeAll(() => {
    pasted = pasteInto('account', OUTSIDE_CONTENT);
  });

  it('leaves only paragraphs, text, and the marks a narrative allows', () => {
    expect([...kinds(pasted)].sort()).toEqual(['doc', 'mark:bold', 'paragraph', 'text']);
  });

  it('turns a link to an outside website into plain text, and keeps its words', () => {
    const text = JSON.stringify(pasted);
    expect(text).toContain('this page');
    expect(text).not.toContain('example.com');
    expect(text).not.toContain('href');
    expect(text).not.toContain('onclick');
  });

  it('keeps the words of a table, and drops the image, the script, and the style', () => {
    const text = JSON.stringify(pasted);
    for (const word of ['Year', 'Event', '624', 'Badr', 'A big heading', 'an item', 'quoted']) {
      expect(text).toContain(word);
    }
    expect(text).not.toContain('alert');
    expect(text).not.toContain('color:red');
    expect(text).not.toContain('a.png');
  });

  it('is a document the account schema accepts', () => {
    expect(
      validateRichTextField('account', { schemaVersion: RICH_TEXT_SCHEMA_VERSION, doc: pasted }).ok,
    ).toBe(true);
  });
});

describe('pasting from outside into a story', () => {
  let pasted: JSONContent = { type: 'doc' };
  beforeAll(() => {
    pasted = pasteInto('story', OUTSIDE_CONTENT);
  });

  it('keeps a list, and leaves out links, tables, images, and the headings it does not offer', () => {
    expect([...kinds(pasted)].sort()).toEqual([
      'bulletList',
      'doc',
      'listItem',
      'mark:bold',
      'paragraph',
      'text',
    ]);
    expect(
      validateRichTextField('story', { schemaVersion: RICH_TEXT_SCHEMA_VERSION, doc: pasted }).ok,
    ).toBe(true);
  });
});

describe('pasting markup that imitates the editor’s own nodes', () => {
  it('ignores a mention or image written by hand, which has no attributes to read', () => {
    const pasted = pasteInto(
      'story',
      '<p>a <span data-type="entityMention"></span> b <span data-type="entityMention" data-attrs="not json"></span></p>' +
        '<div data-type="image"></div><div data-type="quotation" data-attrs="{}"></div>',
    );
    expect(kinds(pasted)).toEqual(new Set(['doc', 'paragraph', 'text']));
  });
});

describe('copying and pasting inside the editor', () => {
  it('keeps a mention, an event link, and a quotation as they were', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'entityMention', attrs: { entityId: ABU_BAKR } },
            { type: 'text', text: ' at ' },
            { type: 'text', text: 'Badr', marks: [{ type: 'eventRef', attrs: { eventId: BADR } }] },
          ],
        },
        {
          type: 'quotation',
          attrs: {
            translation: 'Victory',
            original: 'نصر',
            reference: { text: "Qur'an 3:123" },
            passageId: null,
          },
        },
      ],
    };
    editor = createTestEditor('story', options, content);
    editor.commands.selectAll();
    const { dom } = editor.view.serializeForClipboard(editor.state.selection.content());
    editor.commands.setContent({ type: 'doc', content: [{ type: 'paragraph' }] });
    editor.commands.focus();
    editor.view.pasteHTML(dom.innerHTML);
    const pasted = jsonOf(editor).content?.filter(
      (node) => node.type !== 'paragraph' || node.content,
    );
    expect(pasted).toEqual(content.content);
  });
});
