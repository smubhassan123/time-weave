import type { JSONContent } from '@tiptap/core';
import type { Editor } from '@tiptap/react';

/**
 * Puts a block after the block the caret is in, or in place of an empty paragraph, and leaves
 * the editor focused: how a quotation, an image, and a video go into a story.
 */
export function insertBlock(editor: Editor, content: JSONContent): void {
  const { $from } = editor.state.selection;
  const emptyParagraph =
    $from.depth === 1 && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
  editor
    .chain()
    .focus()
    .insertContentAt(
      emptyParagraph ? { from: $from.before(), to: $from.after() } : $from.after(1),
      content,
    )
    .run();
}
