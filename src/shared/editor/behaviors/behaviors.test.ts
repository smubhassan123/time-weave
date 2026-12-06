// @vitest-environment jsdom
import type { Editor, JSONContent } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';

import { createMentionIndex } from '../mention-match';
import { createTestEditor, jsonOf, TEST_HONORIFICS, typeText } from '../testing/editor-harness';

import { possibleMentionAt } from './index';
import type { BehaviorOptions } from './index';

const ABU_BAKR = '00000000-0000-4000-8000-000000000001';
const SALMAN = '00000000-0000-4000-8000-000000000002';
const HONORIFIC_OF: Record<string, string> = { [ABU_BAKR]: 'companion' };

const INDEX = createMentionIndex([
  { id: ABU_BAKR, forms: ['Abu Bakr', 'al-Ṣiddīq'] },
  { id: SALMAN, forms: ['Salmān al-Fārisī'] },
]);

const options: BehaviorOptions = {
  honorifics: TEST_HONORIFICS,
  honorificOf: (entityId) => HONORIFIC_OF[entityId] ?? null,
  mentionIndex: () => INDEX,
};

const mention = (entityId: string): JSONContent => ({ type: 'entityMention', attrs: { entityId } });
const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content });
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content });
const text = (value: string): JSONContent => ({ type: 'text', text: value });

let editor: Editor | undefined;
function open(field: 'story' | 'account', content?: JSONContent): Editor {
  editor = createTestEditor(field, options, content);
  return editor;
}
afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

/** A new editor with the cursor at the end of the document, ready for typing. */
function typing(field: 'story' | 'account', content: JSONContent): Editor {
  const opened = open(field, content);
  opened.commands.focus('end');
  return opened;
}

describe('Markdown-style shortcuts of the story', () => {
  it('turns ## into a section heading and ### into a subheading', () => {
    const story = typing('story', doc(paragraph()));
    typeText(story, '## Digging the trench');
    expect(jsonOf(story)).toEqual(
      doc({ type: 'heading', attrs: { level: 2 }, content: [text('Digging the trench')] }),
    );
    story.commands.setContent(doc(paragraph()));
    story.commands.focus('end');
    typeText(story, '### Shifts');
    expect(jsonOf(story).content?.[0]).toMatchObject({ type: 'heading', attrs: { level: 3 } });
  });

  it('turns > into a quotation block with no translation yet', () => {
    const story = typing('story', doc(paragraph(text('Before.')), paragraph()));
    typeText(story, '> ');
    expect(jsonOf(story).content).toEqual([
      paragraph(text('Before.')),
      {
        type: 'quotation',
        attrs: { translation: '', original: null, reference: null, passageId: null },
      },
    ]);
  });

  it('turns - and 1. into lists, and Enter starts the next item', () => {
    const story = typing('story', doc(paragraph()));
    typeText(story, '- first');
    story.commands.keyboardShortcut('Enter');
    typeText(story, 'second');
    const bullets = jsonOf(story).content?.[0];
    expect(bullets?.type).toBe('bulletList');
    expect(bullets?.content?.map((item) => item.content?.[0]?.content?.[0]?.text)).toEqual([
      'first',
      'second',
    ]);

    story.commands.setContent(doc(paragraph()));
    story.commands.focus('end');
    typeText(story, '1. one');
    expect(jsonOf(story).content?.[0]?.type).toBe('orderedList');
  });

  it('makes bold and italic with the usual keys', () => {
    const story = typing('story', doc(paragraph(text('Badr'))));
    story.commands.selectAll();
    story.commands.keyboardShortcut('Mod-b');
    story.commands.keyboardShortcut('Mod-i');
    expect(jsonOf(story).content?.[0]?.content?.[0]).toEqual({
      type: 'text',
      text: 'Badr',
      marks: [{ type: 'bold' }, { type: 'italic' }],
    });
  });

  it('undoes and redoes with the usual keys', () => {
    const story = typing('story', doc(paragraph()));
    typeText(story, 'abc');
    story.commands.undo();
    expect(story.getText()).toBe('');
    story.commands.redo();
    expect(story.getText()).toBe('abc');
  });

  it('leaves ##, >, - and 1. as plain text in a narrative, which has no such tools', () => {
    for (const typed of ['## x', '> x', '- x', '1. x']) {
      const account = typing('account', doc(paragraph()));
      typeText(account, typed);
      expect(jsonOf(account)).toEqual(doc(paragraph(text(typed))));
      account.destroy();
    }
  });
});

describe('honorifics typed after a name', () => {
  it('absorbs ﷺ typed after a mention whose entity has an honorific, so it is not doubled', () => {
    const story = typing('story', doc(paragraph(mention(ABU_BAKR))));
    typeText(story, ' ﷺ');
    expect(jsonOf(story)).toEqual(doc(paragraph(mention(ABU_BAKR))));
    typeText(story, ' (pbuh)');
    typeText(story, ' peace be upon him');
    expect(jsonOf(story)).toEqual(doc(paragraph(mention(ABU_BAKR))));
  });

  it('absorbs it when typed straight after the mention, with no space', () => {
    const story = typing('story', doc(paragraph(mention(ABU_BAKR))));
    typeText(story, 'ﷺ');
    expect(jsonOf(story)).toEqual(doc(paragraph(mention(ABU_BAKR))));
  });

  it('makes an honorific node of ﷺ, (pbuh) and the English words after a plain name', () => {
    const cases: [string, string][] = [
      ['ﷺ', 'the-prophet'],
      ['(pbuh)', 'the-prophet'],
      ['(PBUH)', 'the-prophet'],
      ['peace and blessings be upon him', 'the-prophet'],
      ['(ra)', 'companion'],
    ];
    for (const [typed, key] of cases) {
      const story = typing('story', doc(paragraph(text('Hasan'))));
      typeText(story, ` ${typed}`);
      expect(jsonOf(story)).toEqual(
        doc(paragraph(text('Hasan'), { type: 'honorific', attrs: { key } })),
      );
      story.destroy();
    }
  });

  it('works the same in a narrative, and keeps the words after it', () => {
    const account = typing('account', doc(paragraph(text('Hasan'))));
    typeText(account, ' ﷺ said');
    expect(jsonOf(account)).toEqual(
      doc(
        paragraph(
          text('Hasan'),
          { type: 'honorific', attrs: { key: 'the-prophet' } },
          text(' said'),
        ),
      ),
    );
  });

  it('makes an honorific node after a mention whose entity has none', () => {
    const story = typing('story', doc(paragraph(mention(SALMAN))));
    typeText(story, ' ﷺ');
    expect(jsonOf(story).content?.[0]?.content?.[1]).toEqual({
      type: 'honorific',
      attrs: { key: 'the-prophet' },
    });
  });

  it('does not change a Latin form that is glued to a word', () => {
    const story = typing('story', doc(paragraph(text('para'))));
    typeText(story, '(as)');
    expect(jsonOf(story)).toEqual(doc(paragraph(text('para(as)'))));
  });

  it('leaves the typed text as it was when the author backspaces the change', () => {
    const story = typing('story', doc(paragraph(text('Hasan'))));
    typeText(story, ' ﷺ');
    story.commands.keyboardShortcut('Backspace');
    expect(jsonOf(story)).toEqual(doc(paragraph(text('Hasan ﷺ'))));
  });
});

describe('mixed directions in the editor', () => {
  it('gives each block dir="auto" and isolates an Arabic phrase, as the renderer does', () => {
    const story = open(
      'story',
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [text('Title')] },
        paragraph(text('He said قال أبو بكر twice.')),
      ),
    );
    const html = story.view.dom.innerHTML;
    expect(html).toContain('<h2 dir="auto">');
    expect(html).toContain('<p dir="auto">');
    expect(html).toContain('<bdi lang="ar" dir="rtl" class="rich-arabic">قال أبو بكر</bdi>');
  });

  it('adds nothing to the stored document', () => {
    const content = doc(paragraph(text('قال')));
    expect(open('story', content).getJSON()).toEqual(content);
  });
});

describe('"Make this a mention" hints', () => {
  it('marks plain text that is a known name, and never converts it by itself', () => {
    const story = open('story', doc(paragraph(text('Then Salmān al-Fārisī spoke.'))));
    expect(story.view.dom.querySelector('.possible-mention')?.textContent).toBe('Salmān al-Fārisī');
    expect(jsonOf(story).content?.[0]?.content).toEqual([text('Then Salmān al-Fārisī spoke.')]);
  });

  it('finds the name under the cursor, and the action makes it a mention', () => {
    const story = open('story', doc(paragraph(text('Then Salmān al-Fārisī spoke.'))));
    story.commands.setTextSelection(8);
    const hint = possibleMentionAt(story.state, story.state.selection.from);
    expect(hint).toMatchObject({ id: SALMAN });
    if (hint === null) {
      throw new Error('no hint');
    }
    story.chain().insertContentAt({ from: hint.from, to: hint.to }, mention(hint.id)).run();
    expect(jsonOf(story).content?.[0]?.content).toEqual([
      text('Then '),
      mention(SALMAN),
      text(' spoke.'),
    ]);
    expect(story.view.dom.querySelector('.possible-mention')).toBeNull();
  });

  it('marks nothing when the text is not a name, or text is already a mention', () => {
    const story = open('story', doc(paragraph(mention(SALMAN), text(' and the cold wind'))));
    expect(story.view.dom.querySelector('.possible-mention')).toBeNull();
    story.commands.setTextSelection(3);
    expect(possibleMentionAt(story.state, 3)).toBeNull();
  });
});
