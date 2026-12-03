import { Editor } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { UndoRedo } from '@tiptap/extensions';

import { behaviorsFor } from '../behaviors';
import type { BehaviorOptions } from '../behaviors';
import { extensionsFor } from '../extensions';
import type { RichTextField } from '../extensions';

/**
 * Everything ProseMirror asks of a browser that jsdom leaves out: the geometry it measures when
 * it scrolls the cursor into view. The tests check the document, never the layout.
 */
export function installLayoutStubs(): void {
  const rect = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 };
  const stub = {
    getBoundingClientRect: () => ({ ...rect, toJSON: () => rect }),
    getClientRects: () => [],
  };
  for (const target of [Range.prototype, Element.prototype]) {
    Object.assign(target, stub);
  }
  Object.assign(Document.prototype, { elementFromPoint: () => null });
  // ProseMirror makes one to paste with.
  if (!('ClipboardEvent' in globalThis)) {
    Object.assign(globalThis, { ClipboardEvent: class extends Event {} });
  }
}

/**
 * A real Tiptap editor on a detached element, with the extensions and behaviors the app gives
 * the field. Tests that use it run in a DOM environment (`// @vitest-environment jsdom`).
 */
export function createTestEditor(
  field: RichTextField,
  options: BehaviorOptions,
  content?: JSONContent,
): Editor {
  installLayoutStubs();
  return new Editor({
    extensions: [...extensionsFor(field), ...behaviorsFor(field, options), UndoRedo],
    ...(content === undefined ? {} : { content }),
  });
}

/** The document of the editor, as the plain JSON the app stores. */
export function jsonOf(editor: Editor): JSONContent {
  return editor.getJSON() as JSONContent;
}

/** Types text one character at a time, as the keyboard does, so input rules see each one. */
export function typeText(editor: Editor, text: string): void {
  for (const character of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp('handleTextInput', (handle) =>
      handle(editor.view, from, to, character, () =>
        editor.state.tr.insertText(character, from, to),
      ),
    );
    if (handled !== true) {
      editor.view.dispatch(editor.state.tr.insertText(character, from, to));
    }
  }
}

/** The forms of the honorifics the tests use, as the conventions give them. */
export const TEST_HONORIFICS = {
  'the-prophet': {
    ligature: 'ﷺ',
    english: 'peace and blessings be upon him',
    abbreviation: '(pbuh)',
  },
  prophet: { ligature: 'عليه السلام', english: 'peace be upon him', abbreviation: '(as)' },
  companion: {
    ligature: 'رضي الله عنه',
    english: 'may God be pleased with him',
    abbreviation: '(ra)',
  },
};
