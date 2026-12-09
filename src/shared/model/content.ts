import { z } from 'zod';

import { numrangeBoundsSchema } from './bounds';
import {
  comparisonModeSchema,
  displayCalendarSchema,
  endpointSchema,
  idSchema,
  identifierSchema,
  nonBlankSchema,
  roleKeySchema,
} from './primitives';
import { accountFieldSchema, pathNoteFieldSchema, storyFieldSchema } from './rich-text';

/**
 * The authored records (plan 6.4, ADR 0002): one schema for the content of each version row.
 * A version shape holds what the author writes and the ids it points at. It leaves out its own
 * identity, revision, and timestamps (the repositories assign them) and the derived search
 * copies of rich text (M26). A rich-text field is `null` or a document with its schema version.
 * A column that can be null is `nullable`, as the database returns it.
 */

export const eventKindSchema = z.enum(['momentary', 'duration']);
export type EventKind = z.infer<typeof eventKindSchema>;

export const displayClassSchema = z.enum([
  'event',
  'period',
  'phase',
  'tenure',
  'residence',
  'lifespan',
]);
export type DisplayClass = z.infer<typeof displayClassSchema>;

/** Which implied rule a role carries (plan 2.4). */
export const roleTimingPropertySchema = z.enum([
  'exists_during',
  'ends_in_event',
  'begins_in_event',
  'after_end',
  'none',
]);
export type RoleTimingProperty = z.infer<typeof roleTimingPropertySchema>;

export const sourceKindSchema = z.enum(['book', 'article', 'video', 'web', 'other']);
export type SourceKind = z.infer<typeof sourceKindSchema>;

/**
 * The name payload. Its detailed shape is the conventions' name schema (M12), which the model
 * does not import, so only the `version` key is checked here.
 */
export const entityNamesSchema = z.looseObject({ version: z.int().min(1) });

export const entityVersionSchema = z.strictObject({
  entityId: idSchema,
  displayName: nonBlankSchema,
  names: entityNamesSchema,
  aliases: z.array(nonBlankSchema),
  summary: z.string().nullable(),
  about: storyFieldSchema.nullable(),
  isOngoing: z.boolean(),
  honorificKey: identifierSchema.nullable(),
  avatarKey: identifierSchema.nullable(),
  imageryPolicy: identifierSchema,
});
export type EntityVersion = z.infer<typeof entityVersionSchema>;

export const eventVersionSchema = z
  .strictObject({
    eventId: idSchema,
    title: nonBlankSchema,
    titleAr: z.string().nullable(),
    summary: z.string().nullable(),
    body: storyFieldSchema.nullable(),
    kind: eventKindSchema,
    displayClass: displayClassSchema,
    placeId: idSchema.nullable(),
    look: identifierSchema,
  })
  .refine((event) => event.kind === 'duration' || event.displayClass === 'event', {
    error: 'A momentary event has display class "event"',
    path: ['displayClass'],
  });
export type EventVersion = z.infer<typeof eventVersionSchema>;

/** At most 200 characters (the database counts characters, not UTF-16 units). */
const headlineSchema = z.string().refine((text) => Array.from(text).length <= 200, {
  error: 'A headline is at most 200 characters',
});

export const participationVersionSchema = z.strictObject({
  entityId: idSchema,
  eventId: idSchema,
  roleKey: roleKeySchema,
  roleLabel: z.string().nullable(),
  headline: headlineSchema.nullable(),
  narrative: accountFieldSchema.nullable(),
  editorialOrder: z.int(),
  impliedRulesEnabled: z.boolean(),
});
export type ParticipationVersion = z.infer<typeof participationVersionSchema>;

export const roleSchema = z.strictObject({
  key: roleKeySchema,
  label: nonBlankSchema,
  labelAr: z.string().nullable(),
  timingProperty: roleTimingPropertySchema,
  isBuiltin: z.boolean(),
});
export type Role = z.infer<typeof roleSchema>;

/**
 * How a role is worded for one participation: its own label when it has a non-blank one, else
 * the role's label, else the role's key (for a role that is not known).
 */
export function roleWording(
  own: string | null | undefined,
  role: { readonly label: string } | undefined,
  key: string,
): string {
  const label = own?.trim() ?? '';
  return label === '' ? (role?.label ?? key) : label;
}

/** The longest locator of a citation: a page, a chapter, a hadith number. */
export const MAX_LOCATOR_LENGTH = 200;

/** Where in a source one citation points ("p. 12", "ch. 3"): trimmed, never blank. */
export const locatorSchema = z.string().trim().min(1).max(MAX_LOCATOR_LENGTH);

/**
 * One citation of a source by a record (`source_links`): the source and, optionally, where in it.
 * A record cites a source once; the same book at another page is another record's citation.
 */
export const citationSchema = z.strictObject({
  sourceId: idSchema,
  locator: locatorSchema.optional(),
});
export type Citation = z.infer<typeof citationSchema>;

/** The citations of one record, each source once. */
export const citationsSchema = z
  .array(citationSchema)
  .refine(
    (citations) =>
      new Set(citations.map((citation) => citation.sourceId)).size === citations.length,
    { error: 'A source is cited once' },
  );

export const sourceVersionSchema = z.strictObject({
  kind: sourceKindSchema,
  title: nonBlankSchema,
  author: z.string().nullable(),
  locator: z.string().nullable(),
  /** An uploaded PDF the source is, or is held in (FU-154); a verified asset. */
  assetId: idSchema.nullable(),
  url: z
    .string()
    .regex(/^https?:\/\//)
    .nullable(),
  note: z.string().nullable(),
});
export type SourceVersion = z.infer<typeof sourceVersionSchema>;

/** Approximate coordinates are for display only, so they are plain numbers. Both or neither. */
export const placeVersionSchema = z
  .strictObject({
    name: nonBlankSchema,
    originalScriptName: z.string().nullable(),
    approxLat: z.number().min(-90).max(90).nullable(),
    approxLon: z.number().min(-180).max(180).nullable(),
  })
  .refine((place) => (place.approxLat === null) === (place.approxLon === null), {
    error: 'Give both approximate coordinates or neither',
    path: ['approxLon'],
  });
export type PlaceVersion = z.infer<typeof placeVersionSchema>;

export const readingPathVersionSchema = z.strictObject({
  title: nonBlankSchema,
  summary: z.string().nullable(),
  perspectiveEntityId: idSchema.nullable(),
});
export type ReadingPathVersion = z.infer<typeof readingPathVersionSchema>;

/**
 * One step of a reading path. Items have no identity row, so `itemId` (stable across revisions
 * and reordering) is part of the shape. A null `endpoint` is the whole event. An item's
 * perspective overrides the path's.
 */
export const readingPathItemSchema = z.strictObject({
  itemId: idSchema,
  position: z.int().min(0),
  eventId: idSchema,
  endpoint: endpointSchema.nullable(),
  narrative: pathNoteFieldSchema.nullable(),
  perspectiveEntityId: idSchema.nullable(),
});
export type ReadingPathItem = z.infer<typeof readingPathItemSchema>;

/**
 * A featured comparison (ADR 0002): the lives in lane order, how they are drawn, the window the
 * weave opens on (`null`: the app chooses), and the calendars it asks readers for, the first
 * leading. `viewWindow` is a bound object of ADR 0003.
 */
export const featuredComparisonVersionSchema = z.strictObject({
  title: nonBlankSchema,
  summary: z.string().nullable(),
  entityIds: z
    .array(idSchema)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'A life is compared once' }),
  mode: comparisonModeSchema,
  viewWindow: numrangeBoundsSchema.nullable(),
  displayCalendars: z
    .array(displayCalendarSchema)
    .min(1)
    .refine((calendars) => new Set(calendars).size === calendars.length, {
      error: 'A calendar is listed once',
    }),
});
export type FeaturedComparisonVersion = z.infer<typeof featuredComparisonVersionSchema>;

/**
 * Whose eyes a step is read through: the step's own perspective when it has one, else the
 * path's, else no one in particular (`null`).
 */
export function stepPerspective(
  path: Pick<ReadingPathVersion, 'perspectiveEntityId'>,
  item: Pick<ReadingPathItem, 'perspectiveEntityId'>,
): string | null {
  return item.perspectiveEntityId ?? path.perspectiveEntityId;
}
