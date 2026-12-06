import { z } from 'zod';

import { checkResponseSchema } from './author-api';
import { workspaceTargetSchema } from './author-overview';
import { operationSchema } from './edits';
import { idSchema, nonBlankSchema, roleKeySchema, slugSchema } from './primitives';

/**
 * `POST /author/imports` (plan 7.8, M30): the request that carries a file, and the report that
 * answers it. The file is read as text in the browser and sent as JSON; the server parses it
 * (`src/server/author/import`). Every object is strict.
 */

/** The most a file may hold: its text, and its records in all (a CSV row or a JSON item). */
export const IMPORT_LIMITS = { maxTextLength: 2_000_000, maxRecords: 5000 } as const;

export const importFormatSchema = z.enum(['json', 'csv', 'markdown']);
export type ImportFormat = z.infer<typeof importFormatSchema>;

/**
 * `preview` reads the file and works out what it would change, and writes nothing (M58): the
 * answer is `previewed`, `unchanged`, or `rejected`.
 */
export const importRequestSchema = z.strictObject({
  fileName: nonBlankSchema.max(200),
  format: importFormatSchema,
  text: z.string().max(IMPORT_LIMITS.maxTextLength),
  preview: z.boolean().optional(),
});
export type ImportRequest = z.infer<typeof importRequestSchema>;

/** The lists of a JSON file, which are also the kinds of record a CSV file holds. */
export const importSectionSchema = z.enum([
  'sources',
  'entities',
  'events',
  'passages',
  'participations',
  'rules',
  'paths',
  'comparisons',
]);
export type ImportSection = z.infer<typeof importSectionSchema>;

/** What the summary counts: an entity by its type, and every other record by its kind. */
export const importKindSchema = z.enum([
  'person',
  'polity',
  'group',
  'event',
  'passage',
  'participation',
  'rule',
  'source',
  'path',
  'comparison',
]);
export type ImportKind = z.infer<typeof importKindSchema>;

const countsSchema = z.strictObject({
  person: z.int().min(0),
  polity: z.int().min(0),
  group: z.int().min(0),
  event: z.int().min(0),
  passage: z.int().min(0),
  participation: z.int().min(0),
  rule: z.int().min(0),
  source: z.int().min(0),
  path: z.int().min(0),
  comparison: z.int().min(0),
});
export type ImportCounts = z.infer<typeof countsSchema>;

/**
 * One thing wrong in the file. `row` is the CSV row (the header is row 1), the item's place in
 * its list, or, in a markdown file, the line of the `---` that opens the event.
 */
export const importRowErrorSchema = z.strictObject({
  section: importSectionSchema.nullable(),
  row: z.int().min(1).nullable(),
  column: z.string().nullable(),
  message: z.string(),
});
export type ImportRowError = z.infer<typeof importRowErrorSchema>;

/** A record that was imported but has text the author must look at (an unresolved `[[Name]]`). */
export const importFlagSchema = z.strictObject({
  section: importSectionSchema,
  row: z.int().min(1),
  /** The record, as the author's lists name it. */
  title: z.string(),
  /** The column or field the name was written in. */
  column: z.string(),
  /** The name between the brackets. */
  name: z.string(),
  reason: z.enum(['ambiguous', 'unknown']),
  /** Where the record is edited. */
  target: workspaceTargetSchema.nullable(),
});
export type ImportFlag = z.infer<typeof importFlagSchema>;

/** An event of the file, and what the import does with it: makes it, changes it, or finds it as it is. */
export const importedEventSchema = z.strictObject({
  /** The row, or the line of a markdown file where the event begins. */
  row: z.int().min(1),
  title: z.string(),
  slug: slugSchema,
  eventId: idSchema,
  outcome: z.enum(['added', 'updated', 'unchanged']),
});
export type ImportedEvent = z.infer<typeof importedEventSchema>;

/** A person of a markdown event the workspace could not match, with the role as the file wrote it. */
export const importUnmatchedPersonSchema = z.strictObject({
  name: z.string(),
  role: z.string(),
  /** The person, when the name matched one. */
  entityId: idSchema.nullable(),
  /** The role, when the words matched one. */
  roleKey: roleKeySchema.nullable(),
  reason: z.enum(['unknown', 'ambiguous']),
});
export type ImportUnmatchedPerson = z.infer<typeof importUnmatchedPersonSchema>;

/**
 * The one new event of a markdown file, ready to fill the new event form (M58): the operations
 * that would save it (its version, participations, dates, passages, and new sources), and what
 * the file named that the workspace could not match. Nothing here is saved.
 */
export const importDraftSchema = z.strictObject({
  eventId: idSchema,
  slug: slugSchema,
  operations: z.array(operationSchema),
  people: z.array(importUnmatchedPersonSchema),
  /** The place the file names, when no place of the workspace has that name. */
  place: z.strictObject({ name: z.string(), reason: z.enum(['unknown', 'ambiguous']) }).nullable(),
});
export type ImportDraft = z.infer<typeof importDraftSchema>;

/**
 * How an import ended. `imported`: the records were saved, as drafts when new. `unchanged`:
 * every record already says what the file says, so nothing was written. `rejected`: a row has an
 * error, so nothing was written; `errors` lists every one. `previewed`: a preview, which writes
 * nothing; the counts say what an import would do.
 */
export const importResponseSchema = z.strictObject({
  fileName: z.string(),
  status: z.enum(['imported', 'unchanged', 'rejected', 'previewed']),
  added: countsSchema,
  updated: countsSchema,
  unchanged: countsSchema,
  errors: z.array(importRowErrorSchema),
  /** Things the import read in a way the author should know of, none of which stopped it. */
  warnings: z.array(importRowErrorSchema),
  flagged: z.array(importFlagSchema),
  /** The events of the file, in order; empty when the file was rejected. */
  events: z.array(importedEventSchema),
  /** For a preview of a markdown file with one new event: that event, to fill the form with. */
  draft: importDraftSchema.nullable(),
  /** The edit that was saved, and the workspace check after it; `null` unless `imported`. */
  editId: idSchema.nullable(),
  check: checkResponseSchema.nullable(),
});
export type ImportResponse = z.infer<typeof importResponseSchema>;
