import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { arabicRuns } from '../arabic-runs';

/**
 * Mixed directions in the editor (plan 7.9, 10.9), shown the way the renderer writes them: each
 * block takes its direction from its content (`dir="auto"`), and each Arabic phrase is isolated
 * in a `bdi`. They are decorations, so the stored document has no direction in it.
 */
function decorationsOf(doc: Node): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock || node.type.name === 'listItem') {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { dir: 'auto' }));
    }
    if (node.isText && node.text !== undefined) {
      for (const run of arabicRuns(node.text)) {
        decorations.push(
          Decoration.inline(pos + run.start, pos + run.end, {
            nodeName: 'bdi',
            lang: 'ar',
            dir: 'rtl',
            class: 'rich-arabic',
          }),
        );
      }
    }
  });
  return DecorationSet.create(doc, decorations);
}

export const direction = Extension.create({
  name: 'direction',

  addProseMirrorPlugins() {
    let last: { doc: Node; set: DecorationSet } | null = null;
    return [
      new Plugin({
        key: new PluginKey('direction'),
        props: {
          decorations: (state) => {
            if (last?.doc !== state.doc) {
              last = { doc: state.doc, set: decorationsOf(state.doc) };
            }
            return last.set;
          },
        },
      }),
    ];
  },
});
