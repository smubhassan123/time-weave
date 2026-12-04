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
  return name.endsWith('.json') ? 'json' : name.endsWith('.csv') ? 'csv' : null;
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

/** One row error, in words: where it is, then what is wrong. */
export function describeRowError(error: ImportRowError): string {
  const where =
    error.section === null || error.row === null
      ? text.fileWide
      : fillTemplate(error.column === null ? text.row : text.rowColumn, {
          section: text.sections[error.section],
          row: error.row,
          column: error.column ?? '',
        });
  return `${where}: ${error.message}`;
}
