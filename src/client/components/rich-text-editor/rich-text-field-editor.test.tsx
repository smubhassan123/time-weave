// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RichTextValue } from '@/shared/editor';
import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';
import type { SimilarEntityCandidate } from '@/shared/model';

import { RichTextFieldEditor } from './rich-text-field-editor';
import type { RichTextFieldEditorProps } from './rich-text-field-editor';
import { installLayoutStubs } from './testing/dom-stubs';

const { saveWorkingCopy, saveEdit, dropWorkingCopy } = vi.hoisted(() => ({
  saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true as const, data: { updatedAt: 'now' } })),
  saveEdit: vi.fn(),
  dropWorkingCopy: vi.fn(() => Promise.resolve({ ok: true as const, data: { dropped: true } })),
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: { saveWorkingCopy, saveEdit, dropWorkingCopy },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ALI = '00000000-0000-4000-8000-000000000001';
const SOURCE = '00000000-0000-4000-8000-0000000000b1';

const ali: SimilarEntityCandidate = {
  id: ALI,
  entityType: 'person',
  readiness: 'ready',
  displayName: 'Ali',
  aliases: [],
  names: { version: 1, english: 'Ali' },
  summary: null,
  honorificKey: null,
  imageryPolicy: 'default',
};

const saved: RichTextValue<'story'> = {
  schemaVersion: RICH_TEXT_SCHEMA_VERSION,
  doc: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
  },
};

let container: HTMLElement;
let root: Root;

async function mount<F extends 'story' | 'account'>(
  field: F,
  patch: Partial<RichTextFieldEditorProps<F>> = {},
) {
  const props = {
    field,
    label: 'The story',
    value: saved,
    saved,
    onChange: vi.fn(),
    people: [ali],
    events: [],
    sources: [{ id: SOURCE, title: 'Al-Ṭabarī' }],
    addPerson: null,
    workingCopy: null,
    restored: false,
    fullScreenContext: { back: '‹ Event', subtitle: 'Badr · draft' },
    ...patch,
  } as unknown as RichTextFieldEditorProps<F>;
  await act(async () => {
    root.render(<RichTextFieldEditor {...props} />);
    await Promise.resolve();
  });
  return props;
}

const labels = () =>
  [...container.querySelectorAll('[role="toolbar"] button, [role="toolbar"] select')].map((tool) =>
    tool.getAttribute('aria-label'),
  );

beforeEach(() => {
  installLayoutStubs();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

describe('the rich-text editor', () => {
  it('offers a story the whole toolbar', async () => {
    await mount('story');
    expect(labels()).toEqual([
      'Text style',
      'Bold',
      'Italic',
      'Bulleted list',
      'Numbered list',
      'Mention a person',
      'Link an event',
      'Quotation',
      'Cite a source',
      'Undo',
      'Redo',
    ]);
  });

  it('offers a narrative the same editor with only bold, italic, and the two pickers', async () => {
    await mount('account');
    expect(labels()).toEqual(['Bold', 'Italic', 'Mention a person', 'Link an event']);
    expect(container.textContent).toContain('Same editor as the story, fewer tools');
  });

  it('starts with the saved text, said to be saved, and counts its words', async () => {
    await mount('story');
    const surface = container.querySelector('[role="textbox"]');
    expect(surface?.textContent).toBe('Hello');
    expect(container.textContent).toContain('Saved');
    expect(container.textContent).toContain('1 word');
  });

  it('says when it starts from a working copy of an earlier visit', async () => {
    await mount('story', {
      restored: true,
      value: { ...saved, doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
    });
    expect(container.textContent).toContain('Restored from your working copy');
  });

  it('shows the text the form puts in from outside, and drops the working copy of what it replaces', async () => {
    const working = {
      targetType: 'event',
      targetId: '00000000-0000-4000-8000-0000000000d1',
      field: 'body',
      baseRevision: 1,
    } as const;
    const typed: RichTextValue<'story'> = {
      ...saved,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Typed' }] }],
      },
    };
    const surface = () => container.querySelector('[role="textbox"]')?.textContent;
    const props = await mount('story', { value: typed, workingCopy: working });
    expect(surface()).toBe('Typed');

    // The form goes back to what was saved, as "Discard unsaved edits" does.
    await mount('story', { ...props, value: saved, workingCopy: working });
    expect(surface()).toBe('Hello');
    expect(dropWorkingCopy).toHaveBeenCalledWith({
      targetType: 'event',
      targetId: working.targetId,
      field: 'body',
    });
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('puts a quotation into the story from the toolbar, waiting for its translation', async () => {
    const props = await mount('story');
    const quotation = container.querySelector<HTMLButtonElement>('button[aria-label="Quotation"]');
    await act(async () => {
      quotation?.click();
      await Promise.resolve();
    });
    expect(container.querySelector('[data-type="quotation"]')).not.toBeNull();
    // A quotation without a translation is nothing yet: it is never saved.
    expect(props.onChange).toHaveBeenLastCalledWith(saved);
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('fills a quotation from a passage and remembers which, until the text is changed by hand', async () => {
    const PASSAGE = '00000000-0000-4000-8000-0000000000a1';
    const props = await mount('story', {
      passages: {
        collections: [],
        passages: [
          {
            id: PASSAGE,
            reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
            arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
            translation: 'Remember the favour of God upon you.',
            eraKey: null,
            readiness: 'ready',
            links: [],
          },
        ],
      },
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Quotation"]')?.click();
      await Promise.resolve();
    });
    const select = container.querySelector<HTMLSelectElement>('[data-type="quotation"] select');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(
        select,
        PASSAGE,
      );
      select?.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    const surface = container.querySelector<HTMLElement & { editor?: Editor }>('[role="textbox"]');
    const quotation = () =>
      surface?.editor?.getJSON().content.find((node) => node.type === 'quotation')?.attrs;
    expect(quotation()).toMatchObject({
      passageId: PASSAGE,
      translation: 'Remember the favour of God upon you.',
      original: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
      reference: { text: 'Qur’an 33:9-10' },
    });
    expect(container.textContent).toContain('Copied from Qur’an 33:9-10');
    expect(props.onChange).toHaveBeenCalled();

    const translation = container.querySelector<HTMLTextAreaElement>(
      '[data-type="quotation"] textarea',
    );
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        translation,
        'My own words.',
      );
      translation?.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });
    expect(quotation()).toMatchObject({ passageId: null, translation: 'My own words.' });
  });

  it('shows the draft through the public renderer in the preview', async () => {
    await mount('story');
    const preview = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Preview as a reader',
    );
    await act(async () => {
      preview?.click();
      await Promise.resolve();
    });
    expect(container.querySelector('p')?.textContent).toBeDefined();
    expect(container.innerHTML).toContain('<p dir="auto">Hello</p>');
  });

  it('tells the cite panel there are no sources when there are none', async () => {
    await mount('story', { sources: [] });
    const cite = container.querySelector<HTMLButtonElement>('button[aria-label="Cite a source"]');
    await act(async () => {
      cite?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('There are no sources yet');
  });

  it('reports the text the author selects, and none once nothing is selected', async () => {
    const onSelectionChange = vi.fn();
    await mount('account', { onSelectionChange });
    const surface = container.querySelector<HTMLElement & { editor?: Editor }>('[role="textbox"]');
    const editor = surface?.editor;
    if (editor === undefined) {
      throw new Error('expected the editor on its surface');
    }
    // "Hello" is at positions 1 to 6.
    await act(async () => {
      editor.commands.setTextSelection({ from: 2, to: 5 });
      await Promise.resolve();
    });
    expect(onSelectionChange).toHaveBeenLastCalledWith({ from: 2, to: 5 });
    await act(async () => {
      editor.commands.setTextSelection(3);
      await Promise.resolve();
    });
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);
  });
});
