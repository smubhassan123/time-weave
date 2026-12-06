import { z } from 'zod';

import { assetSummarySchema } from './assets';
import { storyDraftSchema } from './author-rich-text';
import { citationSchema, entityNamesSchema, entityVersionSchema } from './content';
import { entityTypeSchema, identifierSchema, idSchema, readinessSchema } from './primitives';
import { timingRuleSchema } from './rules';

/**
 * What the author's entity pages (M24) read from the workspace: the list, and one entity with
 * what its editor needs. `src/server/author` builds them, and the pages hand them to the client
 * components, so the two sides share one shape.
 */

/** One row of the entity list. */
export const entityListItemSchema = z.strictObject({
  id: idSchema,
  entityType: entityTypeSchema,
  readiness: readinessSchema,
  displayName: z.string(),
});
export type EntityListItem = z.infer<typeof entityListItemSchema>;

/** An active timing rule with the citations of its current revision. */
export const authoredRuleSchema = z.strictObject({
  ruleId: idSchema,
  rule: timingRuleSchema,
  citations: z.array(citationSchema),
});
export type AuthoredRule = z.infer<typeof authoredRuleSchema>;

/**
 * Another entity, as a duplicate warning (plan 7.1) and the mention picker (plan 7.9) read it:
 * every name form, the one-line summary that tells it from a namesake, its honorific key, and
 * its imagery policy (the editor warns when an image of a person does not fit it).
 */
export const similarEntityCandidateSchema = entityListItemSchema.extend({
  aliases: z.array(z.string()),
  names: entityNamesSchema,
  summary: z.string().nullable(),
  honorificKey: identifierSchema.nullable(),
  imageryPolicy: identifierSchema,
});
export type SimilarEntityCandidate = z.infer<typeof similarEntityCandidateSchema>;

export const entityEditorDataSchema = z.strictObject({
  id: idSchema,
  entityType: entityTypeSchema,
  readiness: readinessSchema,
  lifespanEventId: idSchema,
  /** The current version, as the editor starts from it. */
  version: entityVersionSchema,
  revision: z.int().min(1),
  /** The story as the editor last kept it, when that is newer than the version. */
  bodyDraft: storyDraftSchema.nullable(),
  /** The citations of the current version, as the editor starts from them. */
  citations: z.array(citationSchema),
  /** Every active rule that has the lifespan event as its first event. */
  rules: z.array(authoredRuleSchema),
  /** The other entities that are not archived. */
  others: z.array(similarEntityCandidateSchema),
  /** The files the story points at: what the editor shows of each. */
  assetFiles: z.array(assetSummarySchema),
});
export type EntityEditorData = z.infer<typeof entityEditorDataSchema>;
