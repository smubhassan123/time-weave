import { readAuthorBounds } from '@/server/author';
import { authorRoute } from '@/server/http';
import { boundsQuerySchema } from '@/shared/model';

/** What the rules solve one event to, and one entity's age at it, as the next release would say it. */
export const GET = authorRoute({ query: boundsQuerySchema }, ({ author, query }) =>
  readAuthorBounds(author.db, query),
);
