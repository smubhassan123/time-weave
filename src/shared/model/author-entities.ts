import { z } from 'zod';

import { assetSummarySchema } from './assets';
import { releasePinSchema } from './author-discard';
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
  /** The live release's hold on the entity, or `null` when it is not in it. */
  pin: releasePinSchema.nullable(),
  lifespanEventId: idSchema,
  /** The current version, as the editor starts from it. */
  version: entityVersionSchema,
  revision: z.int().min(1),
  /** The About as the editor last kept it, when that is newer than the version. */
  aboutDraft: storyDraftSchema.nullable(),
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

/**
 * One event an entity takes part in, for the "Their events" section of its editor: the event
 * as its latest version reads, the entity's role in it (one or more, as each part names it), the
 * headlines of those parts, and what the parts are missing. The event may be a draft or archived;
 * an archived event has no editor to open.
 */
export const personEventSchema = z.strictObject({
  eventId: idSchema,
  title: z.string(),
  readiness: readinessSchema,
  archived: z.boolean(),
  /** One label for each of the entity's participations in the event, in the event's order. */
  roles: z.array(z.string().min(1)),
  /** The headlines the parts have, none of them blank. */
  headlines: z.array(z.string().min(1)),
  /** Whether no part of the entity in the event has a headline, a narrative, or a source. */
  missing: z.strictObject({ headline: z.boolean(), narrative: z.boolean(), source: z.boolean() }),
});
export type PersonEvent = z.infer<typeof personEventSchema>;
