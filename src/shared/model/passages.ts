import { z } from 'zod';

import { passageReferenceSchema } from './passage-reference';
import { idSchema, nonBlankSchema } from './primitives';
import { passageNoteFieldSchema } from './rich-text';

/**
 * A passage (M52): a Quran verse or a hadith, linked to the events it was revealed or said
 * in. Not an entity: it has no lifespan, names, roles, or lane, and takes its time from the
 * events it links to. One schema for the content of a version row, one for its links.
 */

/** The starter eras a passage with no event can be placed in (plan 11.6, `starterEras`). */
export const passageEraKeySchema = z.enum(['meccan-phase', 'medinan-phase']);
export type PassageEraKey = z.infer<typeof passageEraKeySchema>;

export const passageRelationSchema = z.enum(['revealed_during', 'said_during', 'about']);
export type PassageRelation = z.infer<typeof passageRelationSchema>;

/** The longest note on a link (the database's check). */
export const MAX_LINK_NOTE_LENGTH = 500;

/**
 * An event a passage is tied to, how, and optionally why ("the verse about the ditch"). A
 * passage links an event once per relation.
 */
export const passageLinkSchema = z.strictObject({
  eventId: idSchema,
  relation: passageRelationSchema,
  note: z.string().trim().min(1).max(MAX_LINK_NOTE_LENGTH).optional(),
});
export type PassageLink = z.infer<typeof passageLinkSchema>;

export const passageLinksSchema = z
  .array(passageLinkSchema)
  .refine(
    (links) =>
      new Set(links.map((link) => `${link.eventId}:${link.relation}`)).size === links.length,
    { error: 'An event is linked once for each relation' },
  );

/**
 * What the author writes for one revision. The translation is the author's own: nothing is
 * bundled. A transliteration is for the Quran only. The era is the broad placement of a passage
 * that no account ties to an event, so a passage with links has none (`isPlacedOnce`).
 */
export const passageVersionSchema = z
  .strictObject({
    reference: passageReferenceSchema,
    arabic: nonBlankSchema,
    transliteration: nonBlankSchema.nullable(),
    translation: nonBlankSchema,
    sourceId: idSchema.nullable(),
    note: passageNoteFieldSchema.nullable(),
    eraKey: passageEraKeySchema.nullable(),
  })
  .refine((version) => version.reference.kind === 'quran' || version.transliteration === null, {
    error: 'Only a Quran passage has a transliteration',
    path: ['transliteration'],
  });
export type PassageVersion = z.infer<typeof passageVersionSchema>;

/** What is wrong with a passage that has both event links and an era. */
export const PLACEMENT_MESSAGE = 'A passage is placed by its event links or by an era, not both';

/** A passage has event links, an era, or neither (then it is unplaced): never both. */
export const isPlacedOnce = (eraKey: string | null, linkCount: number): boolean =>
  eraKey === null || linkCount === 0;

/** A Quran verse is revealed during an event, and a hadith said during one; either may be about one. */
export function relationProblem(kind: string, relation: PassageRelation): string | null {
  if (kind === 'quran' && relation === 'said_during') {
    return 'A Quran passage is revealed during an event, not said during it';
  }
  if (kind === 'hadith' && relation === 'revealed_during') {
    return 'A hadith is said during an event, not revealed during it';
  }
  return null;
}
