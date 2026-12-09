import { z } from 'zod';

import { assetSummarySchema, eventAssetsSchema } from './assets';
import { releasePinSchema } from './author-discard';
import { authoredRuleSchema, similarEntityCandidateSchema } from './author-entities';
import { passageCatalogSchema } from './author-passages';
import { accountDraftSchema, sourceOptionSchema, storyDraftSchema } from './author-rich-text';
import {
  citationSchema,
  displayClassSchema,
  eventKindSchema,
  eventVersionSchema,
  participationVersionSchema,
  roleTimingPropertySchema,
} from './content';
import { entityTypeSchema, idSchema, readinessSchema, roleKeySchema } from './primitives';

/**
 * What the author's event pages (M25) read from the workspace: one row per event, and one event
 * with what its editor needs. `src/server/author` builds them, and the pages hand them to the
 * client components, so the two sides share one shape.
 */

/**
 * One event that is not archived. A lifespan event belongs to its entity and says which one
 * (`lifespanOf`), so a rule can point at "the birth of ʿAlī"; the events list leaves those out.
 * `participantIds` are the entities that take part, for spotting a shared event that is about
 * to be entered twice.
 */
export const eventListItemSchema = z.strictObject({
  id: idSchema,
  title: z.string(),
  titleAr: z.string().nullable(),
  kind: eventKindSchema,
  displayClass: displayClassSchema,
  readiness: readinessSchema,
  lifespanOf: z.strictObject({ entityType: entityTypeSchema, name: z.string() }).nullable(),
  participantIds: z.array(idSchema),
});
export type EventListItem = z.infer<typeof eventListItemSchema>;

/** A role the participant row can pick. An archived role is offered only to those who have it. */
export const roleOptionSchema = z.strictObject({
  key: roleKeySchema,
  label: z.string(),
  timingProperty: roleTimingPropertySchema,
  archived: z.boolean(),
});
export type RoleOption = z.infer<typeof roleOptionSchema>;

export const placeOptionSchema = z.strictObject({ id: idSchema, name: z.string() });
export type PlaceOption = z.infer<typeof placeOptionSchema>;

/** What the pickers of the event editor offer, for a new event and a saved one alike. */
export const eventEditorOptionsSchema = z.strictObject({
  roles: z.array(roleOptionSchema),
  places: z.array(placeOptionSchema),
  /** Every entity that is not archived, with the names the mention picker matches. */
  entities: z.array(similarEntityCandidateSchema),
  /** Every event but the one being edited, lifespan events included. */
  events: z.array(eventListItemSchema),
  /** Every source a citation can point at. */
  sources: z.array(sourceOptionSchema),
  /** Every passage that is not archived and the hadith collections: what the event can link. */
  catalog: passageCatalogSchema,
});
export type EventEditorOptions = z.infer<typeof eventEditorOptionsSchema>;

/**
 * An active participation with the citations of its current revision, the revision the narrative
 * editor's working copy starts from, and the narrative as the editor last kept it, when that is
 * newer than the version.
 */
export const authoredParticipationSchema = z.strictObject({
  participationId: idSchema,
  version: participationVersionSchema,
  revision: z.int().min(1),
  narrativeDraft: accountDraftSchema.nullable(),
  citations: z.array(citationSchema),
});
export type AuthoredParticipation = z.infer<typeof authoredParticipationSchema>;

export const eventEditorDataSchema = z.strictObject({
  id: idSchema,
  readiness: readinessSchema,
  /** The live release's hold on the event, or `null` when it is not in it. */
  pin: releasePinSchema.nullable(),
  /** The current version, as the editor starts from it. */
  version: eventVersionSchema,
  revision: z.int().min(1),
  /** The story as the editor last kept it, when that is newer than the version. */
  bodyDraft: storyDraftSchema.nullable(),
  /** The citations of the current version, as the editor starts from them. */
  citations: z.array(citationSchema),
  participations: z.array(authoredParticipationSchema),
  /** Every active rule that has the event as its first or second event. */
  rules: z.array(authoredRuleSchema),
  /** The files attached to the current revision, in the order of the media list (W6t section 5). */
  assets: eventAssetsSchema,
  /** The files the attachments and the story point at: what the editor shows of each. */
  assetFiles: z.array(assetSummarySchema),
});
export type EventEditorData = z.infer<typeof eventEditorDataSchema>;

/** The event editor's page: the event (`null` for a new one) and what its pickers offer. */
export const eventEditorPageSchema = z.strictObject({
  data: eventEditorDataSchema.nullable(),
  options: eventEditorOptionsSchema,
});
export type EventEditorPage = z.infer<typeof eventEditorPageSchema>;
