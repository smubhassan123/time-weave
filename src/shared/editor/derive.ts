import { assertNever, normalizeSearchText } from '@/shared/helpers';
import type { StoryField } from '@/shared/model';

import { RichTextReferenceError } from './errors';

/**
 * What a document needs from the database to be read as text, as plain data the caller builds:
 * each mentioned entity's transliterated name and every alias in any script, and each honorific
 * key's English form. A mention that redirects (`redirect_to_entity_id`) is resolved by the
 * caller: the entry for the stored id holds the name and aliases of the entity it leads to.
 */
export interface DeriveLookup {
  entities: Readonly<Record<string, { transliteration: string; aliases: readonly string[] }>>;
  honorifics: Readonly<Record<string, { english: string }>>;
}

/** The ids a document refers to, each once, in document order (`f_refs`, ADR 0002). */
export interface RichTextRefs {
  entities: string[];
  events: string[];
  sources: string[];
  assets: string[];
}

/** The derived copies of one document (`f_text`, `f_search`, `f_refs`). */
export interface DerivedRichText {
  text: string;
  search: string;
  refs: RichTextRefs;
}

/** An account or path note document is a story document with fewer tools, so one type reads all. */
type Doc = StoryField['doc'];
type Block = Doc['content'][number];
type ListItem = Extract<Block, { type: 'bulletList' }>['content'][number];
type Inline = NonNullable<Extract<Block, { type: 'paragraph' }>['content']>[number];

/**
 * Walks a parsed document once and returns its plain text, its search text, and its references.
 *
 * - `text`: one line per paragraph, heading, list item, quotation part, and image caption, joined
 *   by newlines, with runs of whitespace in a line made one space and empty lines left out. A
 *   mention reads as the entity's transliterated name and an honorific, set off by a space, as its
 *   English form. A quotation reads as translation, original, then reference
 *   text. A video and a citation add no text.
 * - `search`: the normalized text followed by every alias of every mentioned entity, so a Latin
 *   query also finds prose that names someone in Arabic script.
 *
 * It is a pure function of the document and the lookup, so the same call at publish time, with a
 * lookup built from the release, finds a renamed entity under its new name.
 */
export function deriveRichText(doc: Doc, lookup: DeriveLookup): DerivedRichText {
  const entities = new Set<string>();
  const events = new Set<string>();
  const sources = new Set<string>();
  const assets = new Set<string>();
  const lines: string[] = [];

  const entity = (id: string) => {
    const found = lookup.entities[id];
    if (found === undefined) {
      throw new RichTextReferenceError('entity', id);
    }
    entities.add(id);
    return found;
  };

  const inlineText = (node: Inline): string => {
    switch (node.type) {
      case 'text':
        for (const mark of node.marks ?? []) {
          if (mark.type === 'eventRef') {
            events.add(mark.attrs.eventId);
          }
        }
        return node.text;
      case 'entityMention':
        return entity(node.attrs.entityId).transliteration;
      case 'honorific': {
        const found = lookup.honorifics[node.attrs.key];
        if (found === undefined) {
          throw new RichTextReferenceError('honorific', node.attrs.key);
        }
        return ` ${found.english}`;
      }
      case 'citation':
        sources.add(node.attrs.sourceId);
        return '';
      default:
        return assertNever(node);
    }
  };

  const line = (value: string | null | undefined) => {
    const collapsed = (value ?? '').replace(/\s+/gu, ' ').trim();
    if (collapsed !== '') {
      lines.push(collapsed);
    }
  };
  const inlineLine = (content: readonly Inline[] | undefined): void => {
    line((content ?? []).map(inlineText).join(''));
  };
  const listItem = (item: ListItem): void => {
    for (const paragraph of item.content) {
      inlineLine(paragraph.content);
    }
  };

  const block = (node: Block): void => {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
        inlineLine(node.content);
        break;
      case 'bulletList':
      case 'orderedList':
        node.content.forEach(listItem);
        break;
      case 'quotation': {
        const { translation, original, reference } = node.attrs;
        line(translation);
        line(original);
        if (reference !== null && reference !== undefined) {
          if ('sourceId' in reference) {
            sources.add(reference.sourceId);
          } else {
            line(reference.text);
          }
        }
        break;
      }
      case 'image':
        assets.add(node.attrs.assetId);
        line(node.attrs.caption);
        break;
      case 'video':
        break;
      default:
        assertNever(node);
    }
  };

  doc.content.forEach(block);

  const text = lines.join('\n');
  const aliases = new Set([...entities].flatMap((id) => lookup.entities[id]?.aliases ?? []));
  return {
    text,
    search: normalizeSearchText([text, ...aliases].join('\n')),
    refs: {
      entities: [...entities],
      events: [...events],
      sources: [...sources],
      assets: [...assets],
    },
  };
}
