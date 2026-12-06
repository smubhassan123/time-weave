import 'server-only';

import { z } from 'zod';

import {
  comparisonModeSchema,
  displayCalendarSchema,
  endpointSchema,
  entityTypeSchema,
  eventKindSchema,
  idSchema,
  identifierSchema,
  locatorSchema,
  nonBlankSchema,
  passageEraKeySchema,
  passageRelationSchema,
  displayClassSchema,
  slugSchema,
  sourceCalendarSchema,
  sourceKindSchema,
} from '@/shared/model';
import type { ImportSection } from '@/shared/model';

/**
 * The records of an import file (plan 7.8, `docs/import-format.md`). A JSON file holds them in
 * lists named after `ImportSection`; a CSV file holds one section, one record a row, and
 * `csv.ts` turns each row into the same object. Both go through these schemas, so a file is
 * read one way.
 *
 * Every record is partial: a field the file leaves out keeps the current value of a record that
 * exists and takes the default of a new one. A field the file gives as null (an empty CSV cell)
 * clears it. Rich-text fields are Markdown here (`markdown.ts`). Every object is strict, so a
 * misspelled column is an error, never silently ignored.
 */

const sourceIds = z.array(idSchema);

export const sourceRecordSchema = z.strictObject({
  sourceId: idSchema,
  kind: sourceKindSchema.optional(),
  title: nonBlankSchema.optional(),
  author: z.string().nullish(),
  locator: z.string().nullish(),
  url: z.string().nullish(),
  note: z.string().nullish(),
});

/** The parts of an entity's name (`names` of the entity version), one text each. */
const nameParts = z.record(z.string(), z.string());

export const entityRecordSchema = z
  .strictObject({
    entityId: idSchema.optional(),
    slug: slugSchema.optional(),
    entityType: entityTypeSchema,
    names: nameParts.optional(),
    aliases: z.array(nonBlankSchema).optional(),
    summary: z.string().nullish(),
    about: z.string().nullish(),
    /** The old name of `about`, read for one version more (M51); `plan.ts` warns and maps it. */
    body: z.string().nullish(),
    isOngoing: z.boolean().optional(),
    honorificKey: identifierSchema.nullish(),
    imageryPolicy: identifierSchema.optional(),
    sourceIds: sourceIds.optional(),
  })
  .refine((record) => record.entityId !== undefined || record.slug !== undefined, {
    error: 'An entity needs an entityId or a slug, to be matched on',
    path: ['slug'],
  });

/** A source of an event named by its title, and where in it (M58): matched to a source of the workspace, or made. */
export const sourceCiteRecordSchema = z.strictObject({
  title: nonBlankSchema,
  locator: locatorSchema.optional(),
});
export type SourceCiteRecord = z.infer<typeof sourceCiteRecordSchema>;

export const eventRecordSchema = z
  .strictObject({
    eventId: idSchema.optional(),
    slug: slugSchema.optional(),
    title: nonBlankSchema.optional(),
    titleAr: z.string().nullish(),
    summary: z.string().nullish(),
    body: z.string().nullish(),
    kind: eventKindSchema.optional(),
    displayClass: displayClassSchema.optional(),
    look: identifierSchema.optional(),
    /** A place of the workspace, by id or by name; `null` clears it. */
    place: nonBlankSchema.nullish(),
    sourceIds: sourceIds.optional(),
    /** Sources by title; with `sourceIds` they are the event's sources. */
    sources: z.array(sourceCiteRecordSchema).optional(),
  })
  .refine((record) => record.eventId !== undefined || record.slug !== undefined, {
    error: 'An event needs an eventId or a slug, to be matched on',
    path: ['slug'],
  });

/** An event (an id or a slug) a passage is tied to, how, and optionally why. */
export const passageLinkRecordSchema = z.strictObject({
  event: nonBlankSchema,
  relation: passageRelationSchema,
  note: z.string().optional(),
});
export type PassageLinkRecord = z.infer<typeof passageLinkRecordSchema>;

/**
 * A passage is matched on `passageId`, else its `reference` as text ("33:9-10", "Bukhari 3041").
 * `links` replaces all the links of an existing passage; `era` is the placement of a passage with
 * none (`null` clears it). `note` is Markdown with the account's tools.
 */
export const passageRecordSchema = z
  .strictObject({
    passageId: idSchema.optional(),
    reference: nonBlankSchema.optional(),
    arabic: nonBlankSchema.optional(),
    transliteration: z.string().nullish(),
    translation: nonBlankSchema.optional(),
    sourceId: idSchema.nullish(),
    note: z.string().nullish(),
    links: z.array(passageLinkRecordSchema).optional(),
    /** Links to add to the ones the passage has; one to an event and relation it has again replaces that link. Not with `links`. */
    addLinks: z.array(passageLinkRecordSchema).optional(),
    era: passageEraKeySchema.nullish(),
  })
  .refine((record) => record.passageId !== undefined || record.reference !== undefined, {
    error: 'A passage needs a passageId or a reference, to be matched on',
    path: ['reference'],
  });

/**
 * `entity` is an id or a slug, or else a name (as `[[Name]]` is matched), of an entity in the
 * file or in the workspace; `event` is an id or a slug. `roleKey` is a role's key or its label.
 */
export const participationRecordSchema = z.strictObject({
  entity: nonBlankSchema,
  event: nonBlankSchema,
  roleKey: nonBlankSchema,
  roleLabel: z.string().nullish(),
  headline: z.string().nullish(),
  narrative: z.string().nullish(),
  editorialOrder: z.int().optional(),
  impliedRulesEnabled: z.boolean().optional(),
  sourceIds: sourceIds.optional(),
});

/** `rule` is a product rule (`productRuleSchema`) with slugs allowed for events and a plain date. */
export const ruleRecordSchema = z.strictObject({
  ruleId: idSchema,
  rule: z.record(z.string(), z.unknown()),
  sourceIds: sourceIds.optional(),
});

const importYear = {
  year: z.int(),
  month: z.int().optional(),
  day: z.int().optional(),
  era: z.enum(['ce', 'bce']).optional(),
};

/**
 * A date as a spreadsheet holds it: a calendar and the parts known (a year, a month, a day), or
 * the same with `to` for "between these dates". It is read as the date form of the editor is.
 */
export const importDateSchema = z.strictObject({
  calendar: sourceCalendarSchema,
  ...importYear,
  to: z.strictObject(importYear).optional(),
  approximate: z.boolean().optional(),
  toleranceYears: z.int().optional(),
  intercalationUncertain: z.boolean().optional(),
  intercalationDays: z.int().optional(),
  note: z.string().optional(),
});
export type ImportDate = z.infer<typeof importDateSchema>;

/**
 * One step of a reading path. `event` is an id or a slug; a null `endpoint` is the whole event,
 * and `start` or `end` is the birth or the end of a lifespan event. `note` is Markdown with the
 * path note's tools, and `perspective` (an entity id or slug) overrides the path's.
 */
export const pathStepRecordSchema = z.strictObject({
  itemId: idSchema.optional(),
  event: nonBlankSchema,
  endpoint: endpointSchema.nullish(),
  note: z.string().nullish(),
  perspective: nonBlankSchema.nullish(),
});
export type PathStepRecord = z.infer<typeof pathStepRecordSchema>;

/** `steps` replaces all the steps of an existing path, in the order given. */
export const pathRecordSchema = z
  .strictObject({
    pathId: idSchema.optional(),
    slug: slugSchema.optional(),
    title: nonBlankSchema.optional(),
    summary: z.string().nullish(),
    perspective: nonBlankSchema.nullish(),
    steps: z.array(pathStepRecordSchema).optional(),
  })
  .refine((record) => record.pathId !== undefined || record.slug !== undefined, {
    error: 'A reading path needs a pathId or a slug, to be matched on',
    path: ['slug'],
  });

/**
 * `entities` are the ids or slugs of the lives, in lane order. `window` is a date written like
 * a rule's (`importDateSchema`), a window between two dates for the weave to open on, or null.
 */
export const comparisonRecordSchema = z
  .strictObject({
    comparisonId: idSchema.optional(),
    slug: slugSchema.optional(),
    title: nonBlankSchema.optional(),
    summary: z.string().nullish(),
    entities: z.array(nonBlankSchema).optional(),
    mode: comparisonModeSchema.optional(),
    window: importDateSchema.nullish(),
    displayCalendars: z.array(displayCalendarSchema).optional(),
  })
  .refine((record) => record.comparisonId !== undefined || record.slug !== undefined, {
    error: 'A featured comparison needs a comparisonId or a slug, to be matched on',
    path: ['slug'],
  });

export const importFileSchema = z.strictObject({
  sources: z.array(z.unknown()).optional(),
  entities: z.array(z.unknown()).optional(),
  events: z.array(z.unknown()).optional(),
  passages: z.array(z.unknown()).optional(),
  participations: z.array(z.unknown()).optional(),
  rules: z.array(z.unknown()).optional(),
  paths: z.array(z.unknown()).optional(),
  comparisons: z.array(z.unknown()).optional(),
});

export const recordSchemas = {
  sources: sourceRecordSchema,
  entities: entityRecordSchema,
  events: eventRecordSchema,
  passages: passageRecordSchema,
  participations: participationRecordSchema,
  rules: ruleRecordSchema,
  paths: pathRecordSchema,
  comparisons: comparisonRecordSchema,
} as const satisfies Record<ImportSection, z.ZodType>;

export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type EntityRecord = z.infer<typeof entityRecordSchema>;
export type EventRecord = z.infer<typeof eventRecordSchema>;
export type PassageRecord = z.infer<typeof passageRecordSchema>;
export type ParticipationRecord = z.infer<typeof participationRecordSchema>;
export type RuleRecord = z.infer<typeof ruleRecordSchema>;
export type PathRecord = z.infer<typeof pathRecordSchema>;
export type ComparisonRecord = z.infer<typeof comparisonRecordSchema>;
