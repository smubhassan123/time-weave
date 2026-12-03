import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { findPossibleMentions } from '../mention-match';
import type { MentionIndex, MentionTarget, PossibleMention } from '../mention-match';

/**
 * "Make this a mention" (plan 7.9): plain text that reads exactly as the name of one known
 * person, polity, or group is marked quietly. Nothing is ever converted by itself: the editor
 * offers the action and the author decides what the text says.
 */
export const possibleMentionKey = new PluginKey<DecorationSet>('possibleMentions');

export interface PossibleMentionOptions {
  /** The names to compare with, read each time: the list can grow while the editor is open. */
  readonly getIndex: () => MentionIndex<MentionTarget> | null;
}

/**
 * The names in each textblock, found once per block: ProseMirror shares the blocks an edit did
 * not touch, so typing only looks at the block being typed in.
 */
function createDecorator(getIndex: PossibleMentionOptions['getIndex']) {
  let found = new WeakMap<Node, PossibleMention[]>();
  let indexOfFound: MentionIndex<MentionTarget> | null = null;
  const placesOf = (block: Node, index: MentionIndex<MentionTarget>): PossibleMention[] => {
    if (index !== indexOfFound) {
      indexOfFound = index;
      found = new WeakMap();
    }
    const cached = found.get(block);
    if (cached !== undefined) {
      return cached;
    }
    // Every character of the text, and every atom, is one position, so offsets are positions.
    const places = findPossibleMentions(
      index,
      block.textBetween(0, block.content.size, undefined, '\ufffc'),
    );
    found.set(block, places);
    return places;
  };
  return (doc: Node): DecorationSet => {
    const index = getIndex();
    const decorations: Decoration[] = [];
    if (index === null) {
      return DecorationSet.empty;
    }
    doc.descendants((node, pos) => {
      if (!node.isTextblock) {
        return true;
      }
      for (const place of placesOf(node, index)) {
        decorations.push(
          Decoration.inline(
            pos + 1 + place.from,
            pos + 1 + place.to,
            { class: 'possible-mention' },
            { id: place.id },
          ),
        );
      }
      return false;
    });
    return DecorationSet.create(doc, decorations);
  };
}

export const possibleMentions = Extension.create<PossibleMentionOptions>({
  name: 'possibleMentions',

  addOptions: () => ({ getIndex: () => null }),

  addProseMirrorPlugins() {
    const decorationsOf = createDecorator(this.options.getIndex);
    return [
      new Plugin<DecorationSet>({
        key: possibleMentionKey,
        state: {
          init: (_config, state) => decorationsOf(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorationsOf(tr.doc) : old),
        },
        props: { decorations: (state) => possibleMentionKey.getState(state) ?? null },
      }),
    ];
  },
});

/** The name under the cursor that could be a mention, if any. */
export function possibleMentionAt(state: EditorState, pos: number): PossibleMention | null {
  const found = possibleMentionKey.getState(state)?.find(pos, pos)[0];
  const spec = found?.spec as { id?: unknown } | undefined;
  return found === undefined || typeof spec?.id !== 'string'
    ? null
    : { from: found.from, to: found.to, id: spec.id };
}
