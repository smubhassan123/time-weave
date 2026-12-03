import 'server-only';

import { HONORIFIC_FORMS, lookupEntryOfVersion } from '@/server/rich-text-lookup';
import {
  RichTextReferenceError,
  deriveRichText,
  parseRichTextField,
  textBlocksOf,
} from '@/shared/editor';
import type { DeriveLookup, DerivedRichText, RichTextField } from '@/shared/editor';

import type { EntityEntry } from './catalog';
import type { ItemRef, ValidationProblem } from './types';

type Doc = Parameters<typeof deriveRichText>[0];

/** An image in a story, as the document stores it. */
export interface ImageNode {
  readonly assetId: string;
  readonly caption?: string | null | undefined;
  readonly classification?: string | null | undefined;
}

/** One rich-text field of an included item, read and derived. */
export interface TextDoc {
  /** The item the text belongs to (a reading path for the note of one of its steps). */
  readonly owner: ItemRef;
  /** Where in the item, for messages: `story`, `account`, or `note of step 3`. */
  readonly where: string;
  readonly derived: DerivedRichText;
  /** The text of each block, with a mention or honorific as one character (`textBlocksOf`), for the attention list. */
  readonly blocks: readonly string[];
  readonly images: readonly ImageNode[];
}

/** What `deriveRichText` reads from the database: every entity's names, in any state. */
export function createDeriveLookup(entities: ReadonlyMap<string, EntityEntry>): DeriveLookup {
  return {
    entities: Object.fromEntries(
      [...entities].map(([id, entry]) => [id, lookupEntryOfVersion(entry.version)]),
    ),
    honorifics: HONORIFIC_FORMS,
  };
}

/** The columns of a stored field: the document and the schema version it was written under. */
export interface StoredText {
  readonly doc: unknown;
  readonly schemaVersion: number | null;
}

/**
 * Parses a stored field with the schema of the version it was written under and derives its
 * references. A mention of an entity the lookup does not hold still derives (as a stub), so
 * the reference check can name it as missing; an unknown honorific or a document that does not
 * parse is a problem of the item.
 */
export function readText(
  field: RichTextField,
  owner: ItemRef,
  where: string,
  stored: StoredText,
  lookup: DeriveLookup,
  problems: ValidationProblem[],
): TextDoc | null {
  if (stored.doc === null) {
    return null;
  }
  const parsed = parseRichTextField(field, {
    schemaVersion: stored.schemaVersion,
    doc: stored.doc,
  });
  const invalid = (reason: string) => {
    problems.push({
      code: 'invalid_data',
      item: owner,
      refers: null,
      message: `The ${where} of ${owner.type.replace('_', ' ')} ${owner.id} cannot be read: ${reason}`,
    });
    return null;
  };
  if (!parsed.ok) {
    return invalid(
      parsed.issues
        .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
        .join('; '),
    );
  }
  const doc: Doc = parsed.value.doc;
  let entities = lookup.entities;
  for (;;) {
    try {
      const derived = deriveRichText(doc, { entities, honorifics: lookup.honorifics });
      const images = doc.content.flatMap((block) => (block.type === 'image' ? [block.attrs] : []));
      return { owner, where, derived, blocks: textBlocksOf(doc), images };
    } catch (error) {
      if (!(error instanceof RichTextReferenceError)) {
        throw error;
      }
      if (error.kind === 'honorific') {
        return invalid(`it uses an unknown honorific "${error.id}"`);
      }
      if (error.kind !== 'entity') {
        throw error;
      }
      entities = { ...entities, [error.id]: { transliteration: error.id, aliases: [] } };
    }
  }
}
