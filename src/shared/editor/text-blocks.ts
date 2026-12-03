import { assertNever } from '@/shared/helpers';

import type { Block, Doc, Inline, ListItem } from './doc-types';

/** What stands for a mention, an honorific, or a citation in a block's text: one character, as in the editor. */
export const ATOM = '￼';

const inlineText = (node: Inline): string => {
  switch (node.type) {
    case 'text':
      return node.text;
    case 'entityMention':
    case 'honorific':
    case 'citation':
      return ATOM;
    default:
      return assertNever(node);
  }
};

const textOf = (content: readonly Inline[] | undefined): string =>
  (content ?? []).map(inlineText).join('');

const listItemBlocks = (item: ListItem): string[] =>
  item.content.map((paragraph) => textOf(paragraph.content));

function blockTexts(block: Block): string[] {
  switch (block.type) {
    case 'paragraph':
    case 'heading':
      return [textOf(block.content)];
    case 'bulletList':
    case 'orderedList':
      return block.content.flatMap(listItemBlocks);
    case 'quotation': {
      const { translation, original, reference } = block.attrs;
      return [
        translation,
        original,
        ...(reference !== null && reference !== undefined && 'text' in reference
          ? [reference.text]
          : []),
      ].flatMap((text) => (text === null || text === undefined ? [] : [text]));
    }
    case 'image':
      return block.attrs.caption === null || block.attrs.caption === undefined
        ? []
        : [block.attrs.caption];
    case 'video':
      return [];
    default:
      return assertNever(block);
  }
}

/**
 * The text of every block of a document, one string each, with a mention, an honorific, or a
 * citation as `ATOM`, exactly as the editor reads a block when it looks for names. Empty blocks
 * are kept, so the caller never has to guess where one ends.
 */
export function textBlocksOf(doc: Doc): string[] {
  return doc.content.flatMap(blockTexts);
}
