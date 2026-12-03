import { saveAuthorWorkingCopy } from '@/server/author';
import { authorRoute } from '@/server/http';
import { workingCopyRequestSchema } from '@/shared/model';

/** Keeps the editor's text for one field of one record, so a closed tab loses nothing (plan 7.9). */
export const PUT = authorRoute({ body: workingCopyRequestSchema }, ({ author, body }) =>
  saveAuthorWorkingCopy(author.db, body),
);
