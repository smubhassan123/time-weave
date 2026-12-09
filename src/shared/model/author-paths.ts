import { z } from 'zod';

import { releasePinSchema } from './author-discard';
import { entityListItemSchema, similarEntityCandidateSchema } from './author-entities';
import { eventListItemSchema } from './author-events';
import { accountDraftSchema, sourceOptionSchema } from './author-rich-text';
import { numrangeBoundsSchema } from './bounds';
import {
  featuredComparisonVersionSchema,
  readingPathItemSchema,
  readingPathVersionSchema,
} from './content';
import { idSchema, readinessSchema } from './primitives';

/**
 * What the author's reading-path and featured-comparison pages (M31) read from the workspace:
 * the list, each editor's data and pickers, and the timing the path editor words its steps with.
 * `src/server/author` builds them, and the pages hand them to the client components, so the two
 * sides share one shape.
 */

/** One reading path that is not archived, as the list shows it. */
export const pathListItemSchema = z.strictObject({
  id: idSchema,
  title: z.string(),
  readiness: readinessSchema,
  steps: z.int().min(0),
});
export type PathListItem = z.infer<typeof pathListItemSchema>;

/** One featured comparison that is not archived, as the list shows it. */
export const comparisonListItemSchema = z.strictObject({
  id: idSchema,
  title: z.string(),
  readiness: readinessSchema,
  lives: z.int().min(1),
});
export type ComparisonListItem = z.infer<typeof comparisonListItemSchema>;

export const pathListSchema = z.strictObject({
  paths: z.array(pathListItemSchema),
  comparisons: z.array(comparisonListItemSchema),
});
export type PathList = z.infer<typeof pathListSchema>;

/**
 * A step with the note as the editor last kept it, when that is newer than the version (the
 * working copy of the step, started from the path's revision).
 */
export const pathStepSchema = z.strictObject({
  item: readingPathItemSchema,
  noteDraft: accountDraftSchema.nullable(),
});
export type PathStep = z.infer<typeof pathStepSchema>;

/**
 * What an entity does in an event, as the "Step N as readers will see it" aside words it: the
 * role, the headline, and the plain text of the account.
 */
export const pathPartSchema = z.strictObject({
  eventId: idSchema,
  entityId: idSchema,
  roleLabel: z.string(),
  headline: z.string().nullable(),
  text: z.string().nullable(),
});
export type PathPart = z.infer<typeof pathPartSchema>;

/** What the pickers of the path editor offer, for a new path and a saved one alike. */
export const pathEditorOptionsSchema = z.strictObject({
  /** Every entity that is not archived: the perspectives, and what a note can mention. */
  entities: z.array(similarEntityCandidateSchema),
  /** Every event that is not archived, lifespan events included (a step can be a birth or a death). */
  events: z.array(eventListItemSchema),
  sources: z.array(sourceOptionSchema),
  /** The lifespan event of each entity, which a step can point at the birth or the death of. */
  lifespans: z.array(z.strictObject({ entityId: idSchema, eventId: idSchema })),
  /** Every active participation, to show a step's event as one participant's part of it. */
  parts: z.array(pathPartSchema),
});
export type PathEditorOptions = z.infer<typeof pathEditorOptionsSchema>;

export const pathEditorDataSchema = z.strictObject({
  id: idSchema,
  slug: z.string(),
  readiness: readinessSchema,
  /** The live release's hold on the path, or `null` when it is not in it. */
  pin: releasePinSchema.nullable(),
  version: readingPathVersionSchema,
  revision: z.int().min(1),
  /** In reading order. */
  steps: z.array(pathStepSchema),
});
export type PathEditorData = z.infer<typeof pathEditorDataSchema>;

/** The path editor's page: the path (`null` for a new one) and what its pickers offer. */
export const pathEditorPageSchema = z.strictObject({
  data: pathEditorDataSchema.nullable(),
  options: pathEditorOptionsSchema,
});
export type PathEditorPage = z.infer<typeof pathEditorPageSchema>;

export const comparisonEditorDataSchema = z.strictObject({
  id: idSchema,
  slug: z.string(),
  readiness: readinessSchema,
  /** The live release's hold on the comparison, or `null` when it is not in it. */
  pin: releasePinSchema.nullable(),
  version: featuredComparisonVersionSchema,
  revision: z.int().min(1),
});
export type ComparisonEditorData = z.infer<typeof comparisonEditorDataSchema>;

/** The comparison editor's page: the comparison (`null` for a new one) and the lives it can pick. */
export const comparisonEditorPageSchema = z.strictObject({
  data: comparisonEditorDataSchema.nullable(),
  entities: z.array(entityListItemSchema),
});
export type ComparisonEditorPage = z.infer<typeof comparisonEditorPageSchema>;

/**
 * `GET /author/path-timing`: what the rules solve each event of the next release to, as the
 * windows a step is placed with. An event that is not part of the next release (a draft) is
 * absent, and nothing is said of it. `unavailable` when the check found problems or a
 * contradiction, so nothing is solved yet.
 */
export const pathTimingResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('available'),
    events: z.array(
      z.strictObject({
        eventId: idSchema,
        start: numrangeBoundsSchema,
        end: numrangeBoundsSchema,
      }),
    ),
  }),
  z.strictObject({
    status: z.literal('unavailable'),
    reason: z.enum(['validation', 'contradiction']),
  }),
]);
export type PathTimingResponse = z.infer<typeof pathTimingResponseSchema>;
