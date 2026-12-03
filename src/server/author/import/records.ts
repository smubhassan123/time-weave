import 'server-only';

import { z } from 'zod';

import {
  entityTypeSchema,
  eventKindSchema,
  idSchema,
  identifierSchema,
  nonBlankSchema,
  displayClassSchema,
  slugSchema,
  sourceCalendarSchema,
  sourceKindSchema,
  roleKeySchema,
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
    sourceIds: sourceIds.optional(),
  })
  .refine((record) => record.eventId !== undefined || record.slug !== undefined, {
    error: 'An event needs an eventId or a slug, to be matched on',
    path: ['slug'],
  });

/** `entity` and `event` are an id or a slug, of a record in the file or in the workspace. */
export const participationRecordSchema = z.strictObject({
  entity: nonBlankSchema,
  event: nonBlankSchema,
  roleKey: roleKeySchema,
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
});
export type ImportDate = z.infer<typeof importDateSchema>;

export const importFileSchema = z.strictObject({
  sources: z.array(z.unknown()).optional(),
  entities: z.array(z.unknown()).optional(),
  events: z.array(z.unknown()).optional(),
  participations: z.array(z.unknown()).optional(),
  rules: z.array(z.unknown()).optional(),
});

export const recordSchemas = {
  sources: sourceRecordSchema,
  entities: entityRecordSchema,
  events: eventRecordSchema,
  participations: participationRecordSchema,
  rules: ruleRecordSchema,
} as const satisfies Record<ImportSection, z.ZodType>;

export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type EntityRecord = z.infer<typeof entityRecordSchema>;
export type EventRecord = z.infer<typeof eventRecordSchema>;
export type ParticipationRecord = z.infer<typeof participationRecordSchema>;
export type RuleRecord = z.infer<typeof ruleRecordSchema>;
