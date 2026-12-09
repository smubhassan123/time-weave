import { z } from 'zod';

import {
  boundsQuerySchema,
  boundsResponseSchema,
  checkResponseSchema,
  editSavedSchema,
} from './author-api';
import { eventOrderResponseSchema } from './author-event-order';
import type { eventOrderQuerySchema } from './author-event-order';
import { idSchema } from './primitives';

/**
 * `POST /author/edits`'s query and answer. A save runs one plan: an editor that shows an event's
 * dates (`?eventId=&entityId=`) or how its order was worked out (`?order=`) names that event, and
 * the answer carries what it asks from the same plan as the check, so the editor does not ask
 * again after the save (M74).
 */

/**
 * What a save is asked to answer besides the check: the bounds of an event (and the age of an
 * entity at it), or the order of an event, or nothing. Parsed, it holds the query of each.
 */
export const editQuerySchema = z.union([
  boundsQuerySchema.transform((bounds) => ({ bounds })),
  z.strictObject({ order: idSchema }).transform(({ order }) => ({ order: { eventId: order } })),
  z.strictObject({}).transform(() => ({})),
]);
export interface EditQuery {
  readonly bounds?: z.infer<typeof boundsQuerySchema>;
  readonly order?: z.infer<typeof eventOrderQuerySchema>;
}

/**
 * `POST /author/edits`: what the save wrote, and the workspace check after it. When the request
 * named an event (`editQuerySchema`), also what the rules solve that event to (`bounds`) or how
 * they order it (`order`), from the same plan as the check.
 */
export const editResponseSchema = editSavedSchema.extend({
  check: checkResponseSchema,
  bounds: boundsResponseSchema.optional(),
  order: eventOrderResponseSchema.optional(),
});
export type EditResponse = z.infer<typeof editResponseSchema>;
