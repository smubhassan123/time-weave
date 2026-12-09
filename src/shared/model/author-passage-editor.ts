import { z } from 'zod';

import { releasePinSchema } from './author-discard';
import { similarEntityCandidateSchema } from './author-entities';
import { eventListItemSchema } from './author-events';
import { passageCatalogSchema } from './author-passages';
import { accountDraftSchema, sourceOptionSchema } from './author-rich-text';
import { passageLinkSchema, passageVersionSchema } from './passages';
import { idSchema, readinessSchema } from './primitives';

/** What the passage editor (M54) reads from the workspace; `src/server/author` builds it. */

/** What the passage editor's pickers offer, for a new passage and a saved one alike. */
export const passageEditorOptionsSchema = z.strictObject({
  /** Everyone the note can mention. */
  entities: z.array(similarEntityCandidateSchema),
  /** Every event that is not archived: the note can link them, and the passage's links name them. */
  events: z.array(eventListItemSchema),
  sources: z.array(sourceOptionSchema),
  catalog: passageCatalogSchema,
});
export type PassageEditorOptions = z.infer<typeof passageEditorOptionsSchema>;

export const passageEditorDataSchema = z.strictObject({
  id: idSchema,
  readiness: readinessSchema,
  /** The live release's hold on the passage, or `null` when it is not in it. */
  pin: releasePinSchema.nullable(),
  version: passageVersionSchema,
  revision: z.int().min(1),
  /** The links of the current revision: they are changed from the event editor. */
  links: z.array(passageLinkSchema),
  /** The note as the author last left it, when that is newer than the saved one. */
  noteDraft: accountDraftSchema.nullable(),
});
export type PassageEditorData = z.infer<typeof passageEditorDataSchema>;

/** The passage editor's page: the passage (`null` for a new one) and what its pickers offer. */
export const passageEditorPageSchema = z.strictObject({
  data: passageEditorDataSchema.nullable(),
  options: passageEditorOptionsSchema,
});
export type PassageEditorPage = z.infer<typeof passageEditorPageSchema>;
