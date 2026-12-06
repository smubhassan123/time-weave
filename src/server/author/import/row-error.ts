import 'server-only';

import type { z } from 'zod';

import { fillTemplate } from '@/shared/helpers';
import type { ImportRowError, ImportSection } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.workspace.import.errors;

/** A record as a file holds it before its schema reads it, with its place in the file (`row`). */
export interface Raw {
  readonly section: ImportSection;
  readonly row: number;
  readonly value: unknown;
}

export const fileError = (message: string): ImportRowError => ({
  section: null,
  row: null,
  column: null,
  message,
});

/** The error an issue of a record's schema is, on the row of the record. */
export function issueError(
  section: ImportSection,
  row: number,
  issue: z.core.$ZodIssue,
): ImportRowError {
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
