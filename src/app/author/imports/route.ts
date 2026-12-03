import { importAuthorFile } from '@/server/author';
import { authorRoute } from '@/server/http';
import { importRequestSchema } from '@/shared/model';

// An import of up to `IMPORT_LIMITS.maxRecords` records is one edit, written in one request, so the
// platform must allow longer than its default. Next.js reads this as a literal.
export const maxDuration = 60;

/**
 * Imports a JSON or CSV file as drafts in one edit (plan 7.8, 9.5). A file with a row error is
 * an answer (`rejected`, with every error), not an error: nothing was written.
 */
export const POST = authorRoute({ body: importRequestSchema }, ({ author, body }) =>
  importAuthorFile(author.db, body),
);
