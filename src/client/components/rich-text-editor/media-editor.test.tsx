// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import { Slice } from '@tiptap/pm/model';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RichTextValue } from '@/shared/editor';
import type { AssetSummary } from '@/shared/model';

import type { EditorMedia } from './media';
import { RichTextFieldEditor } from './rich-text-field-editor';
import type { RichTextFieldEditorProps } from './rich-text-field-editor';
import { installLayoutStubs } from './testing/dom-stubs';

vi.mock('@/client/api/author-api', () => ({
  authorApi: { saveWorkingCopy: vi.fn(), saveEdit: vi.fn(), readDrawing: vi.fn() },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSET = '00000000-0000-4000-8000-0000000000a1';
const PROPHET = 'prophet';

const file: AssetSummary = {
  id: ASSET,
  mediaType: 'image/png',
  byteSize: 10,
  filename: 'map.png',
  status: 'verified',
};

const withBlocks = (...content: unknown[]): RichTextValue<'story'> =>
  ({
    schemaVersion: 1,
    doc: { type: 'doc', content: [{ type: 'paragraph' }, ...content] },
  }) as RichTextValue<'story'>;

let container: HTMLElement;
let root: Root;

async function mount(value: RichTextValue<'story'>, media?: Partial<EditorMedia>) {
  const onChange = vi.fn();
  const props: RichTextFieldEditorProps<'story'> = {
    field: 'story',
    label: 'The story',
    value,
    saved: value,
    onChange,
    people: [],
    events: [],
    sources: [],
    addPerson: null,
    workingCopy: null,
    restored: false,
    fullScreenContext: { back: '‹ Event', subtitle: 'Badr · draft' },
    media: {
      files: new Map([[ASSET, file]]),
      involved: [],
      onFile: vi.fn(),
      ...media,
    },
  };
  await act(async () => {
    root.render(<RichTextFieldEditor {...props} />);
    await Promise.resolve();
  });
  return onChange;
}

const editorOf = (): Editor => {
  const surface = container.querySelector<HTMLElement & { editor?: Editor }>('[role="textbox"]');
  if (surface?.editor === undefined) {
    throw new Error('expected the editor on its surface');
  }
  return surface.editor;
};

/** Types into an uncontrolled field and leaves it, as the author does. */
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await Promise.resolve();
  });
}

const field = (label: string): HTMLInputElement => {
  const found = [...container.querySelectorAll('label')]
    .find((candidate) => candidate.textContent.startsWith(label))
    ?.querySelector('input,select');
  if (found === null || found === undefined) {
    throw new Error(`expected a field labelled ${label}`);
  }
  return found as HTMLInputElement;
};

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

describe('media in the story editor', () => {
  it('offers the Media menu only where the story takes media', async () => {
    await mount(withBlocks());
    expect(
      container.querySelector('button[aria-label="Add an image, a sketch, or a video"]'),
    ).not.toBeNull();
  });

  it('shows an image through the author’s asset route, and asks for its caption and classification', async () => {
    await mount(
      withBlocks({
        type: 'image',
        attrs: { assetId: ASSET, caption: null, classification: null, width: 'column' },
      }),
    );
    expect(container.querySelector('figure[data-type="image"] img')?.getAttribute('src')).toBe(
      `/author/assets/${ASSET}`,
    );
    expect(container.textContent).toContain('Add a caption before publishing.');
    expect(container.textContent).toContain('Say what it shows before publishing.');
  });

  it('keeps the classification and caption of an image, and tells the record about them', async () => {
    const onDescribe = vi.fn();
    const onChange = await mount(
      withBlocks({
        type: 'image',
        attrs: { assetId: ASSET, caption: 'The route', classification: null, width: 'column' },
      }),
      { onDescribe },
    );
    const select = field('What it shows') as unknown as HTMLSelectElement;
    await act(async () => {
      select.value = 'map';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    expect(onDescribe).toHaveBeenCalledWith(ASSET, { caption: 'The route', classification: 'map' });
    expect(JSON.stringify(onChange.mock.lastCall)).toContain('"classification":"map"');
  });

  it('warns, as the author sets it, when an image of a person does not fit a person’s policy', async () => {
    await mount(
      withBlocks({
        type: 'image',
        attrs: {
          assetId: ASSET,
          caption: 'Portrait',
          classification: 'photograph_of_person',
          width: 'column',
        },
      }),
      { involved: [{ displayName: 'Muhammad', honorificKey: PROPHET, imageryPolicy: 'allowed' }] },
    );
    // Prophets can never be allowed, whatever the stored policy says.
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Muhammad');
  });

  it('does not warn for an image of a person whose policy allows it', async () => {
    await mount(
      withBlocks({
        type: 'image',
        attrs: {
          assetId: ASSET,
          caption: 'Portrait',
          classification: 'photograph_of_person',
          width: 'column',
        },
      }),
      { involved: [{ displayName: 'Someone', honorificKey: null, imageryPolicy: 'allowed' }] },
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps the start and end times of a video, and changes them as written', async () => {
    const onChange = await mount(
      withBlocks({
        type: 'video',
        attrs: { provider: 'youtube', videoId: 'abcdefghijk', start: 90, end: 120 },
      }),
    );
    expect(field('Starts at').value).toBe('1:30');
    expect(field('Ends at').value).toBe('2:00');
    await enter(field('Ends at'), '2m30s');
    expect(JSON.stringify(onChange.mock.lastCall)).toContain('"start":90,"end":150');
    await enter(field('Ends at'), '');
    expect(JSON.stringify(onChange.mock.lastCall)).toContain('"start":90,"end":null');
  });

  it('refuses an end that does not come after the start, and a time it cannot read', async () => {
    const onChange = await mount(
      withBlocks({
        type: 'video',
        attrs: { provider: 'youtube', videoId: 'abcdefghijk', start: 90, end: null },
      }),
    );
    onChange.mockClear();
    await enter(field('Ends at'), '1:00');
    expect(container.textContent).toContain('The end must come after the start.');
    await enter(field('Starts at'), 'later');
    expect(container.textContent).toContain('Write a time such as');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('makes a video block of a pasted YouTube link, with its start time', async () => {
    const onChange = await mount(withBlocks());
    const editor = editorOf();
    const handled = editor.view.someProp('handlePaste', (handle) =>
      handle(
        editor.view,
        {
          clipboardData: {
            files: [],
            getData: () => 'https://www.youtube.com/watch?v=abcdefghijk&t=1m30s',
          },
          preventDefault: vi.fn(),
        } as unknown as ClipboardEvent,
        Slice.empty,
      ),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(handled).toBe(true);
    expect(JSON.stringify(onChange.mock.lastCall)).toContain(
      '"type":"video","attrs":{"provider":"youtube","videoId":"abcdefghijk","start":90,"end":null}',
    );
  });

  it('leaves any other pasted text to the editor', async () => {
    await mount(withBlocks());
    const editor = editorOf();
    const handled = editor.view.someProp('handlePaste', (handle) =>
      handle(
        editor.view,
        {
          clipboardData: { files: [], getData: () => 'https://example.com/a' },
          preventDefault: vi.fn(),
        } as unknown as ClipboardEvent,
        Slice.empty,
      ),
    );
    expect(handled).toBeFalsy();
  });

  it('lets the media list insert an image at the cursor through the editor', async () => {
    const registerInsert = vi.fn();
    const onChange = await mount(withBlocks(), { registerInsert });
    const insert = registerInsert.mock.calls.findLast((call) => call[0] !== null)?.[0] as {
      image: (image: unknown) => void;
    };
    await act(async () => {
      insert.image({ assetId: ASSET, caption: 'The route', classification: 'map' });
      await Promise.resolve();
    });
    expect(JSON.stringify(onChange.mock.lastCall)).toContain(`"assetId":"${ASSET}"`);
  });
});
