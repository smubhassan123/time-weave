import { z } from 'zod';

import { assetSummarySchema } from './assets';
import { sourceKindSchema, sourceVersionSchema } from './content';
import { idSchema } from './primitives';

/**
 * What the author's Sources pages (M50) read from the workspace: the list, and one source with
 * the PDFs it can point at. `src/server/author` builds them, and the pages hand them to the
 * client components, so the two sides share one shape.
 */

/** One source that is not archived, as the list shows it. */
export const sourceListItemSchema = z.strictObject({
  id: idSchema,
  kind: sourceKindSchema,
  title: z.string(),
  author: z.string().nullable(),
});
export type SourceListItem = z.infer<typeof sourceListItemSchema>;

export const sourceListSchema = z.array(sourceListItemSchema);
export type SourceList = z.infer<typeof sourceListSchema>;

export const sourceEditorDataSchema = z.strictObject({
  id: idSchema,
  version: sourceVersionSchema,
  revision: z.int().min(1),
});
export type SourceEditorData = z.infer<typeof sourceEditorDataSchema>;

/**
 * The source editor's page: the source (`null` for a new one) and the uploaded PDFs a source can
 * point at (FU-154), which are the verified files of the workspace that are PDFs.
 */
export const sourceEditorPageSchema = z.strictObject({
  data: sourceEditorDataSchema.nullable(),
  files: z.array(assetSummarySchema),
});
export type SourceEditorPage = z.infer<typeof sourceEditorPageSchema>;
