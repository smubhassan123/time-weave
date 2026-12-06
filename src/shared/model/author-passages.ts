import { z } from 'zod';

import { collectionKeySchema, passageReferenceSchema } from './passage-reference';
import { passageEraKeySchema, passageLinkSchema } from './passages';
import { idSchema, nonBlankSchema, readinessSchema } from './primitives';

/**
 * What the author's Passages pages (M54) read from the workspace: the passages and the hadith
 * collections (the list, the "is this already here?" check, the event editor's picker).
 * `src/server/author` builds them, and the pages hand them to the client components, so the two
 * sides share one shape. One passage with what its editor needs is in `author-passage-editor.ts`.
 */

/** A row of `hadith_collections`, as the author sees it. The Arabic name is optional. */
export const hadithCollectionSchema = z.strictObject({
  key: collectionKeySchema,
  nameEn: nonBlankSchema,
  nameAr: nonBlankSchema.nullable(),
});

/**
 * `POST /author/hadith-collections` (FU-189): a collection is added by its key (lowercase words
 * joined by hyphens, never changed) and the English name a reference reads with ("Bukhari 3041").
 */
export const newHadithCollectionSchema = z.strictObject({
  key: collectionKeySchema,
  nameEn: nonBlankSchema,
});
export type NewHadithCollection = z.infer<typeof newHadithCollectionSchema>;

/**
 * A passage that is not archived, as the list and the pickers hold it: the reference, the texts a
 * quotation fills in from, and the events it links now (the links of its current revision).
 */
export const passageOptionSchema = z.strictObject({
  id: idSchema,
  reference: passageReferenceSchema,
  arabic: nonBlankSchema,
  translation: nonBlankSchema,
  eraKey: passageEraKeySchema.nullable(),
  readiness: readinessSchema,
  links: z.array(passageLinkSchema),
});
export type PassageOption = z.infer<typeof passageOptionSchema>;

/** Every passage that is not archived, in reference order, and the collections a hadith can name. */
export const passageCatalogSchema = z.strictObject({
  passages: z.array(passageOptionSchema),
  collections: z.array(hadithCollectionSchema),
});
export type PassageCatalog = z.infer<typeof passageCatalogSchema>;
