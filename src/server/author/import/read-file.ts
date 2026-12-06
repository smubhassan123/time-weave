import 'server-only';

import Papa from 'papaparse';
import type { z } from 'zod';

import { fillTemplate } from '@/shared/helpers';
import { IMPORT_LIMITS, importSectionSchema } from '@/shared/model';
import type { ImportRequest, ImportRowError, ImportSection } from '@/shared/model';
import { strings } from '@/shared/strings';

import { importFileSchema, recordSchemas } from './records';
import type {
  ComparisonRecord,
  EntityRecord,
  EventRecord,
  ParticipationRecord,
  PassageRecord,
  PathRecord,
  RuleRecord,
  SourceRecord,
} from './records';

const text = strings.author.workspace.import.errors;

/** A record of the file with its place in it: the CSV row (the header is row 1), or the item's number in its list. */
export interface Row<T> {
  readonly row: number;
  readonly record: T;
}

export interface ImportRecords {
  readonly sources: readonly Row<SourceRecord>[];
  readonly entities: readonly Row<EntityRecord>[];
  readonly events: readonly Row<EventRecord>[];
  readonly passages: readonly Row<PassageRecord>[];
  readonly participations: readonly Row<ParticipationRecord>[];
  readonly rules: readonly Row<RuleRecord>[];
  readonly paths: readonly Row<PathRecord>[];
  readonly comparisons: readonly Row<ComparisonRecord>[];
}

export interface ReadFile {
  readonly records: ImportRecords;
  readonly errors: readonly ImportRowError[];
}

const NO_RECORDS: ImportRecords = {
  sources: [],
  entities: [],
  events: [],
  passages: [],
  participations: [],
  rules: [],
  paths: [],
  comparisons: [],
};

interface Raw {
  readonly section: ImportSection;
  readonly row: number;
  readonly value: unknown;
}

const fileError = (message: string): ImportRowError => ({
  section: null,
  row: null,
  column: null,
  message,
});

// CSV ------------------------------------------------------------------------------------------

/** The columns that hold a `;`-separated list, a true or false, a whole number, or JSON. */
const LIST_COLUMNS = new Set(['aliases', 'sourceIds']);
const BOOLEAN_COLUMNS = new Set(['isOngoing', 'impliedRulesEnabled']);
const NUMBER_COLUMNS = new Set(['editorialOrder']);
const JSON_COLUMNS = new Set(['rule']);
/** An empty cell clears these; for any other column it is the same as leaving the cell out. */
const CLEARABLE_COLUMNS = new Set([
  'summary',
  'about',
  'body',
  'titleAr',
  'author',
  'locator',
  'url',
  'note',
  'headline',
  'narrative',
  'roleLabel',
  'honorificKey',
  'transliteration',
  'era',
]);
const NAME_PREFIX = 'names.';

/**
 * Which records a CSV file holds, from the column that only that kind has. A passage file is
 * read first: it may have a `sourceId` column of its own, and no other kind has `passageId` or
 * `reference`.
 */
function sectionOfHeader(header: readonly string[]): ImportSection | null {
  const has = (column: string) => header.includes(column);
  if (has('passageId') || has('reference')) {
    return 'passages';
  }
  if (has('ruleId')) {
    return 'rules';
  }
  if (has('sourceId')) {
    return 'sources';
  }
  if (has('roleKey')) {
    return 'participations';
  }
  if (has('entityType')) {
    return 'entities';
  }
  return has('title') ? 'events' : null;
}

type Cell = { readonly value: unknown } | { readonly error: string } | null;

/** The cell of a `links` column: `event-slug:relation` items separated by `;`. */
function readLinks(trimmed: string): Cell {
  const links: { event: string; relation: string }[] = [];
  for (const item of trimmed.split(';').map((part) => part.trim())) {
    if (item === '') {
      continue;
    }
    const at = item.lastIndexOf(':');
    if (at < 1 || at === item.length - 1) {
      return { error: fillTemplate(text.badLink, { item }) };
    }
    links.push({ event: item.slice(0, at).trim(), relation: item.slice(at + 1).trim() });
  }
  return { value: links };
}

function readCell(section: ImportSection, column: string, cell: string): Cell {
  const trimmed = cell.trim();
  if (column === 'links') {
    return readLinks(trimmed);
  }
  if (JSON_COLUMNS.has(column)) {
    if (trimmed === '') {
      return null;
    }
    try {
      return { value: JSON.parse(trimmed) as unknown };
    } catch (error) {
      return {
        error: fillTemplate(text.badJson, {
          message: error instanceof Error ? error.message : String(error),
        }),
      };
    }
  }
  if (LIST_COLUMNS.has(column)) {
    return {
      value: trimmed
        .split(';')
        .map((item) => item.trim())
        .filter((item) => item !== ''),
    };
  }
  if (trimmed === '') {
    // A passage's `sourceId` is its one source, which an empty cell clears; a source's is its key.
    const clears =
      CLEARABLE_COLUMNS.has(column) || (section === 'passages' && column === 'sourceId');
    return clears ? { value: null } : null;
  }
  if (BOOLEAN_COLUMNS.has(column)) {
    return { value: trimmed === 'true' ? true : trimmed === 'false' ? false : trimmed };
  }
  if (NUMBER_COLUMNS.has(column)) {
    return { value: /^-?\d+$/.test(trimmed) ? Number(trimmed) : trimmed };
  }
  return { value: cell };
}

function csvRows(request: ImportRequest): { rows: Raw[]; errors: ImportRowError[] } {
  const parsed = Papa.parse<string[]>(request.text, { skipEmptyLines: false });
  const [header = [], ...body] = parsed.data;
  // A sheet of one column has no delimiter to find, and a short or long row is the row's own error.
  const fatal = parsed.errors.find((error) => error.type === 'Quotes');
  if (fatal !== undefined) {
    return { rows: [], errors: [fileError(fillTemplate(text.badCsv, { message: fatal.message }))] };
  }
  const columns = header.map((column) => column.trim());
  if (columns.includes('pathId') || columns.includes('comparisonId')) {
    return { rows: [], errors: [fileError(text.jsonOnly)] };
  }
  const section = sectionOfHeader(columns);
  if (section === null) {
    return { rows: [], errors: [fileError(text.unknownKind)] };
  }
  const rows: Raw[] = [];
  const errors: ImportRowError[] = [];
  body.forEach((cells, index) => {
    if (cells.every((cell) => cell.trim() === '')) {
      return;
    }
    const row = index + 2;
    const value: Record<string, unknown> = {};
    columns.forEach((column, at) => {
      const read = readCell(section, column, cells[at] ?? '');
      if (read === null) {
        return;
      }
      if ('error' in read) {
        errors.push({ section, row, column, message: read.error });
      } else if (column.startsWith(NAME_PREFIX)) {
        const names = (value.names ??= {}) as Record<string, unknown>;
        names[column.slice(NAME_PREFIX.length)] = read.value;
      } else {
        value[column] = read.value;
      }
    });
    rows.push({ section, row, value });
  });
  return { rows, errors };
}

// JSON -----------------------------------------------------------------------------------------

function jsonRows(request: ImportRequest): { rows: Raw[]; errors: ImportRowError[] } {
  let json: unknown;
  try {
    json = JSON.parse(request.text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { rows: [], errors: [fileError(fillTemplate(text.notJson, { message }))] };
  }
  const file = importFileSchema.safeParse(json);
  if (!file.success) {
    const [issue] = file.error.issues;
    const unknown = issue?.code === 'unrecognized_keys' ? issue.keys[0] : undefined;
    return {
      rows: [],
      errors: [
        fileError(
          unknown === undefined
            ? text.notAnObject
            : fillTemplate(text.unknownColumn, { name: unknown }),
        ),
      ],
    };
  }
  return {
    rows: importSectionSchema.options.flatMap((section) =>
      (file.data[section] ?? []).map((value, index) => ({ section, row: index + 1, value })),
    ),
    errors: [],
  };
}

// Records --------------------------------------------------------------------------------------

function issueError(section: ImportSection, row: number, issue: z.core.$ZodIssue): ImportRowError {
  if (issue.code === 'unrecognized_keys') {
    const [name = ''] = issue.keys;
    return {
      section,
      row,
      column: name,
      message: fillTemplate(text.unknownColumn, { name }),
    };
  }
  const [column] = issue.path;
  return {
    section,
    row,
    column: column === undefined ? null : issue.path.join('.'),
    message: issue.message,
  };
}

/** The rows of a section that its schema accepts, and an error for each issue of those it does not. */
function readSection<T extends z.ZodType>(
  section: ImportSection,
  schema: T,
  rows: readonly Raw[],
  errors: ImportRowError[],
): Row<z.output<T>>[] {
  const records: Row<z.output<T>>[] = [];
  for (const raw of rows.filter((candidate) => candidate.section === section)) {
    const parsed = schema.safeParse(raw.value);
    if (parsed.success) {
      records.push({ row: raw.row, record: parsed.data });
    } else {
      errors.push(...parsed.error.issues.map((issue) => issueError(section, raw.row, issue)));
    }
  }
  return records;
}

/**
 * Reads a file into its records, or says what is wrong with each row that cannot be read. The
 * caller imports nothing when there is any error.
 */
export function readImportFile(request: ImportRequest): ReadFile {
  const { rows, errors } = request.format === 'csv' ? csvRows(request) : jsonRows(request);
  if (rows.length > IMPORT_LIMITS.maxRecords) {
    const message = fillTemplate(text.tooManyRecords, {
      count: rows.length,
      max: IMPORT_LIMITS.maxRecords,
    });
    return { records: NO_RECORDS, errors: [...errors, fileError(message)] };
  }
  const records: ImportRecords = {
    sources: readSection('sources', recordSchemas.sources, rows, errors),
    entities: readSection('entities', recordSchemas.entities, rows, errors),
    events: readSection('events', recordSchemas.events, rows, errors),
    passages: readSection('passages', recordSchemas.passages, rows, errors),
    participations: readSection('participations', recordSchemas.participations, rows, errors),
    rules: readSection('rules', recordSchemas.rules, rows, errors),
    paths: readSection('paths', recordSchemas.paths, rows, errors),
    comparisons: readSection('comparisons', recordSchemas.comparisons, rows, errors),
  };
  if (errors.length === 0 && rows.length === 0) {
    errors.push(fileError(text.emptyFile));
  }
  return { records, errors };
}
