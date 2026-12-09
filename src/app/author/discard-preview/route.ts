import { previewAuthorDiscard } from '@/server/author';
import { authorRoute } from '@/server/http';
import { discardQuerySchema } from '@/shared/model';

/**
 * What "Discard changes" would do to an item (M83): the release it goes back to, the fields that
 * differ, and the parts put back or taken out, worked out without writing anything.
 */
export const GET = authorRoute({ query: discardQuerySchema }, ({ author, query }) =>
  previewAuthorDiscard(author.db, query),
);
