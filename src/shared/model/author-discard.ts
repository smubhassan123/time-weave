import { z } from 'zod';

import { readinessTypeSchema } from './edits';
import { idSchema } from './primitives';

/**
 * Discarding changes (M83): what an editor knows of the live release's hold on its item, and
 * what discarding would do, worked out from the pinned revisions and the current ones.
 */

/**
 * The live release's hold on an item, read with the item: the number of the release readers see,
 * and whether the item, or a part it owns (an event's participations and rules, a person's
 * lifespan and its rules), differs from what that release holds. An item the release does not
 * pin has none.
 */
export const releasePinSchema = z.strictObject({
  release: z.int().min(1),
  changed: z.boolean(),
});
export type ReleasePin = z.infer<typeof releasePinSchema>;

/** `GET /author/discard-preview?type=&id=`. */
export const discardQuerySchema = z.strictObject({ type: readinessTypeSchema, id: idSchema });
export type DiscardQuery = z.infer<typeof discardQuerySchema>;

/**
 * What "Discard changes" would do, in the author's words: the fields of the item that differ
 * from the release, the parts it puts back, the parts it removes, and whether it also puts a
 * draft back on the site. It is the plan of the edit, so it lists what the save then changes.
 */
export const discardPreviewSchema = z.strictObject({
  release: z.int().min(1),
  fields: z.array(z.string()),
  restored: z.array(z.string()),
  removed: z.array(z.string()),
  backOnSite: z.boolean(),
});
export type DiscardPreview = z.infer<typeof discardPreviewSchema>;
