import { fillTemplate, plural } from '@/shared/helpers';
import { importKindSchema } from '@/shared/model';
import type { ImportFormat, ImportResponse, ImportRowError } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.workspace.import;

/** The most row errors the panel lists; the rest are counted. */
export const MAX_LISTED_ERRORS = 20;

/** What a file is, from its name: the formats the import reads. */
export function importFormatOf(fileName: string): ImportFormat | null {
  const name = fileName.toLowerCase();
  if (name.endsWith('.json')) {
    return 'json';
  }
  if (name.endsWith('.csv')) {
    return 'csv';
  }
  return name.endsWith('.md') ? 'markdown' : null;
}

/** "296 people added as drafts", "3 events updated": one phrase for each kind that has a count. */
export function summaryParts(response: ImportResponse): string[] {
  return (['added', 'updated'] as const).flatMap((what) =>
    importKindSchema.options.flatMap((kind) => {
      const count = response[what][kind];
      return count === 0
        ? []
        : [fillTemplate(text[what], { count, noun: plural(count, text.nouns[kind]) })];
    }),
  );
}

/** One row error, in words: where it is (a line, in a markdown file), then what is wrong. */
export function describeRowError(error: ImportRowError, format: ImportFormat | null): string {
  const lines = format === 'markdown';
  const [plain, withColumn] = lines ? [text.line, text.lineColumn] : [text.row, text.rowColumn];
  const where =
    error.section === null || error.row === null
      ? text.fileWide
      : fillTemplate(error.column === null ? plain : withColumn, {
          section: text.sections[error.section],
          row: error.row,
          column: error.column ?? '',
        });
  return `${where}: ${error.message}`;
}
