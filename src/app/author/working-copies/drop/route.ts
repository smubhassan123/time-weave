import { dropAuthorWorkingCopy } from '@/server/author';
import { authorRoute } from '@/server/http';
import { workingCopyKeySchema } from '@/shared/model';

/** Forgets the kept text of one field, when the author discards what they typed and did not save (M83). */
export const POST = authorRoute({ body: workingCopyKeySchema }, async ({ author, body }) => {
  await dropAuthorWorkingCopy(author.db, body);
  return { dropped: true };
});
