import { z } from 'zod';

import { checkResponseSchema } from './author-api';
import { workspaceTargetSchema } from './author-overview';
import { idSchema, nonBlankSchema } from './primitives';

/**
 * `POST /author/imports` (plan 7.8, M30): the request that carries a file, and the report that
 * answers it. The file is read as text in the browser and sent as JSON; the server parses it
 * (`src/server/author/import`). Every object is strict.
 */

/** The most a file may hold: its text, and its records in all (a CSV row or a JSON item). */
export const IMPORT_LIMITS = { maxTextLength: 2_000_000, maxRecords: 5000 } as const;

export const importFormatSchema = z.enum(['json', 'csv']);
export type ImportFormat = z.infer<typeof importFormatSchema>;

export const importRequestSchema = z.strictObject({
  fileName: nonBlankSchema.max(200),
  format: importFormatSchema,
  text: z.string().max(IMPORT_LIMITS.maxTextLength),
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

/** One thing wrong in the file. `row` is the CSV row (the header is row 1) or the item's place in its list. */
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

/**
 * How an import ended. `imported`: the records were saved, as drafts when new. `unchanged`:
 * every record already says what the file says, so nothing was written. `rejected`: a row has an
 * error, so nothing was written; `errors` lists every one.
 */
export const importResponseSchema = z.strictObject({
  fileName: z.string(),
  status: z.enum(['imported', 'unchanged', 'rejected']),
  added: countsSchema,
  updated: countsSchema,
  unchanged: countsSchema,
  errors: z.array(importRowErrorSchema),
  /** Things the import read in a way the author should know of, none of which stopped it. */
  warnings: z.array(importRowErrorSchema),
  flagged: z.array(importFlagSchema),
  /** The edit that was saved, and the workspace check after it; `null` unless `imported`. */
  editId: idSchema.nullable(),
  check: checkResponseSchema.nullable(),
});
export type ImportResponse = z.infer<typeof importResponseSchema>;
