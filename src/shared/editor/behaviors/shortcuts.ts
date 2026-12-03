import { Extension, InputRule, textblockTypeInputRule, wrappingInputRule } from '@tiptap/core';

import type { RichTextField } from '../extensions';

/**
 * The shortcuts of plan 7.9, for the nodes the field has: typing `##` starts a section heading,
 * `###` a subheading, `>` a quotation, `-` or `1.` a list. Bold, italic, headings, and lists also
 * have keyboard shortcuts, and Enter in a list starts the next item. Undo and redo have theirs
 * from `UndoRedo`. A field without a node has no shortcut for it.
 */
export function shortcutsFor(_field: RichTextField) {
  return Extension.create({
    name: 'shortcuts',

    addInputRules() {
      const { nodes } = this.editor.schema;
      const rules: InputRule[] = [];
      if (nodes.heading !== undefined) {
        const type = nodes.heading;
        rules.push(
          textblockTypeInputRule({ find: /^##\s$/u, type, getAttributes: { level: 2 } }),
          textblockTypeInputRule({ find: /^###\s$/u, type, getAttributes: { level: 3 } }),
        );
      }
      if (nodes.bulletList !== undefined) {
        rules.push(wrappingInputRule({ find: /^\s*[-+*]\s$/u, type: nodes.bulletList }));
      }
      if (nodes.orderedList !== undefined) {
        rules.push(wrappingInputRule({ find: /^1\.\s$/u, type: nodes.orderedList }));
      }
      const quotation = nodes.quotation;
      if (quotation !== undefined) {
        rules.push(
          new InputRule({
            find: /^>\s$/u,
            handler: ({ state, range }) => {
              const $start = state.doc.resolve(range.from);
              // A quotation is a block of the story itself, never inside a list item.
              if ($start.depth !== 1) {
                return null;
              }
              state.tr.replaceWith(
                $start.before(),
                $start.after(),
                quotation.create({ translation: '', original: null, reference: null }),
              );
              return undefined;
            },
          }),
        );
      }
      return rules;
    },

    // The commands are read when a key is pressed: they work on the state of that moment.
    addKeyboardShortcuts() {
      const { editor } = this;
      return {
        'Mod-b': () => editor.commands.toggleMark('bold'),
        'Mod-i': () => editor.commands.toggleMark('italic'),
        'Mod-Alt-0': () => editor.commands.setNode('paragraph'),
        'Mod-Alt-2': () => editor.commands.toggleNode('heading', 'paragraph', { level: 2 }),
        'Mod-Alt-3': () => editor.commands.toggleNode('heading', 'paragraph', { level: 3 }),
        'Mod-Shift-8': () => editor.commands.toggleList('bulletList', 'listItem'),
        'Mod-Shift-7': () => editor.commands.toggleList('orderedList', 'listItem'),
        Enter: () => editor.commands.splitListItem('listItem'),
      };
    },
  });
}
